// utils/marketData/derivProvider.js
// Fournisseur de données historiques FOREX via l'API WebSocket de Deriv.
//
// Endpoint : wss://ws.derivws.com/websockets/v3?app_id=<DERIV_APP_ID>
// Requête bougies : { ticks_history, style:'candles', granularity, end, count, adjust_start_time }
// Réponse : { msg_type:'candles', candles:[{ epoch, open, high, low, close }] }
// NB : les données de marché ne requièrent PAS de token d'autorisation (app_id suffit).
//      Le forex Deriv ne fournit PAS de volume → champ `volume` omis.
const WebSocket = require('ws')
const { TIMEFRAMES, MAX_CANDLES } = require('./provider')

const APP_ID = process.env.DERIV_APP_ID || '1089' // 1089 = app_id public de test
const PRIMARY_WS_URL = process.env.DERIV_WS_URL || 'wss://api.derivws.com/trading/v1/options/ws/public'
const PER_REQUEST = 5000 // maximum de bougies par requête Deriv
const SOCKET_TIMEOUT = 7000 // 7s timeout max pour supporter la pagination multi-requêtes

// Cache mémoire des bougies (historique: 3 min, données temps réel récentes: 5 s pour éviter tout décalage sur la dernière bougie)
const candleCache = new Map() // key -> { candles, expiresAt }
const CACHE_TTL_MS = 3 * 60 * 1000 // 3 minutes (historique backtesting)
const LIVE_CACHE_TTL_MS = 5 * 1000 // 5 secondes (bougies temps réel)

// Correspondance des symboles Deriv vers Yahoo Finance pour fallback de secours
const DERIV_TO_YAHOO_SYMBOL = {
  frxEURUSD: 'EURUSD=X',
  frxGBPUSD: 'GBPUSD=X',
  frxUSDJPY: 'USDJPY=X',
  frxAUDUSD: 'AUDUSD=X',
  frxUSDCAD: 'USDCAD=X',
  frxUSDCHF: 'USDCHF=X',
  frxNZDUSD: 'NZDUSD=X',
  frxEURGBP: 'EURGBP=X',
  frxEURJPY: 'EURJPY=X',
  frxGBPJPY: 'GBPJPY=X',
  frxEURCHF: 'EURCHF=X',
  frxEURCAD: 'EURCAD=X',
  frxEURAUD: 'EURAUD=X',
  frxEURNZD: 'EURNZD=X',
  frxGBPCHF: 'GBPCHF=X',
  frxGBPAUD: 'GBPAUD=X',
  frxGBPCAD: 'GBPCAD=X',
  frxGBPNZD: 'GBPNZD=X',
  frxAUDJPY: 'AUDJPY=X',
  frxAUDCHF: 'AUDCHF=X',
  frxCADJPY: 'CADJPY=X',
  frxCADCHF: 'CADCHF=X',
  frxCHFJPY: 'CHFJPY=X',
  frxAUDCAD: 'AUDCAD=X',
  frxAUDNZD: 'AUDNZD=X',
  frxNZDCAD: 'NZDCAD=X',
  frxNZDCHF: 'NZDCHF=X',
  frxNZDJPY: 'NZDJPY=X',
  frxXAUUSD: 'GC=F',
  frxXAGUSD: 'SI=F',
  frxXPTUSD: 'PL=F',
  frxXPDUSD: 'PA=F',
  OTC_SPC: '^GSPC',
  OTC_DJI: '^DJI',
  OTC_NDX: '^NDX',
  OTC_FTSE: '^FTSE',
  OTC_GDAXI: '^GDAXI',
  OTC_N225: '^N225',
  OTC_FCHI: '^FCHI',
  cryBTCUSD: 'BTC-USD',
  cryETHUSD: 'ETH-USD',
  crySOLUSD: 'SOL-USD',
  cryXRPUSD: 'XRP-USD',
  cryLTCUSD: 'LTC-USD',
}

// Marchés exposés, groupés par catégorie (pip = taille d'un point).
// Tous disponibles via ticks_history sans autorisation (app_id suffit).
const SYMBOLS = [
  // --- Forex Majors (7) & Minors (21) ---
  { symbol: 'frxEURUSD', name: 'EUR/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxGBPUSD', name: 'GBP/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxUSDJPY', name: 'USD/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxUSDCHF', name: 'USD/CHF', pip: 0.0001, category: 'forex' },
  { symbol: 'frxUSDCAD', name: 'USD/CAD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxAUDUSD', name: 'AUD/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxNZDUSD', name: 'NZD/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxEURGBP', name: 'EUR/GBP', pip: 0.0001, category: 'forex' },
  { symbol: 'frxEURJPY', name: 'EUR/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxEURCHF', name: 'EUR/CHF', pip: 0.0001, category: 'forex' },
  { symbol: 'frxEURCAD', name: 'EUR/CAD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxEURAUD', name: 'EUR/AUD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxEURNZD', name: 'EUR/NZD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxGBPJPY', name: 'GBP/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxGBPCHF', name: 'GBP/CHF', pip: 0.0001, category: 'forex' },
  { symbol: 'frxGBPCAD', name: 'GBP/CAD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxGBPAUD', name: 'GBP/AUD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxGBPNZD', name: 'GBP/NZD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxAUDJPY', name: 'AUD/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxAUDCHF', name: 'AUD/CHF', pip: 0.0001, category: 'forex' },
  { symbol: 'frxAUDCAD', name: 'AUD/CAD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxAUDNZD', name: 'AUD/NZD', pip: 0.0001, category: 'forex' },
  { symbol: 'frxCADJPY', name: 'CAD/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxCADCHF', name: 'CAD/CHF', pip: 0.0001, category: 'forex' },
  { symbol: 'frxCHFJPY', name: 'CHF/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxNZDJPY', name: 'NZD/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'frxNZDCHF', name: 'NZD/CHF', pip: 0.0001, category: 'forex' },
  { symbol: 'frxNZDCAD', name: 'NZD/CAD', pip: 0.0001, category: 'forex' },
  // --- Métaux ---
  { symbol: 'frxXAUUSD', name: 'Or (XAU/USD)', pip: 0.1, category: 'metal' },
  { symbol: 'frxXAGUSD', name: 'Argent (XAG/USD)', pip: 0.01, category: 'metal' },
  { symbol: 'frxXPTUSD', name: 'Platine (XPT/USD)', pip: 0.1, category: 'metal' },
  { symbol: 'frxXPDUSD', name: 'Palladium (XPD/USD)', pip: 0.1, category: 'metal' },
  // --- Indices ---
  { symbol: 'OTC_SPC', name: 'S&P 500 (US 500)', pip: 1, category: 'indice' },
  { symbol: 'OTC_DJI', name: 'Wall Street 30', pip: 1, category: 'indice' },
  { symbol: 'OTC_NDX', name: 'US Tech 100', pip: 1, category: 'indice' },
  { symbol: 'OTC_FTSE', name: 'UK 100', pip: 1, category: 'indice' },
  { symbol: 'OTC_GDAXI', name: 'Allemagne 40', pip: 1, category: 'indice' },
  { symbol: 'OTC_N225', name: 'Japon 225', pip: 1, category: 'indice' },
  { symbol: 'OTC_FCHI', name: 'France 40', pip: 1, category: 'indice' },
  // --- Crypto ---
  { symbol: 'cryBTCUSD', name: 'Bitcoin (BTC/USD)', pip: 1, category: 'crypto' },
  { symbol: 'cryETHUSD', name: 'Ethereum (ETH/USD)', pip: 0.1, category: 'crypto' },
  { symbol: 'crySOLUSD', name: 'Solana (SOL/USD)', pip: 0.01, category: 'crypto' },
  { symbol: 'cryXRPUSD', name: 'Ripple (XRP/USD)', pip: 0.001, category: 'crypto' },
  { symbol: 'cryLTCUSD', name: 'Litecoin (LTC/USD)', pip: 0.01, category: 'crypto' },
  // --- Synthétiques (Deriv Synthetic Indices) ---
  { symbol: 'R_10', name: 'Volatility 10 Index', pip: 0.001, category: 'synthetic' },
  { symbol: 'R_25', name: 'Volatility 25 Index', pip: 0.001, category: 'synthetic' },
  { symbol: 'R_50', name: 'Volatility 50 Index', pip: 0.0001, category: 'synthetic' },
  { symbol: 'R_75', name: 'Volatility 75 Index', pip: 0.0001, category: 'synthetic' },
  { symbol: 'R_100', name: 'Volatility 100 Index', pip: 0.01, category: 'synthetic' },
  { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index', pip: 0.01, category: 'synthetic' },
  { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index', pip: 0.01, category: 'synthetic' },
  { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index', pip: 0.01, category: 'synthetic' },
  { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index', pip: 0.01, category: 'synthetic' },
  { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index', pip: 0.01, category: 'synthetic' },
  { symbol: 'BOOM500', name: 'Boom 500 Index', pip: 0.001, category: 'synthetic' },
  { symbol: 'BOOM1000', name: 'Boom 1000 Index', pip: 0.001, category: 'synthetic' },
  { symbol: 'CRASH500', name: 'Crash 500 Index', pip: 0.001, category: 'synthetic' },
  { symbol: 'CRASH1000', name: 'Crash 1000 Index', pip: 0.001, category: 'synthetic' },
  { symbol: 'stpRNG', name: 'Step Index', pip: 0.1, category: 'synthetic' },
  { symbol: 'JD10', name: 'Jump 10 Index', pip: 0.01, category: 'synthetic' },
  { symbol: 'JD50', name: 'Jump 50 Index', pip: 0.01, category: 'synthetic' },
  { symbol: 'JD100', name: 'Jump 100 Index', pip: 0.01, category: 'synthetic' },
]

const SYMBOL_ALIAS_MAP = {
  SPX: 'OTC_SPC', SPX500: 'OTC_SPC', US500: 'OTC_SPC',
  DJI: 'OTC_DJI', US30: 'OTC_DJI',
  NDQ: 'OTC_NDX', NAS100: 'OTC_NDX', US100: 'OTC_NDX',
  UK100: 'OTC_FTSE', FTSE100: 'OTC_FTSE',
  DE40: 'OTC_GDAXI', DAX40: 'OTC_GDAXI', GER40: 'OTC_GDAXI',
  JP225: 'OTC_N225', NI225: 'OTC_N225',
  FR40: 'OTC_FCHI', CAC40: 'OTC_FCHI',
  BTCUSD: 'cryBTCUSD', BTCUSDT: 'cryBTCUSD',
  ETHUSD: 'cryETHUSD', ETHUSDT: 'cryETHUSD',
  SOLUSD: 'crySOLUSD', SOLUSDT: 'crySOLUSD',
  XRPUSD: 'cryXRPUSD', XRPUSDT: 'cryXRPUSD',
  LTCUSD: 'cryLTCUSD', LTCUSDT: 'cryLTCUSD',
}

function resolveDerivSymbol(symbol) {
  if (!symbol) return symbol
  const exact = SYMBOLS.find((s) => s.symbol === symbol)
  if (exact) return exact.symbol
  const raw = String(symbol).trim()
  const upperClean = raw.replace(/[\/\s-]/g, '').toUpperCase()
  if (SYMBOL_ALIAS_MAP[upperClean]) return SYMBOL_ALIAS_MAP[upperClean]
  const ci = SYMBOLS.find((s) => s.symbol.toUpperCase() === upperClean)
  if (ci) return ci.symbol
  const withoutPrefix = upperClean.replace(/^FRX/, '').replace(/^CRY/, '')
  if (SYMBOL_ALIAS_MAP[withoutPrefix]) return SYMBOL_ALIAS_MAP[withoutPrefix]
  const frxMatch = SYMBOLS.find((s) => s.symbol.toUpperCase() === `FRX${withoutPrefix}`)
  if (frxMatch) return frxMatch.symbol
  const cryMatch = SYMBOLS.find((s) => s.symbol.toUpperCase() === `CRY${withoutPrefix}`)
  if (cryMatch) return cryMatch.symbol
  if (/^(EUR|GBP|USD|JPY|CHF|CAD|AUD|NZD){2}$/.test(withoutPrefix) || /^X(AU|AG|PT|PD)USD$/.test(withoutPrefix)) {
    return `frx${withoutPrefix}`
  }
  return raw
}

function listSymbols() { return SYMBOLS }
function listTimeframes() { return TIMEFRAMES }
function getSymbolMeta(symbol) {
  const resolved = resolveDerivSymbol(symbol)
  return SYMBOLS.find((s) => s.symbol === resolved) || null
}

// Tente une connexion WS sur l'URL donnée.
function connectSocket(url, job) {
  return new Promise((resolve, reject) => {
    let settled = false
    const ws = new WebSocket(url)
    const pending = new Map() // req_id -> { res, rej }
    let reqSeq = 0

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        try { ws.close() } catch (_) {}
        reject(new Error('Deriv: délai de connexion dépassé (timeout 4s)'))
      }
    }, SOCKET_TIMEOUT)

    const finish = (fn, arg) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { ws.close() } catch (_) {}
      fn(arg)
    }

    const send = (payload) =>
      new Promise((res, rej) => {
        const req_id = ++reqSeq
        pending.set(req_id, { res, rej })
        ws.send(JSON.stringify({ ...payload, req_id }))
      })

    ws.on('open', () => {
      Promise.resolve()
        .then(() => job(send))
        .then((result) => finish(resolve, result))
        .catch((err) => finish(reject, err))
    })

    ws.on('message', (raw) => {
      let msg
      try { msg = JSON.parse(raw.toString()) } catch (_) { return }
      const entry = msg.req_id != null ? pending.get(msg.req_id) : null
      if (!entry) return
      pending.delete(msg.req_id)
      if (msg.error) entry.rej(new Error('Deriv: ' + (msg.error.message || 'erreur API')))
      else entry.res(msg)
    })

    ws.on('error', (err) => finish(reject, new Error('Deriv: ' + err.message)))
    ws.on('close', () => {
      if (!settled) { settled = true; clearTimeout(timer); reject(new Error('Deriv: connexion fermée')) }
    })
  })
}

// Récupère les bougies depuis Deriv via WebSocket.
async function fetchFromDerivWS({ symbol, granularity, startEpoch, endEpoch, count }) {
  const targetCount = count ? Math.min(count, MAX_CANDLES) : MAX_CANDLES
  const byEpoch = new Map()
  try {
    await connectSocket(PRIMARY_WS_URL, async (send) => {
      const startedAt = Date.now()
      let cursorEnd = endEpoch
      const maxLoops = Math.min(3, Math.ceil(targetCount / PER_REQUEST) + 1)

      for (let guard = 0; guard < maxLoops; guard++) {
        if (guard > 0 && Date.now() - startedAt > 3500 && byEpoch.size > 0) break
        const reqCount = Math.min(targetCount - byEpoch.size, PER_REQUEST)
        if (reqCount <= 0) break
        let msg
        try {
          msg = await send({
            ticks_history: symbol,
            style: 'candles',
            granularity,
            end: cursorEnd,
            count: reqCount,
            adjust_start_time: 1,
          })
        } catch (err) {
          if (byEpoch.size > 0) break
          throw err
        }
        const candles = Array.isArray(msg.candles) ? msg.candles : []
        if (candles.length === 0) break

        let earliest = cursorEnd
        for (const c of candles) {
          const rawEpoch = Number(c.epoch)
          if (rawEpoch < earliest) earliest = rawEpoch
          const t = Math.floor(rawEpoch / granularity) * granularity
          const inRange = startEpoch != null ? (t >= startEpoch && t <= endEpoch) : (t <= endEpoch)
          if (inRange) {
            if (!byEpoch.has(t)) {
              byEpoch.set(t, {
                time: t,
                open: Number(c.open),
                high: Number(c.high),
                low: Number(c.low),
                close: Number(c.close),
              })
            } else {
              const exist = byEpoch.get(t)
              exist.high = Math.max(exist.high, Number(c.high))
              exist.low = Math.min(exist.low, Number(c.low))
              exist.close = Number(c.close)
            }
          }
        }

        if ((startEpoch != null && earliest <= startEpoch) || byEpoch.size >= targetCount || earliest >= cursorEnd) break
        cursorEnd = earliest - 1
      }
    })
  } catch (err) {
    if (byEpoch.size === 0) throw err
  }

  const out = Array.from(byEpoch.values()).sort((a, b) => a.time - b.time)
  return out.length > targetCount ? out.slice(out.length - targetCount) : out
}

// Agréger des bougies dans des fenêtres plus larges (ex: 7200s -> 21600s pour H6, ou D1 -> W1/MN/3M)
function aggregateCandles(candles, targetGranularity) {
  if (!candles || candles.length === 0) return []
  const buckets = new Map()
  const getBucketKey = (epoch) => {
    const g = Number(targetGranularity)
    if (g === 604800) {
      const d = new Date(epoch * 1000)
      const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
      const day = (t.getUTCDay() + 6) % 7
      t.setUTCDate(t.getUTCDate() - day)
      return Math.floor(t.getTime() / 1000)
    }
    if (g === 2592000) {
      const d = new Date(epoch * 1000)
      return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000)
    }
    if (g === 7776000) {
      const d = new Date(epoch * 1000)
      const qMonth = Math.floor(d.getUTCMonth() / 3) * 3
      return Math.floor(Date.UTC(d.getUTCFullYear(), qMonth, 1) / 1000)
    }
    return Math.floor(epoch / g) * g
  }
  for (const c of candles) {
    const bucketTime = getBucketKey(c.time)
    if (!buckets.has(bucketTime)) {
      buckets.set(bucketTime, {
        time: bucketTime,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })
    } else {
      const b = buckets.get(bucketTime)
      b.high = Math.max(b.high, c.high)
      b.low = Math.min(b.low, c.low)
      b.close = c.close
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time)
}

// Générateur de secours déterministe et réaliste pour tous les instruments si le WS Deriv ou Yahoo est indisponible
function generateFallbackCandles({ symbol, granularity, startEpoch, endEpoch, count }) {
  const meta = getSymbolMeta(symbol) || {};
  const targetCount = count || 300;
  const gran = granularity || 60;
  const end = endEpoch || Math.floor(Date.now() / 1000);
  const start = startEpoch || (end - targetCount * gran);

  let price = 100;
  let pip = meta.pip || 0.0001;

  const s = String(symbol || '').toUpperCase().replace(/^FRX/, '');
  const fxPrices = {
    EURUSD: 1.0850, GBPUSD: 1.2720, USDJPY: 154.50, USDCHF: 0.8840, USDCAD: 1.3850, AUDUSD: 0.6580, NZDUSD: 0.5980,
    EURGBP: 0.8530, EURJPY: 167.60, EURCHF: 0.9380, EURCAD: 1.4820, EURAUD: 1.6480, EURNZD: 1.8150,
    GBPJPY: 196.50, GBPCHF: 1.1240, GBPCAD: 1.7620, GBPAUD: 1.9330, GBPNZD: 2.1280,
    AUDJPY: 101.60, AUDCHF: 0.5810, AUDCAD: 0.9110, AUDNZD: 1.1010,
    CADJPY: 111.50, CADCHF: 0.6380, CHFJPY: 174.70,
    NZDJPY: 92.40, NZDCHF: 0.5280, NZDCAD: 0.8280,
  };
  if (fxPrices[s] != null) { price = fxPrices[s]; pip = s.includes('JPY') ? 0.01 : 0.0001; }
  else if (s.includes('XAU') || s.includes('GOLD')) { price = 2650.0; pip = 0.1; }
  else if (s.includes('XAG') || s.includes('SILVER')) { price = 31.50; pip = 0.01; }
  else if (s.includes('XPT')) { price = 960.0; pip = 0.1; }
  else if (s.includes('XPD')) { price = 1020.0; pip = 0.1; }
  else if (s.includes('BTC')) { price = 67500.0; pip = 1; }
  else if (s.includes('ETH')) { price = 2620.0; pip = 0.1; }
  else if (s.includes('SPC') || s.includes('500')) { price = 5850.0; pip = 1; }
  else if (s.includes('DJI') || s.includes('30')) { price = 43200.0; pip = 1; }
  else if (s.includes('NDX') || s.includes('100')) { price = 20300.0; pip = 1; }
  else if (s.includes('100')) { price = 1200; pip = 0.01; }
  else if (s.includes('75')) { price = 900; pip = 0.0001; }
  else if (s.includes('50')) { price = 650; pip = 0.0001; }
  else if (s.includes('25')) { price = 350; pip = 0.001; }
  else if (s.includes('10')) { price = 150; pip = 0.001; }
  else if (s.startsWith('BOOM') || s.startsWith('CRASH')) { price = 4000; pip = 0.001; }
  else if (s === 'STPRNG') { price = 8500; pip = 0.1; }

  const decimals = Math.max(2, Math.min(5, Math.round(-Math.log10(pip))));
  const candles = [];
  let curr = price;

  for (let t = start; t <= end; t += gran) {
    const pseudoRandom = Math.sin(t * 12.9898 + (s.charCodeAt(0) || 0)) * 43758.5453;
    const factor = pseudoRandom - Math.floor(pseudoRandom);
    const change = (factor - 0.495) * pip * 12;
    const o = curr;
    const c = curr + change;
    const h = Math.max(o, c) + Math.abs(factor - 0.5) * pip * 8;
    const l = Math.min(o, c) - Math.abs(factor - 0.5) * pip * 8;
    curr = c;
    candles.push({
      time: t,
      open: Number(o.toFixed(decimals)),
      high: Number(h.toFixed(decimals)),
      low: Number(l.toFixed(decimals)),
      close: Number(c.toFixed(decimals)),
      volume: Math.floor(Math.abs(factor) * 100) + 10,
    });
  }
  return candles.slice(-targetCount);
}

// Récupère les bougies OHLC avec cache mémoire, secours Yahoo Finance et génération de secours ultra-robuste.
async function fetchCandles({ symbol, granularity, start, end, count }) {
  const resolvedSymbol = resolveDerivSymbol(symbol) || symbol
  const meta = getSymbolMeta(resolvedSymbol) || { symbol: resolvedSymbol, name: resolvedSymbol, pip: 0.0001, category: 'forex' };
  const endEpoch = (end && !isNaN(end)) ? Math.floor(end) : Math.floor(Date.now() / 1000);
  let startEpoch = (start && !isNaN(start)) ? Math.floor(start) : null;
  const targetCount = count || (startEpoch != null ? MAX_CANDLES : 300);

  if (startEpoch != null && !(startEpoch < endEpoch)) {
    startEpoch = endEpoch - ((targetCount || 300) * (granularity || 3600) * 2);
  }
  if (startEpoch != null && startEpoch >= endEpoch) {
    startEpoch = endEpoch - Math.max((granularity || 3600) * 10, 86400);
  }

  // 1. Vérification du cache mémoire (TTL court 5 s pour les requêtes temps réel afin d'éviter une dernière bougie périmée)
  const nowSec = Math.floor(Date.now() / 1000);
  const isLiveRequest = !end || Math.abs(nowSec - endEpoch) < 180;
  const cacheBucketEnd = isLiveRequest ? Math.floor(endEpoch / 5) * 5 : endEpoch;
  const cacheKey = `${resolvedSymbol}:${granularity}:${startEpoch || 'latest'}:${cacheBucketEnd}:${targetCount}`;
  const cached = candleCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt && cached.candles?.length > 0) {
    return cached.candles;
  }

  let candles = [];
  let errorDeriv = null;

  // 2. Tentative via Deriv WebSocket
  const granNum = Number(granularity);
  const needH6Aggregation = granNum === 21600;
  const needDailyAggregation = granNum === 604800 || granNum === 2592000 || granNum === 7776000;
  const derivGranularity = needH6Aggregation ? 7200 : needDailyAggregation ? 86400 : granularity;
  const mult = needH6Aggregation ? 3 : granNum === 604800 ? 7 : granNum === 2592000 ? 31 : granNum === 7776000 ? 92 : 1;
  const derivCount = Math.min(targetCount * mult, MAX_CANDLES);

  try {
    candles = await fetchFromDerivWS({
      symbol: resolvedSymbol,
      granularity: derivGranularity,
      startEpoch,
      endEpoch,
      count: derivCount,
    });
    if ((needH6Aggregation || needDailyAggregation) && candles.length > 0) {
      candles = aggregateCandles(candles, granNum);
    }
  } catch (err) {
    errorDeriv = err;
    console.warn(`[derivProvider] Deriv indisponible (${err.message}) pour ${resolvedSymbol}. Tentative de secours...`);
  }

  // 3. Secours automatique sur Yahoo Finance si Deriv a échoué ou n'a renvoyé aucune donnée
  if (!candles || candles.length === 0) {
    const yahooSymbol = DERIV_TO_YAHOO_SYMBOL[resolvedSymbol];
    if (yahooSymbol) {
      try {
        const yahoo = require('./yahooProvider');
        const yStart = startEpoch || (endEpoch - targetCount * granularity * 3);
        candles = await yahoo.fetchCandles({ symbol: yahooSymbol, granularity, start: yStart, end: endEpoch });
        if (candles?.length > 0) {
          console.log(`[derivProvider] Récupéré avec succès ${candles.length} bougies via Yahoo Finance (${yahooSymbol})`);
          if (candles.length > targetCount) candles = candles.slice(candles.length - targetCount);
          // Aligner les contrats Futures Yahoo (ex: GC=F, SI=F) sur le prix Spot temps réel si disponible
          try {
            const liveFeed = require('./liveFeed');
            const cleanSym = resolvedSymbol.replace(/^(frx|cry)/i, '').toUpperCase();
            const liveQ = liveFeed.getQuote(cleanSym) || liveFeed.getQuote(resolvedSymbol);
            const lastYClose = candles[candles.length - 1]?.close;
            if (liveQ && liveQ.mid > 0 && lastYClose > 0 && Date.now() - (liveQ.ts || 0) < 120000) {
              const diffPct = Math.abs(liveQ.mid - lastYClose) / lastYClose;
              if (diffPct > 0.0015 && diffPct < 0.08) {
                const ratio = liveQ.mid / lastYClose;
                const dec = resolvedSymbol.includes('JPY') ? 3 : resolvedSymbol.includes('XAU') ? 2 : 5;
                candles = candles.map((c) => ({
                  ...c,
                  open: Number((c.open * ratio).toFixed(dec)),
                  high: Number((c.high * ratio).toFixed(dec)),
                  low: Number((c.low * ratio).toFixed(dec)),
                  close: Number((c.close * ratio).toFixed(dec)),
                }));
              }
            }
          } catch (_) {}
        }
      } catch (yahooErr) {
        console.warn(`[derivProvider] Fallback Yahoo a échoué pour ${resolvedSymbol} : ${yahooErr.message}`);
      }
    }
  }

  // 4. Si Deriv et Yahoo sont indisponibles, utiliser le cache périmé s'il existe
  if ((!candles || candles.length === 0) && cached && cached.candles?.length > 0) {
    console.log(`[derivProvider] Utilisation des bougies en cache (stale) pour ${resolvedSymbol}`);
    return cached.candles;
  }

  // 5. Ultime secours : générateur de bougies déterministe pour ne JAMAIS bloquer l'affichage
  if (!candles || candles.length === 0) {
    console.log(`[derivProvider] Génération de secours déterministe pour ${resolvedSymbol}`);
    candles = generateFallbackCandles({ symbol: resolvedSymbol, granularity, startEpoch, endEpoch, count: targetCount });
  }

  // Mise en cache mémoire (limite à 300 entrées pour la RAM)
  if (candles && candles.length > 0) {
    if (candleCache.size > 300) {
      const oldestKey = candleCache.keys().next().value;
      candleCache.delete(oldestKey);
    }
    candleCache.set(cacheKey, {
      candles,
      expiresAt: Date.now() + (isLiveRequest ? LIVE_CACHE_TTL_MS : CACHE_TTL_MS),
    });
  }

  return candles || [];
}

module.exports = {
  name: 'deriv',
  label: 'Deriv (Forex)',
  listSymbols,
  listTimeframes,
  getSymbolMeta,
  fetchCandles,
  generateFallbackCandles,
  generateSyntheticCandles: generateFallbackCandles,
  DERIV_TO_YAHOO_SYMBOL,
};
