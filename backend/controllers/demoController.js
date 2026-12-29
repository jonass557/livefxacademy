// Contrôleur du module Trading Demo (transactions 100 % virtuelles).
// Sécurité : toutes les routes sont authentifiées ; chaque ressource est vérifiée
// comme appartenant au compte démo de req.user.id (isolation stricte).
const { DemoAccount, Instrument, Position, PendingOrder, Trade, Watchlist, PriceAlert } = require('../models');
const liveFeed = require('../utils/marketData/liveFeed');
const engine = require('../utils/tradingDemo/engine');
const watcher = require('../utils/tradingDemo/watcher');
const { getCandles } = require('../utils/marketData/candleService');
const { validateStops } = require('../utils/tradingDemo/engine');

// Anti-double-clic : verrou court par compte pour sérialiser les écritures d'ordres.
const accountLocks = new Set();
async function withAccountLock(accountId, fn) {
  const key = String(accountId);
  if (accountLocks.has(key)) throw new Error('Opération déjà en cours, réessayez');
  accountLocks.add(key);
  try { return await fn(); } finally { accountLocks.delete(key); }
}

// Génère un numéro de compte démo lisible.
function genAccountNumber() {
  return 'DEMO-' + Math.floor(1000000 + Math.random() * 8999999);
}

// Récupère (ou crée à la volée) le compte démo de l'utilisateur courant.
async function getOrCreateAccount(userId) {
  let account = await DemoAccount.findOne({ user_id: userId });
  if (!account) {
    account = await DemoAccount.create({
      user_id: userId,
      account_number: genAccountNumber(),
    });
  }
  return account;
}

// GET /api/demo/account — compte + métriques temps réel.
exports.getAccount = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    await engine.refreshAccount(account);
    res.json({ account: publicAccount(account) });
  } catch (err) {
    console.error('demo getAccount:', err.message);
    res.status(500).json({ message: 'Erreur compte démo' });
  }
};

// POST /api/demo/account/reset — réinitialise le compte démo (solde, positions, ordres).
exports.resetAccount = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    await Promise.all([
      Position.deleteMany({ demo_account_id: account._id }),
      PendingOrder.deleteMany({ demo_account_id: account._id }),
    ]);
    account.balance = account.initial_balance;
    account.equity = account.initial_balance;
    account.used_margin = 0;
    account.free_margin = account.initial_balance;
    account.status = 'active';
    await account.save();
    res.json({ account: publicAccount(account), message: 'Compte démo réinitialisé' });
  } catch (err) {
    console.error('demo resetAccount:', err.message);
    res.status(500).json({ message: 'Erreur réinitialisation' });
  }
};

const FALLBACK_INSTRUMENTS = [
  { symbol: 'EURUSD', name: 'EUR / USD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.2 },
  { symbol: 'GBPUSD', name: 'GBP / USD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.5 },
  { symbol: 'USDJPY', name: 'USD / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 1.3 },
  { symbol: 'USDCHF', name: 'USD / CHF', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.6 },
  { symbol: 'USDCAD', name: 'USD / CAD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.6 },
  { symbol: 'AUDUSD', name: 'AUD / USD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.4 },
  { symbol: 'NZDUSD', name: 'NZD / USD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.8 },
  { symbol: 'EURGBP', name: 'EUR / GBP', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.5 },
  { symbol: 'EURJPY', name: 'EUR / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 1.8 },
  { symbol: 'EURCHF', name: 'EUR / CHF', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.8 },
  { symbol: 'EURCAD', name: 'EUR / CAD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.0 },
  { symbol: 'EURAUD', name: 'EUR / AUD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.0 },
  { symbol: 'EURNZD', name: 'EUR / NZD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.4 },
  { symbol: 'GBPJPY', name: 'GBP / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 2.2 },
  { symbol: 'GBPCHF', name: 'GBP / CHF', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.2 },
  { symbol: 'GBPCAD', name: 'GBP / CAD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.4 },
  { symbol: 'GBPAUD', name: 'GBP / AUD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.5 },
  { symbol: 'GBPNZD', name: 'GBP / NZD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.8 },
  { symbol: 'AUDJPY', name: 'AUD / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 1.8 },
  { symbol: 'AUDCHF', name: 'AUD / CHF', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.8 },
  { symbol: 'AUDCAD', name: 'AUD / CAD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.9 },
  { symbol: 'AUDNZD', name: 'AUD / NZD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.0 },
  { symbol: 'CADJPY', name: 'CAD / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 1.9 },
  { symbol: 'CADCHF', name: 'CAD / CHF', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 1.8 },
  { symbol: 'CHFJPY', name: 'CHF / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 2.0 },
  { symbol: 'NZDJPY', name: 'NZD / JPY', category: 'FOREX', digits: 3, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.01, spread_pips: 2.0 },
  { symbol: 'NZDCHF', name: 'NZD / CHF', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.0 },
  { symbol: 'NZDCAD', name: 'NZD / CAD', category: 'FOREX', digits: 5, min_volume: 0.01, max_volume: 100, volume_step: 0.01, pip_size: 0.0001, spread_pips: 2.1 },
  { symbol: 'XAUUSD', name: 'Or / USD (Gold)', category: 'METALS', digits: 2, min_volume: 0.01, max_volume: 50, volume_step: 0.01, pip_size: 0.1, spread_pips: 2.5 },
  { symbol: 'XAGUSD', name: 'Argent / USD (Silver)', category: 'METALS', digits: 3, min_volume: 0.01, max_volume: 50, volume_step: 0.01, pip_size: 0.01, spread_pips: 2.0 },
  { symbol: 'BTCUSDT', name: 'Bitcoin / USDT', category: 'CRYPTO', digits: 2, min_volume: 0.01, max_volume: 10, volume_step: 0.01, pip_size: 1, spread_pips: 15 },
  { symbol: 'ETHUSDT', name: 'Ethereum / USDT', category: 'CRYPTO', digits: 2, min_volume: 0.01, max_volume: 50, volume_step: 0.01, pip_size: 0.1, spread_pips: 10 },
  { symbol: 'SOLUSDT', name: 'Solana / USDT', category: 'CRYPTO', digits: 2, min_volume: 0.1, max_volume: 500, volume_step: 0.1, pip_size: 0.01, spread_pips: 5 },
  { symbol: 'BNBUSDT', name: 'BNB / USDT', category: 'CRYPTO', digits: 2, min_volume: 0.1, max_volume: 200, volume_step: 0.1, pip_size: 0.1, spread_pips: 5 },
  { symbol: 'US30', name: 'Wall Street 30 (Dow Jones)', category: 'INDICES', digits: 1, min_volume: 0.1, max_volume: 50, volume_step: 0.1, pip_size: 1, spread_pips: 2.5 },
  { symbol: 'NAS100', name: 'US Tech 100 (Nasdaq)', category: 'INDICES', digits: 1, min_volume: 0.1, max_volume: 50, volume_step: 0.1, pip_size: 1, spread_pips: 2.0 },
  { symbol: 'SPX500', name: 'US 500 (S&P 500)', category: 'INDICES', digits: 1, min_volume: 0.1, max_volume: 50, volume_step: 0.1, pip_size: 1, spread_pips: 1.0 },
];

const FOREX_PAIR_REGEX = /^(FRX)?(EUR|GBP|USD|JPY|CHF|CAD|AUD|NZD){2}$/i;
function normalizeInstrumentCategory(rawCat, sym) {
  const s = String(sym || '').replace(/[\/\s_-]/g, '').toUpperCase();
  if (FOREX_PAIR_REGEX.test(s)) return 'FOREX';
  return rawCat;
}

// GET /api/demo/instruments — liste des instruments activés (+ dernière cotation connue).
exports.getInstruments = async (req, res) => {
  try {
    const { category } = req.query;
    const filter = { enabled: true };
    if (category) filter.category = category;
    let instruments = await Instrument.find(filter).sort({ category: 1, symbol: 1 }).catch(() => []);
    if (!instruments || instruments.length === 0) {
      instruments = category
        ? FALLBACK_INSTRUMENTS.filter((i) => i.category === category)
        : FALLBACK_INSTRUMENTS;
    }
    const out = instruments.map((i) => {
      const q = liveFeed.getQuote(i.symbol);
      return {
        symbol: i.symbol, name: i.name, category: normalizeInstrumentCategory(i.category, i.symbol), digits: i.digits,
        min_volume: i.min_volume, max_volume: i.max_volume, volume_step: i.volume_step,
        pip_size: i.pip_size, spread_pips: i.spread_pips,
        bid: q ? round(q.bid, i.digits) : null,
        ask: q ? round(q.ask, i.digits) : null,
      };
    });
    res.json({ instruments: out });
  } catch (err) {
    console.error('demo getInstruments:', err.message);
    res.json({ instruments: FALLBACK_INSTRUMENTS });
  }
};

// GET /api/demo/candles?symbol=EURUSD&timeframe=H1&count=1000&end=1729000000 — historique graphique multi-années.
exports.getCandles = async (req, res) => {
  try {
    const { symbol, timeframe = 'H1', count = 1000, end } = req.query;
    if (!symbol) return res.status(400).json({ message: 'symbol requis' });

    const rawSym = String(symbol || '').trim();
    const aliasNormalized = rawSym
      .replace(/^OTC_SPC$/i, 'SPX500')
      .replace(/^OTC_NDX$/i, 'NAS100')
      .replace(/^OTC_DJI$/i, 'US30')
      .replace(/^US500$/i, 'SPX500')
      .replace(/^US100$/i, 'NAS100');
    const cleanSym = aliasNormalized.replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
    const cryptoOrRaw = rawSym.replace(/^(frx|cry)/i, '').toUpperCase();

    let instrument = await Instrument.findOne({
      $or: [
        { symbol: rawSym },
        { symbol: cleanSym },
        { symbol: new RegExp(`^${cleanSym}$`, 'i') },
        { symbol: `${cleanSym}T` },
        { name: rawSym },
        { provider_symbol: rawSym },
        { provider_symbol: cleanSym },
        { provider_symbol: `frx${cleanSym}` },
        { provider_symbol: `cry${cleanSym}` }
      ],
      enabled: true
    });

    if (!instrument) {
      instrument = await Instrument.findOne({
        $or: [
          { symbol: rawSym },
          { symbol: cleanSym },
          { symbol: new RegExp(`^${cleanSym}$`, 'i') },
          { symbol: `${cleanSym}T` },
          { provider_symbol: rawSym },
          { provider_symbol: cleanSym },
          { provider_symbol: `frx${cleanSym}` },
          { provider_symbol: `cry${cleanSym}` }
        ]
      });
    }

    if (!instrument) {
      const isSynth = /^(R_|1HZ|BOOM|CRASH|STPRNG|JD)/i.test(rawSym);
      const isIndex = /^(OTC_|US500|US100|US30|SPX|NAS|NDX|DJI|UK100|DE40|FR40|JP225)/i.test(rawSym);
      const isCrypto = /^cry/i.test(rawSym) || /^(BTC|ETH|SOL|XRP|LTC)USD(T)?$/i.test(cleanSym);
      const derivProvider = require('../utils/marketData/derivProvider');
      const fallbackPs = isSynth
        ? rawSym
        : isIndex
          ? (rawSym.startsWith('OTC_') ? rawSym : (cleanSym.includes('500') ? 'OTC_SPC' : cleanSym.includes('100') ? 'OTC_NDX' : cleanSym.includes('30') ? 'OTC_DJI' : rawSym))
          : isCrypto
            ? `cry${cleanSym.replace(/USDT$/, 'USD')}`
            : `frx${cleanSym}`;
      instrument = {
        symbol: isSynth ? cryptoOrRaw : cleanSym,
        name: rawSym.replace(/^(frx|cry)/i, ''),
        provider: 'deriv',
        provider_symbol: derivProvider.getSymbolMeta?.(rawSym)?.symbol || fallbackPs,
      };
    }

    const candles = await getCandles(instrument, timeframe, count, end);
    res.json({ symbol: instrument.symbol || cleanSym, symbol_name: instrument.name || rawSym, timeframe, candles: candles || [] });
  } catch (err) {
    console.error('demo getCandles error:', err.message);
    res.status(502).json({ message: err.message || 'Données indisponibles' });
  }
};

// GET /api/demo/positions — positions ouvertes (marquées au marché).
exports.getPositions = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    await engine.refreshAccount(account);
    const positions = await Position.find({ demo_account_id: account._id, status: 'OPEN' }).sort({ opened_at: -1 });
    res.json({ positions: positions.map(publicPosition) });
  } catch (err) {
    console.error('demo getPositions:', err.message);
    res.status(500).json({ message: 'Erreur positions' });
  }
};

// GET /api/demo/orders — ordres en attente.
exports.getOrders = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    const orders = await PendingOrder.find({ demo_account_id: account._id, status: 'PENDING' }).sort({ created_at: -1 });
    res.json({ orders: orders.map(publicOrder) });
  } catch (err) {
    console.error('demo getOrders:', err.message);
    res.status(500).json({ message: 'Erreur ordres' });
  }
};

// GET /api/demo/history — historique des trades fermés.
exports.getHistory = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    const trades = await Trade.find({ demo_account_id: account._id }).sort({ closed_at: -1 }).limit(200);
    res.json({ trades: trades.map(publicTrade) });
  } catch (err) {
    console.error('demo getHistory:', err.message);
    res.status(500).json({ message: 'Erreur historique' });
  }
};

// POST /api/demo/orders/market — ouverture au marché. Body: { symbol, side, volume, stop_loss?, take_profit? }
exports.openMarket = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    if (account.status !== 'active') return res.status(400).json({ message: 'Compte démo inactif' });

    const { symbol, side, volume, stop_loss = null, take_profit = null } = req.body;
    if (!symbol || !side || volume == null) return res.status(400).json({ message: 'symbol, side et volume requis' });

    const instrument = await Instrument.findOne({ symbol, enabled: true });
    if (!instrument) return res.status(404).json({ message: 'Instrument introuvable ou désactivé' });

    watcher.ensure(symbol); // ouvre le flux de prix (exécution + SL/TP à venir)
    // Laisse arriver la 1re cotation si le symbole vient d'être abonné (ex. WebSocket
    // client déconnecté, ou symbole hors paires de conversion) : évite un faux
    // « Prix indisponible pour cet instrument » à froid.
    await liveFeed.waitForQuote(symbol, 4000);
    const position = await withAccountLock(account._id, () =>
      engine.openMarketPosition({
        account, instrument, side,
        volume: Number(volume),
        stopLoss: stop_loss == null ? null : Number(stop_loss),
        takeProfit: take_profit == null ? null : Number(take_profit),
      })
    );
    res.status(201).json({ position: publicPosition(position), account: publicAccount(account) });
  } catch (err) {
    res.status(400).json({ message: err.message || "Impossible d'ouvrir la position" });
  }
};

// POST /api/demo/positions/:id/close — fermeture totale ou partielle. Body: { volume? }
exports.closePosition = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    const position = await Position.findOne({ _id: req.params.id, demo_account_id: account._id, status: 'OPEN' });
    if (!position) return res.status(404).json({ message: 'Position introuvable' });
    const instrument = await Instrument.findById(position.instrument_id);
    if (!instrument) return res.status(404).json({ message: 'Instrument introuvable' });

    const { volume = null } = req.body || {};
    watcher.ensure(position.symbol); // réchauffe le flux si nécessaire avant de lire le prix
    await liveFeed.waitForQuote(position.symbol, 4000);
    const result = await withAccountLock(account._id, () =>
      engine.closePosition({ account, instrument, position, volume: volume == null ? null : Number(volume), reason: 'MANUAL' })
    );
    res.json({ ...result, account: publicAccount(account) });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Impossible de fermer la position' });
  }
};

// PATCH /api/demo/positions/:id — modifie SL/TP. Body: { stop_loss?, take_profit? }
exports.updatePosition = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    const position = await Position.findOne({ _id: req.params.id, demo_account_id: account._id, status: 'OPEN' });
    if (!position) return res.status(404).json({ message: 'Position introuvable' });

    const { stop_loss, take_profit } = req.body || {};
    const sl = stop_loss === undefined ? position.stop_loss : (stop_loss == null ? null : Number(stop_loss));
    const tp = take_profit === undefined ? position.take_profit : (take_profit == null ? null : Number(take_profit));
    validateStops(position.side, position.entry_price, sl, tp);
    position.stop_loss = sl;
    position.take_profit = tp;
    await position.save();
    res.json({ position: publicPosition(position) });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Modification impossible' });
  }
};

// POST /api/demo/orders/pending — crée un ordre en attente.
// Body: { symbol, type, volume, entry_price, stop_loss?, take_profit? }
exports.createPending = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    if (account.status !== 'active') return res.status(400).json({ message: 'Compte démo inactif' });

    const { symbol, type, volume, entry_price, stop_loss = null, take_profit = null } = req.body;
    const TYPES = ['BUY_LIMIT', 'SELL_LIMIT', 'BUY_STOP', 'SELL_STOP'];
    if (!symbol || !TYPES.includes(type) || volume == null || entry_price == null) {
      return res.status(400).json({ message: 'Champs requis : symbol, type valide, volume, entry_price' });
    }
    const instrument = await Instrument.findOne({ symbol, enabled: true });
    if (!instrument) return res.status(404).json({ message: 'Instrument introuvable' });

    engine.validateVolume(instrument, volume);

    watcher.ensure(symbol); // ouvre le flux amont si le symbole n'était pas suivi
    const quote = await liveFeed.waitForQuote(symbol, 4000);
    if (!quote) return res.status(400).json({ message: 'Prix indisponible pour placer cet ordre' });
    const entry = Number(entry_price);
    const ref = quote.mid;

    // Cohérence du niveau vs marché selon le type.
    const errMsg = {
      BUY_LIMIT: 'Le prix doit être INFÉRIEUR au marché (BUY LIMIT)',
      SELL_LIMIT: 'Le prix doit être SUPÉRIEUR au marché (SELL LIMIT)',
      BUY_STOP: 'Le prix doit être SUPÉRIEUR au marché (BUY STOP)',
      SELL_STOP: 'Le prix doit être INFÉRIEUR au marché (SELL STOP)',
    };
    const ok =
      (type === 'BUY_LIMIT' && entry < ref) ||
      (type === 'SELL_LIMIT' && entry > ref) ||
      (type === 'BUY_STOP' && entry > ref) ||
      (type === 'SELL_STOP' && entry < ref);
    if (!ok) return res.status(400).json({ message: errMsg[type] });

    // SL/TP cohérents avec le sens de l'ordre.
    const side = type.startsWith('BUY') ? 'BUY' : 'SELL';
    validateStops(side, entry, stop_loss == null ? null : Number(stop_loss), take_profit == null ? null : Number(take_profit));

    const order = await PendingOrder.create({
      demo_account_id: account._id,
      instrument_id: instrument._id,
      symbol, type,
      volume: Number(volume),
      entry_price: entry,
      stop_loss: stop_loss == null ? null : Number(stop_loss),
      take_profit: take_profit == null ? null : Number(take_profit),
      status: 'PENDING',
    });
    res.status(201).json({ order: publicOrder(order) });
  } catch (err) {
    res.status(400).json({ message: err.message || "Impossible de créer l'ordre" });
  }
};

// PATCH /api/demo/orders/:id — modifie un pending (prix/volume/SL/TP).
exports.updatePending = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    const order = await PendingOrder.findOne({ _id: req.params.id, demo_account_id: account._id, status: 'PENDING' });
    if (!order) return res.status(404).json({ message: 'Ordre introuvable' });
    const instrument = await Instrument.findById(order.instrument_id);
    if (!instrument) return res.status(404).json({ message: 'Instrument introuvable' });

    const { entry_price, volume, stop_loss, take_profit } = req.body || {};
    if (volume != null) { engine.validateVolume(instrument, volume); order.volume = Number(volume); }
    if (entry_price != null) order.entry_price = Number(entry_price);
    if (stop_loss !== undefined) order.stop_loss = stop_loss == null ? null : Number(stop_loss);
    if (take_profit !== undefined) order.take_profit = take_profit == null ? null : Number(take_profit);

    const side = order.type.startsWith('BUY') ? 'BUY' : 'SELL';
    validateStops(side, order.entry_price, order.stop_loss, order.take_profit);
    await order.save();
    res.json({ order: publicOrder(order) });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Modification impossible' });
  }
};

// DELETE /api/demo/orders/:id — annule un ordre en attente.
exports.cancelPending = async (req, res) => {
  try {
    const account = await getOrCreateAccount(req.user.id);
    const order = await PendingOrder.findOne({ _id: req.params.id, demo_account_id: account._id, status: 'PENDING' });
    if (!order) return res.status(404).json({ message: 'Ordre introuvable' });
    order.status = 'CANCELLED';
    await order.save();
    res.json({ message: 'Ordre annulé' });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Annulation impossible' });
  }
};

// GET /api/demo/watchlist — favoris de l'utilisateur.
exports.getWatchlist = async (req, res) => {
  try {
    let wl = await Watchlist.findOne({ user_id: req.user.id });
    if (!wl) wl = await Watchlist.create({ user_id: req.user.id, symbols: ['EURUSD', 'BTCUSD', 'XAUUSD'] });
    res.json({ symbols: wl.symbols });
  } catch (err) {
    console.error('demo getWatchlist:', err.message);
    res.status(500).json({ message: 'Erreur watchlist' });
  }
};

// POST /api/demo/watchlist — ajoute/retire un symbole. Body: { symbol, action:'add'|'remove' }
exports.updateWatchlist = async (req, res) => {
  try {
    const { symbol, action } = req.body || {};
    if (!symbol || !['add', 'remove'].includes(action)) return res.status(400).json({ message: 'symbol et action requis' });
    let wl = await Watchlist.findOne({ user_id: req.user.id });
    if (!wl) wl = await Watchlist.create({ user_id: req.user.id, symbols: [] });
    if (action === 'add' && !wl.symbols.includes(symbol)) wl.symbols.push(symbol);
    if (action === 'remove') wl.symbols = wl.symbols.filter((s) => s !== symbol);
    await wl.save();
    res.json({ symbols: wl.symbols });
  } catch (err) {
    console.error('demo updateWatchlist:', err.message);
    res.status(500).json({ message: 'Erreur watchlist' });
  }
};

// --- Sérialiseurs (formes publiques) ---
function round(n, d = 2) { const f = Math.pow(10, d); return Math.round((n + Number.EPSILON) * f) / f; }
function publicAccount(a) {
  const level = a.used_margin > 0 ? round((a.equity / a.used_margin) * 100, 2) : null;
  return {
    id: a._id, account_number: a.account_number, currency: a.currency, leverage: a.leverage,
    balance: round(a.balance), equity: round(a.equity), used_margin: round(a.used_margin),
    free_margin: round(a.free_margin), margin_level: level,
    floating_pnl: round(a.equity - a.balance), initial_balance: a.initial_balance, status: a.status,
  };
}
function publicPosition(p) {
  return {
    id: p._id, symbol: p.symbol, side: p.side, volume: p.volume,
    entry_price: p.entry_price, current_price: p.current_price,
    stop_loss: p.stop_loss, take_profit: p.take_profit,
    margin: p.margin, profit: round(p.profit), opened_at: p.opened_at,
  };
}
function publicOrder(o) {
  return {
    id: o._id, symbol: o.symbol, type: o.type, volume: o.volume, entry_price: o.entry_price,
    stop_loss: o.stop_loss, take_profit: o.take_profit, status: o.status, created_at: o.created_at,
  };
}
function publicTrade(t) {
  return {
    id: t._id, symbol: t.symbol, side: t.side, volume: t.volume,
    entry_price: t.entry_price, exit_price: t.exit_price, profit: round(t.profit),
    close_reason: t.close_reason, opened_at: t.opened_at, closed_at: t.closed_at,
  };
}

// --- ALERTES DE PRIX (TradingView / MT5 avec notifications email) ---
const alertWatcher = require('../utils/alerts/alertWatcher');

function normalizeLevelType(levelType, note = '') {
  const lt = String(levelType || '').toLowerCase().trim();
  if (lt === 'sl' || lt === 'stop_loss' || lt === 'stoploss') return 'sl';
  if (lt === 'tp' || lt === 'take_profit' || lt === 'takeprofit') return 'tp';
  const txt = String(note || '').trim();
  if (/(\b(sl)\b|stop\s*[-_]?\s*loss)/i.test(txt)) return 'sl';
  if (/(\b(tp)\b|take\s*[-_]?\s*profit)/i.test(txt)) return 'tp';
  return 'price';
}

exports.getAlerts = async (req, res) => {
  try {
    const includeRecentTriggered = req.query.include_recent_triggered === '1';
    const filter = { user_id: req.user.id };
    if (includeRecentTriggered) {
      filter.$and = [
        {
          $or: [
            { status: 'active' },
            { status: 'triggered', triggered_at: { $gte: new Date(Date.now() - 60000) } },
          ],
        },
      ];
    } else {
      filter.status = 'active';
    }
    if (req.query.symbol) {
      const raw = String(req.query.symbol).trim();
      const clean = raw.replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
      const symOr = [
        { symbol: raw },
        { symbol: clean },
        { symbol: `frx${clean}` },
        { symbol: new RegExp(`^(frx)?${clean}$`, 'i') },
        { symbol: new RegExp(`^${raw}$`, 'i') },
      ];
      if (filter.$and) {
        filter.$and.push({ $or: symOr });
      } else {
        filter.$or = symOr;
      }
    }
    const alerts = await PriceAlert.find(filter).sort({ created_at: -1 });
    res.json(alerts.map(publicAlert));
  } catch (err) {
    console.error('demo getAlerts:', err.message);
    res.status(500).json({ message: 'Erreur récupération alertes' });
  }
};

exports.createAlert = async (req, res) => {
  try {
    const {
      symbol, target_price, condition = 'crossing',
      level_type = 'price',
      trigger_frequency = 'once', expires_at = null,
      note = '', notify_email = true, created_price: clientCreatedPrice = null,
    } = req.body || {};
    const tp = parseFloat(target_price);
    if (!symbol || !tp || isNaN(tp)) {
      return res.status(400).json({ message: 'Symbole et prix cible valides requis' });
    }
    const rawSym = String(symbol).trim();
    const cleanSym = rawSym.replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
    watcher.ensure(cleanSym || rawSym);
    const quote = liveFeed.getQuote(cleanSym) || liveFeed.getQuote(rawSym);
    const parsedClientPrice = clientCreatedPrice != null ? parseFloat(clientCreatedPrice) : null;
    const created_price = quote?.mid || (parsedClientPrice && !isNaN(parsedClientPrice) ? parsedClientPrice : null);
    const resolvedLevelType = normalizeLevelType(level_type, note);

    const alert = await PriceAlert.create({
      user_id: req.user.id,
      symbol: cleanSym || rawSym,
      target_price: tp,
      condition,
      level_type: resolvedLevelType,
      trigger_frequency: ['once', 'every_time'].includes(trigger_frequency) ? trigger_frequency : 'once',
      expires_at: expires_at ? new Date(expires_at) : null,
      note: (note || '').slice(0, 200),
      notify_email: notify_email !== false,
      created_price,
      status: 'active',
    });

    res.status(201).json(publicAlert(alert));
  } catch (err) {
    console.error('demo createAlert:', err.message);
    res.status(400).json({ message: err.message || 'Création alerte impossible' });
  }
};

exports.toggleAlert = async (req, res) => {
  try {
    const alert = await PriceAlert.findOne({ _id: req.params.id, user_id: req.user.id });
    if (!alert) return res.status(404).json({ message: 'Alerte introuvable' });
    alert.status = alert.status === 'active' ? 'triggered' : 'active';
    if (alert.status === 'active') {
      const cleanSym = String(alert.symbol || '').replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
      watcher.ensure(cleanSym || alert.symbol);
      const quote = liveFeed.getQuote(cleanSym) || liveFeed.getQuote(alert.symbol);
      alert.created_price = quote?.mid || null;
      alert.email_sent = false;
    }
    await alert.save();
    res.json(publicAlert(alert));
  } catch (err) {
    res.status(400).json({ message: err.message || 'Modification alerte impossible' });
  }
};

exports.triggerAlert = async (req, res) => {
  try {
    const alert = await PriceAlert.findOne({ _id: req.params.id, user_id: req.user.id });
    if (!alert) return res.json({ triggered: true, deleted: true });

    const rawPrice = parseFloat(req.body?.triggered_price ?? req.body?.price);
    const quote = liveFeed.getQuote(alert.symbol);
    const currentPrice = (!isNaN(rawPrice) && rawPrice > 0)
      ? rawPrice
      : (quote?.mid || alert.target_price);

    if (req.body?.level_type) {
      alert.level_type = normalizeLevelType(req.body.level_type, alert.note);
    }

    const now = new Date();
    const shouldSendEmail = alert.notify_email !== false && !alert.email_sent;

    alert.triggered_at = now;
    alert.triggered_price = currentPrice;
    alert.status = 'triggered';

    if (shouldSendEmail) {
      if (alertWatcher && typeof alertWatcher.sendAlertEmail === 'function') {
        const sent = await alertWatcher.sendAlertEmail(alert, currentPrice).catch((e) => {
          console.error('[triggerAlert] sendAlertEmail error:', e.message);
          return false;
        });
        if (sent) alert.email_sent = true;
      }
    }

    const out = publicAlert(alert);
    // Supprimer définitivement l'alerte déclenchée pour qu'elle ne réapparaisse jamais sur le graphique
    await PriceAlert.findByIdAndDelete(alert._id);

    res.json({ ...out, deleted: true });
  } catch (err) {
    console.error('demo triggerAlert:', err.message);
    res.status(400).json({ message: err.message || 'Déclenchement alerte impossible' });
  }
};

exports.deleteAlert = async (req, res) => {
  try {
    const alert = await PriceAlert.findOneAndDelete({ _id: req.params.id, user_id: req.user.id });
    if (!alert) return res.json({ message: 'Alerte déjà supprimée', id: req.params.id });
    res.json({ message: 'Alerte supprimée', id: alert._id });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Suppression impossible' });
  }
};

exports.clearAlerts = async (req, res) => {
  try {
    const filter = { user_id: req.user.id };
    if (req.query.symbol) {
      const raw = String(req.query.symbol).trim();
      const clean = raw.replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
      filter.$or = [
        { symbol: raw },
        { symbol: clean },
        { symbol: `frx${clean}` },
        { symbol: new RegExp(`^(frx)?${clean}$`, 'i') },
      ];
    }
    await PriceAlert.deleteMany(filter);
    res.json({ message: 'Alertes effacées' });
  } catch (err) {
    res.status(400).json({ message: err.message || 'Erreur suppression alertes' });
  }
};

function publicAlert(a) {
  return {
    id: a._id,
    symbol: a.symbol,
    targetPrice: a.target_price,
    condition: a.condition,
    levelType: normalizeLevelType(a.level_type, a.note),
    triggerFrequency: a.trigger_frequency || 'once',
    expiresAt: a.expires_at,
    note: a.note || '',
    notifyEmail: a.notify_email,
    status: a.status,
    triggered: a.status === 'triggered',
    triggeredAt: a.triggered_at,
    triggeredPrice: a.triggered_price,
    createdAt: a.created_at,
  };
}


// Maintient un abonnement liveFeed actif tant que le polling HTTP de secours interroge un symbole
const httpQuoteHolders = new Map(); // symbol -> timeoutId
const HTTP_QUOTE_IDLE_MS = 2 * 60 * 1000;

function touchHttpQuoteSubscription(sym) {
  if (!sym) return;
  if (!httpQuoteHolders.has(sym)) {
    liveFeed.subscribe(sym);
  } else {
    clearTimeout(httpQuoteHolders.get(sym));
  }
  const timer = setTimeout(() => {
    httpQuoteHolders.delete(sym);
    try { liveFeed.unsubscribe(sym); } catch (_) {}
  }, HTTP_QUOTE_IDLE_MS);
  httpQuoteHolders.set(sym, timer);
}

// GET /api/demo/quotes?symbols=EURUSD,GBPUSD,XAUUSD — polling rapide de secours temps réel (auto-abonne liveFeed)
exports.getQuotes = async (req, res) => {
  try {
    const rawSymbols = req.query.symbols ? String(req.query.symbols).split(',') : [];
    const uniqueSyms = Array.from(
      new Set(
        rawSymbols
          .map((raw) => String(raw || '').trim().replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase())
          .filter(Boolean)
      )
    ).slice(0, 40);

    const out = {};
    const coldSyms = [];
    for (const sym of uniqueSyms) {
      touchHttpQuoteSubscription(sym);
      const q = liveFeed.getQuote(sym);
      if (q && q.mid > 0) {
        out[sym] = q;
      } else if (coldSyms.length < 6) {
        coldSyms.push(sym);
      }
    }

    // Sur démarrage à froid (1er poll HTTP), attendre brièvement les premiers ticks Deriv/Binance
    if (coldSyms.length > 0) {
      const settled = await Promise.all(
        coldSyms.map((sym) => liveFeed.waitForQuote(sym, 1200).catch(() => null))
      );
      settled.forEach((q, idx) => {
        if (q && q.mid > 0) {
          out[coldSyms[idx]] = q;
        }
      });
    }

    res.json({ quotes: out });
  } catch (err) {
    res.json({ quotes: {} });
  }
};
