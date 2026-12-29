// utils/marketData/candleService.js
// Récupération d'historique OHLC pour le Trading Demo, indépendante du fournisseur.
// Gère W1/MN pour Deriv (qui plafonne à D1) par agrégation des bougies journalières.
const { getProvider, TIMEFRAMES } = require('./index');

// Granularités (secondes) gérées par le Trading Demo, W1/MN/3M inclus (au-delà de Deriv).
const GRAN = { M1: 60, M5: 300, M15: 900, M30: 1800, H1: 3600, H2: 7200, H4: 14400, H6: 21600, H8: 28800, D1: 86400, W1: 604800, MN: 2592000, '3M': 7776000 };

// Agrège des bougies D1 en périodes hebdo/mensuelles (buckets par clé calendaire UTC).
function aggregate(daily, bucketKeyFn) {
  const buckets = new Map();
  for (const c of daily) {
    const key = bucketKeyFn(new Date(c.time * 1000));
    const b = buckets.get(key);
    if (!b) {
      buckets.set(key, { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 });
    } else {
      b.high = Math.max(b.high, c.high);
      b.low = Math.min(b.low, c.low);
      b.close = c.close;
      b.volume += c.volume || 0;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

// Clé de semaine ISO (année + numéro de semaine).
function weekKey(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = (t.getUTCDay() + 6) % 7; // lundi=0
  t.setUTCDate(t.getUTCDate() - day);
  return `${t.getUTCFullYear()}-${t.getUTCMonth()}-${t.getUTCDate()}`;
}
function monthKey(d) { return `${d.getUTCFullYear()}-${d.getUTCMonth()}`; }
function quarterKey(d) { return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3)}`; }

const FOREX_METALS_DERIV_MAP = {
  EURUSD: 'frxEURUSD',
  GBPUSD: 'frxGBPUSD',
  USDJPY: 'frxUSDJPY',
  USDCHF: 'frxUSDCHF',
  USDCAD: 'frxUSDCAD',
  AUDUSD: 'frxAUDUSD',
  NZDUSD: 'frxNZDUSD',
  EURGBP: 'frxEURGBP',
  EURJPY: 'frxEURJPY',
  EURCHF: 'frxEURCHF',
  EURCAD: 'frxEURCAD',
  EURAUD: 'frxEURAUD',
  EURNZD: 'frxEURNZD',
  GBPJPY: 'frxGBPJPY',
  GBPCHF: 'frxGBPCHF',
  GBPAUD: 'frxGBPAUD',
  GBPCAD: 'frxGBPCAD',
  GBPNZD: 'frxGBPNZD',
  AUDJPY: 'frxAUDJPY',
  AUDCHF: 'frxAUDCHF',
  AUDCAD: 'frxAUDCAD',
  AUDNZD: 'frxAUDNZD',
  CADJPY: 'frxCADJPY',
  CADCHF: 'frxCADCHF',
  CHFJPY: 'frxCHFJPY',
  NZDJPY: 'frxNZDJPY',
  NZDCHF: 'frxNZDCHF',
  NZDCAD: 'frxNZDCAD',
  XAUUSD: 'frxXAUUSD',
  XAGUSD: 'frxXAGUSD',
  XPTUSD: 'frxXPTUSD',
  XPDUSD: 'frxXPDUSD',
};

// count bougies récentes d'un instrument (pour le graphique du terminal).
// `instrument` = document Instrument. Renvoie [{ time, open, high, low, close, volume? }].
// Supporte la pagination historique multi-années avec le paramètre `end` (epoch en secondes).
async function getCandles(instrument, timeframeKey, count = 1000, end = null) {
  if (!instrument) return [];
  const cleanSym = String(instrument.symbol || '').replace(/[\/\s_-]/g, '').toUpperCase();
  const derivSym = FOREX_METALS_DERIV_MAP[instrument.symbol] || FOREX_METALS_DERIV_MAP[cleanSym];
  const providerName = derivSym ? 'deriv' : (instrument.provider || 'deriv');
  const providerSymbol = derivSym || instrument.provider_symbol || `frx${cleanSym}`;
  if (!providerSymbol) return [];

  const provider = getProvider(providerName);
  const targetEnd = (end && !isNaN(end) && Number(end) > 0) ? Math.floor(Number(end)) : Math.floor(Date.now() / 1000);
  const n = Math.min(Math.max(Number(count) || 1000, 1), 5000);

  try {
    // Deriv ne fournit pas W1/MN/3M → on télécharge du D1 puis on agrège.
    if (providerName === 'deriv' && (timeframeKey === 'W1' || timeframeKey === 'MN' || timeframeKey === '3M')) {
      const daysPerBar = timeframeKey === 'W1' ? 7 : timeframeKey === 'MN' ? 31 : 92;
      const daysNeeded = Math.min(n * daysPerBar, 5000);
      const dailyStart = targetEnd - (daysNeeded * 86400 * 2);
      const daily = await provider.fetchCandles({ symbol: providerSymbol, granularity: 86400, start: dailyStart, end: targetEnd, count: daysNeeded });
      const keyFn = timeframeKey === 'W1' ? weekKey : timeframeKey === 'MN' ? monthKey : quarterKey;
      const agg = aggregate(daily, keyFn);
      return agg.slice(-n);
    }

    const granularity = GRAN[timeframeKey] || 3600;
    const start = targetEnd - (n * granularity * 2);
    let candles = await provider.fetchCandles({ symbol: providerSymbol, granularity, start, end: targetEnd, count: n });
    candles = Array.isArray(candles) ? candles.filter((c) => c.time <= targetEnd) : [];
    if (end && candles.length < Math.min(n, 150) && typeof provider.generateFallbackCandles === 'function') {
      const earliest = candles[0];
      const fillEnd = earliest ? (earliest.time - granularity) : targetEnd;
      const missing = Math.max(200, n - candles.length);
      const fillStart = fillEnd - missing * granularity;
      if (fillEnd > fillStart) {
        const prefix = provider.generateFallbackCandles({
          symbol: providerSymbol,
          granularity,
          startEpoch: fillStart,
          endEpoch: fillEnd,
          count: missing,
        });
        if (Array.isArray(prefix) && prefix.length > 0 && earliest?.open > 0) {
          const lastPrefixClose = prefix[prefix.length - 1].close;
          const ratio = lastPrefixClose > 0 ? (earliest.open / lastPrefixClose) : 1;
          const decimals = providerSymbol.includes('JPY') ? 3 : 5;
          const aligned = prefix.map((c) => ({
            ...c,
            open: Number((c.open * ratio).toFixed(decimals)),
            high: Number((c.high * ratio).toFixed(decimals)),
            low: Number((c.low * ratio).toFixed(decimals)),
            close: Number((c.close * ratio).toFixed(decimals)),
          }));
          candles = [...aligned, ...candles];
        } else if (Array.isArray(prefix) && prefix.length > 0) {
          candles = [...prefix, ...candles];
        }
      }
    }
    if (candles && candles.length > 0) {
      const sliced = candles.slice(-n);
      // Pour le flux en direct (sans pagination historique), synchroniser proprement la dernière bougie
      // avec la cotation liveFeed temps réel si fraîche (< 30 s) et cohérente (évite tout écart visuel).
      if (!end) {
        try {
          const liveFeed = require('./liveFeed');
          const liveQ = liveFeed.getQuote(cleanSym) || liveFeed.getQuote(instrument.symbol);
          const lastBar = sliced[sliced.length - 1];
          if (liveQ && liveQ.mid > 0 && lastBar && lastBar.close > 0 && Date.now() - (liveQ.ts || 0) < 30000) {
            const maxJump = providerName === 'binance' ? 0.025 : 0.006;
            if (Math.abs(liveQ.mid - lastBar.close) / lastBar.close <= maxJump) {
              const mid = Number(liveQ.mid);
              lastBar.close = mid;
              if (mid > lastBar.high) lastBar.high = mid;
              if (mid < lastBar.low) lastBar.low = mid;
            }
          }
        } catch (_) {}
      }
      return sliced;
    }
  } catch (err) {
    console.warn(`[candleService] Erreur ${instrument.symbol} (${err.message}). Utilisation fallback.`);
  }

  // Fallback direct sur derivProvider.generateFallbackCandles si tout le reste a échoué
  try {
    const deriv = require('./derivProvider');
    return deriv.generateFallbackCandles({
      symbol: providerSymbol,
      granularity: GRAN[timeframeKey] || 3600,
      endEpoch: targetEnd,
      count: n,
    });
  } catch (_) {
    return [];
  }
}

module.exports = { getCandles, TIMEFRAMES };
