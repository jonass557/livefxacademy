// utils/marketData/yahooProvider.js
// Fournisseur FOREX / MÉTAUX / INDICES via l'API publique Yahoo Finance (sans clé).
// - Historique (bougies) : GET https://query1.finance.yahoo.com/v8/finance/chart/<symbol>
//   avec period1/period2 (epoch s) + interval. Données de MARCHÉ réelles (pas inventées).
// - Temps réel (dernier prix) : géré par liveFeed.js (polling du même endpoint chart).
// Remarques :
//   * Yahoo n'a pas d'intervalle 4h natif → on récupère du 60m et on agrège ×4.
//   * W1/MN sont natifs chez Yahoo (1wk / 1mo), contrairement à Deriv.
//   * Symboles : forex « EURUSD=X », métaux futures « GC=F/SI=F/PL=F/PA=F », indices « ^GSPC »…
const { TIMEFRAMES, MAX_CANDLES } = require('./provider')

const BASE = 'https://query1.finance.yahoo.com'
const UA = 'Mozilla/5.0'

// Symboles exposés (surtout pour le module Backtesting ; le Trading Demo lit la base).
const SYMBOLS = [
  { symbol: 'EURUSD=X', name: 'EUR/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'GBPUSD=X', name: 'GBP/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'USDJPY=X', name: 'USD/JPY', pip: 0.01, category: 'forex' },
  { symbol: 'AUDUSD=X', name: 'AUD/USD', pip: 0.0001, category: 'forex' },
  { symbol: 'USDCAD=X', name: 'USD/CAD', pip: 0.0001, category: 'forex' },
  { symbol: 'GC=F', name: 'Or (XAU/USD)', pip: 0.1, category: 'metals' },
  { symbol: 'SI=F', name: 'Argent (XAG/USD)', pip: 0.01, category: 'metals' },
  { symbol: '^GSPC', name: 'S&P 500', pip: 1, category: 'indices' },
  { symbol: '^DJI', name: 'Dow Jones 30', pip: 1, category: 'indices' },
  { symbol: '^NDX', name: 'Nasdaq 100', pip: 1, category: 'indices' },
]

// granularité (secondes) -> intervalle Yahoo. Pour H2, H4, H6, H8 : pas d'intervalle natif,
// on demande du 60m puis on agrège en bougies multi-heures correspondantes.
const INTERVAL_BY_GRANULARITY = {
  60: '1m', 300: '5m', 900: '15m', 1800: '30m',
  3600: '60m', 7200: '60m', 14400: '60m', 21600: '60m', 28800: '60m',
  86400: '1d', 604800: '1wk', 2592000: '1mo', 7776000: '1mo',
}

function listSymbols() { return SYMBOLS }
function listTimeframes() { return TIMEFRAMES }
function getSymbolMeta(symbol) { return SYMBOLS.find((s) => s.symbol === symbol) || null }

// Agrège des bougies 60m en bougies multi-heures (buckets alignés sur granularity s UTC).
function aggregateToGranularity(hourly, targetGranularity) {
  const buckets = new Map()
  for (const c of hourly) {
    const key = Math.floor(c.time / targetGranularity) * targetGranularity
    const b = buckets.get(key)
    if (!b) buckets.set(key, { time: key, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })
    else {
      b.high = Math.max(b.high, c.high)
      b.low = Math.min(b.low, c.low)
      b.close = c.close
      b.volume += c.volume || 0
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time)
}

// Récupère les bougies OHLC de `start` à `end` (epoch secondes).
async function fetchCandles({ symbol, granularity, start, end, count }) {
  const interval = INTERVAL_BY_GRANULARITY[granularity]
  if (!interval) throw new Error('Granularité non supportée par Yahoo : ' + granularity)
  
  const targetCount = Math.min(Math.max(Number(count) || 300, 10), MAX_CANDLES)
  const p2 = (end && !isNaN(end)) ? Math.floor(end) : Math.floor(Date.now() / 1000)
  let p1 = (start && !isNaN(start)) ? Math.floor(start) : null

  // Si start n'est pas fourni, invalide ou supérieur/égal à end, calcul sécurisé
  if (p1 == null || !(p1 < p2)) {
    p1 = p2 - Math.max(targetCount * granularity * 2, 86400 * 3)
  }
  if (p1 >= p2) {
    p1 = p2 - Math.max(granularity * 10, 86400)
  }

  const url = `${BASE}/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=${interval}`
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), 4500) : null
  let res
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA }, signal: controller ? controller.signal : undefined })
  } finally {
    if (timer) clearTimeout(timer)
  }
  if (!res.ok) throw new Error(`Yahoo: échec chart (${res.status})`)
  const j = await res.json()
  const r = j && j.chart && j.chart.result && j.chart.result[0]
  if (!r || !Array.isArray(r.timestamp)) return []
  const q = r.indicators && r.indicators.quote && r.indicators.quote[0]
  if (!q) return []

  const buckets = new Map()
  const getYahooBucketTime = (rawTime) => {
    const g = Number(granularity)
    if (g === 604800) {
      const d = new Date(rawTime * 1000)
      const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
      const day = (t.getUTCDay() + 6) % 7
      t.setUTCDate(t.getUTCDate() - day)
      return Math.floor(t.getTime() / 1000)
    }
    if (g === 2592000) {
      const d = new Date(rawTime * 1000)
      return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000)
    }
    if (g === 7776000) {
      const d = new Date(rawTime * 1000)
      const qMonth = Math.floor(d.getUTCMonth() / 3) * 3
      return Math.floor(Date.UTC(d.getUTCFullYear(), qMonth, 1) / 1000)
    }
    return Math.floor(rawTime / granularity) * granularity
  }
  for (let i = 0; i < r.timestamp.length; i++) {
    const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i]
    if (o == null || h == null || l == null || c == null) continue // bougie incomplète (gap)
    const rawTime = r.timestamp[i]
    const bucketTime = getYahooBucketTime(rawTime)
    const existing = buckets.get(bucketTime)
    if (!existing) {
      buckets.set(bucketTime, {
        time: bucketTime,
        open: Number(o),
        high: Number(h),
        low: Number(l),
        close: Number(c),
        volume: Number(q.volume ? (q.volume[i] || 0) : 0),
      })
    } else {
      existing.high = Math.max(existing.high, Number(h))
      existing.low = Math.min(existing.low, Number(l))
      existing.close = Number(c)
      existing.volume += Number(q.volume ? (q.volume[i] || 0) : 0)
    }
  }
  const candles = Array.from(buckets.values()).sort((a, b) => a.time - b.time)
  return candles.length > MAX_CANDLES ? candles.slice(candles.length - MAX_CANDLES) : candles
}

module.exports = {
  name: 'yahoo',
  label: 'Yahoo Finance (Forex / Métaux / Indices)',
  available: true,
  listSymbols,
  listTimeframes,
  getSymbolMeta,
  fetchCandles,
}
