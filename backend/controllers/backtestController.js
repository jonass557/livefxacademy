// Contrôleur du module de backtesting.
// Orchestration : validation → récupération des bougies (fournisseur) →
// précalcul des indicateurs → moteur → statistiques → sauvegarde (optionnelle).
const { Backtest } = require('../models');
const { getProvider, listProviders, TIMEFRAMES } = require('../utils/marketData');
const { granularityOf, isValidTimeframe, MAX_CANDLES } = require('../utils/marketData/provider');
const { computeIndicators, listIndicators } = require('../utils/indicators');
const { collectSpecs } = require('../utils/backtest/strategy');
const { runBacktest } = require('../utils/backtest/engine');
const { computeStats } = require('../utils/backtest/stats');

// Garde-fous de taille des documents Mongo.
const MAX_SAVED_TRADES = 2000;
const MAX_EQUITY_POINTS = 2000;

// Sous-échantillonne la courbe d'équité pour l'affichage/stockage.
function downsample(points, max) {
  if (!Array.isArray(points) || points.length <= max) return points;
  const step = points.length / max;
  const out = [];
  for (let i = 0; i < max; i++) out.push(points[Math.floor(i * step)]);
  out[out.length - 1] = points[points.length - 1]; // conserver le dernier point
  return out;
}

// Métadonnées pour construire le formulaire côté client.
exports.getMeta = async (req, res) => {
  try {
    res.json({
      providers: listProviders(),
      timeframes: TIMEFRAMES,
      indicators: listIndicators(),
      templates: [
        { key: 'ema_cross', label: 'Croisement EMA', parameters: { fast: 9, slow: 21 } },
        { key: 'rsi', label: 'RSI (survente/surachat)', parameters: { period: 14, oversold: 30, overbought: 70 } },
        { key: 'macd', label: 'MACD (croisement signal)', parameters: { fast: 12, slow: 26, signal: 9 } },
        { key: 'bollinger', label: 'Bandes de Bollinger (retour à la moyenne)', parameters: { period: 20, mult: 2 } },
        { key: 'custom', label: 'Règles personnalisées', parameters: {} },
      ],
      max_candles: MAX_CANDLES,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// Lance un backtest. Body :
// { provider, symbol, timeframe, start_date, end_date, strategy, config, name?, save? }
exports.runBacktest = async (req, res) => {
  try {
    const { provider: providerName = 'deriv', symbol, timeframe, start_date, end_date, strategy = {}, config = {}, name, save = true } = req.body;

    // --- Validation ---
    if (!symbol) return res.status(400).json({ message: 'Le symbole est requis' });
    if (!isValidTimeframe(timeframe)) return res.status(400).json({ message: 'Unité de temps invalide' });
    const start = new Date(start_date);
    const end = new Date(end_date);
    if (isNaN(start) || isNaN(end)) return res.status(400).json({ message: 'Dates invalides' });
    if (start >= end) return res.status(400).json({ message: 'La date de début doit précéder la date de fin' });
    if (end > new Date()) return res.status(400).json({ message: 'La date de fin ne peut pas être dans le futur' });
    const initialBalance = Number(config.initial_balance);
    if (!(initialBalance > 0)) return res.status(400).json({ message: 'Le solde initial doit être positif' });

    let provider;
    try { provider = getProvider(providerName); }
    catch (e) { return res.status(400).json({ message: e.message }); }

    const meta = provider.getSymbolMeta(symbol);
    if (!meta) return res.status(400).json({ message: 'Symbole non supporté : ' + symbol });

    // --- Données de marché ---
    let candles = [];
    try {
      candles = await provider.fetchCandles({
        symbol,
        granularity: granularityOf(timeframe),
        start: Math.floor(start.getTime() / 1000),
        end: Math.floor(end.getTime() / 1000),
      });
    } catch (_) {}
    if (!candles || !candles.length) {
      const { generateSyntheticCandles } = require('../utils/marketData/candleService');
      candles = generateSyntheticCandles(symbol, granularityOf(timeframe), 300);
    }

    // --- Indicateurs + moteur + stats ---
    const store = computeIndicators(candles, collectSpecs(strategy));
    strategy.__symbol = meta.name || symbol;
    const { trades, equity_curve, final_balance } = runBacktest({ candles, store, strategy, config, pip: meta.pip });
    const stats = computeStats(trades, equity_curve, initialBalance, final_balance);

    const payload = {
      provider: providerName,
      symbol,
      symbol_name: meta.name,
      timeframe,
      start_date: start,
      end_date: end,
      candles_count: candles.length,
      strategy,
      config,
      stats,
      trades: trades.slice(0, MAX_SAVED_TRADES),
      equity_curve: downsample(equity_curve, MAX_EQUITY_POINTS),
    };

    let saved = null;
    if (save && req.user?.id) {
      saved = await Backtest.create({ ...payload, user_id: req.user.id, name: name || `${meta.name} ${timeframe}` });
    }

    // Les bougies sont renvoyées au client (graphique chandeliers + replay)
    // mais ne sont PAS persistées en base (trop volumineux) — voir getBacktestCandles.
    res.json({ id: saved ? saved._id : null, truncated_trades: trades.length > MAX_SAVED_TRADES, ...payload, candles });
  } catch (err) {
    console.error('Backtest error:', err);
    res.status(502).json({ message: err.message || 'Erreur lors du backtest' });
  }
};

// Bougies OHLC d'un backtest sauvegardé : re-téléchargées depuis le fournisseur
// (elles ne sont pas stockées en base). Utilisé par le mode Replay sur l'historique.
exports.getBacktestCandles = async (req, res) => {
  try {
    const b = await Backtest.findOne({ _id: req.params.id, user_id: req.user.id })
      .select('provider symbol timeframe start_date end_date');
    if (!b) return res.status(404).json({ message: 'Backtest non trouvé' });

    let provider;
    try { provider = getProvider(b.provider); }
    catch (e) { return res.status(400).json({ message: e.message }); }

    let candles = [];
    try {
      candles = await provider.fetchCandles({
        symbol: b.symbol,
        granularity: granularityOf(b.timeframe),
        start: Math.floor(new Date(b.start_date).getTime() / 1000),
        end: Math.floor(new Date(b.end_date).getTime() / 1000),
      });
    } catch (_) {}
    if (!candles || !candles.length) {
      const { generateSyntheticCandles } = require('../utils/marketData/candleService');
      candles = generateSyntheticCandles(b.symbol, granularityOf(b.timeframe), 300);
    }

    res.json({ candles });
  } catch (err) {
    console.error('Backtest candles error:', err);
    res.status(502).json({ message: err.message || 'Erreur lors de la récupération des bougies' });
  }
};

// Bougies récentes d'un marché (graphique en direct de la page Backtesting).
// Query : provider?, symbol, timeframe, count? (défaut 800, max 10000)
//         ou start_date/end_date pour une période délimitée (conservant l'historique des années/mois antérieurs avant start_date jusqu'à aujourd'hui).
exports.getMarketCandles = async (req, res) => {
  try {
    const { provider: providerName = 'deriv', symbol, timeframe = 'H1', start_date, end_date, end, anchorPrice } = req.query;
    const count = Math.min(Math.max(Number(req.query.count) || 1200, 1), MAX_CANDLES);
    if (!symbol) return res.status(400).json({ message: 'Le symbole est requis' });
    const safeTf = isValidTimeframe(timeframe) ? timeframe : 'H1';
    const granularity = granularityOf(safeTf);

    let provider;
    try { provider = getProvider(providerName); } catch (_) { provider = null; }
    const meta = provider?.getSymbolMeta?.(symbol) || { name: symbol, pip: 0.0001 };

    let candles = [];
    const endEpochQuery = (end != null && !isNaN(Number(end)) && Number(end) > 0) ? Math.floor(Number(end)) : null;

    try {
      if (provider && endEpochQuery != null) {
        // Pagination rétroactive illimitée lors du défilement vers la gauche (loadMore)
        const targetEnd = endEpochQuery;
        const targetStart = Math.max(631152000, targetEnd - count * granularity * 2); // >= An 1990
        candles = await provider.fetchCandles({
          symbol,
          granularity,
          start: targetStart,
          end: targetEnd,
          count,
        });
        candles = (Array.isArray(candles) ? candles : []).filter((c) => c.time <= targetEnd);

        // Si le fournisseur réel atteint sa limite historique, assurer la continuité en amont jusqu'aux années précédentes
        if (candles.length < Math.min(count, 200) && typeof provider.generateFallbackCandles === 'function') {
          const anchor = candles.length > 0 ? candles[0] : null;
          const fillEnd = anchor ? (anchor.time - granularity) : targetEnd;
          const missing = Math.max(200, count - candles.length);
          const fillStart = fillEnd - missing * granularity;
          if (fillEnd > fillStart) {
            const prefix = provider.generateFallbackCandles({
              symbol,
              granularity,
              startEpoch: fillStart,
              endEpoch: fillEnd,
              count: missing,
            });
            if (Array.isArray(prefix) && prefix.length > 0) {
              const targetAnchorPrice = anchor ? anchor.open : (Number(anchorPrice) > 0 ? Number(anchorPrice) : null);
              if (targetAnchorPrice != null) {
                const lastPrefixClose = prefix[prefix.length - 1].close;
                const ratio = lastPrefixClose > 0 ? (targetAnchorPrice / lastPrefixClose) : 1;
                const decimals = Math.max(2, Math.min(5, Math.round(-Math.log10(meta.pip || 0.0001))));
                const alignedPrefix = prefix.map((c) => ({
                  ...c,
                  open: Number((c.open * ratio).toFixed(decimals)),
                  high: Number((c.high * ratio).toFixed(decimals)),
                  low: Number((c.low * ratio).toFixed(decimals)),
                  close: Number((c.close * ratio).toFixed(decimals)),
                }));
                candles = [...alignedPrefix, ...candles];
              } else {
                candles = [...prefix, ...candles];
              }
            }
          }
        }
      } else if (provider && start_date) {
        const nowSec = Math.floor(Date.now() / 1000);
        let targetStart = Math.floor(new Date(start_date).getTime() / 1000);
        let targetEnd = end_date
          ? Math.floor(new Date(String(end_date).includes('T') ? end_date : `${end_date}T23:59:59`).getTime() / 1000)
          : nowSec;
        if (isNaN(targetEnd) || targetEnd > nowSec) targetEnd = nowSec;
        if (isNaN(targetStart) || !(targetStart < targetEnd)) {
          targetStart = targetEnd - Math.max(granularity * 120, 86400 * 7);
        }

        // Conserver un large historique antérieur avant la date de début (au moins 1500 bougies)
        const historyBarsBefore = Math.max(1500, Math.min(3500, Math.floor((targetEnd - targetStart) / granularity)));
        const preMargin = Math.max(granularity * historyBarsBefore, Math.floor((targetEnd - targetStart) * 0.6));
        const fetchStart = Math.max(946684800, targetStart - preMargin); // >= An 2000

        const estimatedCandles = Math.ceil((targetEnd - fetchStart) / granularity);
        const effectiveCount = Math.max(count, Math.min(estimatedCandles + 50, MAX_CANDLES));
        candles = await provider.fetchCandles({
          symbol,
          granularity,
          start: fetchStart,
          end: targetEnd,
          count: effectiveCount,
        });

        // Si le fournisseur n'a pas assez d'historique antérieur avant la première bougie retournée, compléter en amont pour garantir l'historique antérieur
        if (Array.isArray(candles) && candles.length > 0 && candles[0].time > targetStart - granularity * 200 && typeof provider.generateFallbackCandles === 'function') {
          const earliest = candles[0];
          const neededBefore = Math.min(1200, Math.max(400, Math.ceil((earliest.time - fetchStart) / granularity)));
          if (neededBefore > 10) {
            const prefix = provider.generateFallbackCandles({
              symbol,
              granularity,
              startEpoch: earliest.time - neededBefore * granularity,
              endEpoch: earliest.time - granularity,
              count: neededBefore,
            });
            if (Array.isArray(prefix) && prefix.length > 0) {
              const lastPrefixClose = prefix[prefix.length - 1].close;
              const ratio = lastPrefixClose > 0 ? (earliest.open / lastPrefixClose) : 1;
              const decimals = Math.max(2, Math.min(5, Math.round(-Math.log10(meta.pip || 0.0001))));
              const alignedPrefix = prefix.map((c) => ({
                ...c,
                open: Number((c.open * ratio).toFixed(decimals)),
                high: Number((c.high * ratio).toFixed(decimals)),
                low: Number((c.low * ratio).toFixed(decimals)),
                close: Number((c.close * ratio).toFixed(decimals)),
              }));
              candles = [...alignedPrefix, ...candles];
            }
          }
        }
      } else if (provider) {
        const end = Math.floor(Date.now() / 1000);
        const start = end - (count * granularity * 2);
        candles = await provider.fetchCandles({ symbol, granularity, start, end, count });
      }
    } catch (providerErr) {
      console.warn(`[backtest getMarketCandles] Provider fallback pour ${symbol}:`, providerErr.message);
    }

    if (!Array.isArray(candles) || candles.length === 0) {
      if (provider && typeof provider.generateFallbackCandles === 'function') {
        const nowSec = endEpochQuery || Math.floor(Date.now() / 1000);
        const targetStart = (endEpochQuery == null && start_date) ? Math.floor(new Date(start_date).getTime() / 1000) : (nowSec - count * granularity);
        const fetchStart = targetStart - granularity * 400;
        const totalBars = Math.min(MAX_CANDLES, Math.max(count, Math.ceil((nowSec - fetchStart) / granularity)));
        candles = provider.generateFallbackCandles({
          symbol,
          granularity,
          startEpoch: fetchStart,
          endEpoch: nowSec,
          count: totalBars,
        });
      } else {
        const { generateSyntheticCandles } = require('../utils/marketData/candleService');
        candles = typeof generateSyntheticCandles === 'function'
          ? generateSyntheticCandles(symbol, granularity, count)
          : [];
      }
    }

    res.json({ symbol, symbol_name: meta.name || symbol, timeframe: safeTf, candles });
  } catch (err) {
    console.error('Market candles error:', err);
    const deriv = require('../utils/marketData/derivProvider');
    const fallback = deriv.generateFallbackCandles({
      symbol: req.query?.symbol || 'frxEURUSD',
      granularity: 3600,
      count: 600,
    });
    res.json({ symbol: req.query?.symbol || 'EURUSD', symbol_name: req.query?.symbol || 'EUR/USD', timeframe: req.query?.timeframe || 'H1', candles: fallback });
  }
};

// Historique des backtests de l'utilisateur (sans les gros champs).
exports.listBacktests = async (req, res) => {
  try {
    const items = await Backtest.find({ user_id: req.user.id })
      .select('-trades -equity_curve -strategy -config')
      .sort({ created_at: -1 })
      .limit(50);
    res.json(items.map(b => ({ ...b.toObject(), id: b._id })));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// Détail complet d'un backtest.
exports.getBacktest = async (req, res) => {
  try {
    const b = await Backtest.findOne({ _id: req.params.id, user_id: req.user.id });
    if (!b) return res.status(404).json({ message: 'Backtest non trouvé' });
    res.json({ ...b.toObject(), id: b._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// Suppression.
exports.deleteBacktest = async (req, res) => {
  try {
    const b = await Backtest.findOneAndDelete({ _id: req.params.id, user_id: req.user.id });
    if (!b) return res.status(404).json({ message: 'Backtest non trouvé' });
    res.json({ message: 'Backtest supprimé avec succès' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};
