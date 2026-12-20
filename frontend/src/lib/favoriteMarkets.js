import { useAuthStore } from '../store/authStore';

const FAV_EVENT = 'lfx-favorite-markets-updated';

const SYMBOL_ALIAS_TABLE = {
  OTCSPC: 'US500', SPX: 'US500', SPX500: 'US500',
  OTCNDX: 'US100', NDQ: 'US100', NAS100: 'US100',
  OTCDJI: 'US30', DJI: 'US30',
  BTCUSDT: 'BTCUSD', ETHUSDT: 'ETHUSD', SOLUSDT: 'SOLUSD',
  XRPUSDT: 'XRPUSD', LTCUSDT: 'LTCUSD',
};

export function canonicalFavoriteKey(sym) {
  const raw = String(sym || '').trim().toUpperCase().replace(/[\/\s_-]/g, '');
  const stripped = raw.replace(/^(FRX|CRY)/, '');
  return SYMBOL_ALIAS_TABLE[raw] || SYMBOL_ALIAS_TABLE[stripped] || stripped;
}

function getUserScope() {
  try {
    const u = useAuthStore.getState()?.user;
    if (u?.id || u?._id) return String(u.id || u._id);
    if (u?.email) return String(u.email).toLowerCase();
  } catch (_) {}
  return 'guest';
}

function favStorageKey() {
  return `lfx_favorite_markets_${getUserScope()}`;
}

export function loadFavoriteMarkets(defaultList = []) {
  try {
    const scoped = localStorage.getItem(favStorageKey());
    if (scoped) {
      const parsed = JSON.parse(scoped);
      if (Array.isArray(parsed)) return parsed;
    }
    const globalRaw = localStorage.getItem('lfx_favorite_markets_v1');
    if (globalRaw) {
      const parsed = JSON.parse(globalRaw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) {}
  return Array.isArray(defaultList) ? defaultList.map(canonicalFavoriteKey).filter(Boolean) : [];
}

export function saveFavoriteMarkets(list) {
  const unique = Array.from(new Set((Array.isArray(list) ? list : []).map(canonicalFavoriteKey).filter(Boolean)));
  try {
    localStorage.setItem(favStorageKey(), JSON.stringify(unique));
    localStorage.setItem('lfx_favorite_markets_v1', JSON.stringify(unique));
    window.dispatchEvent(new CustomEvent(FAV_EVENT, { detail: unique }));
  } catch (_) {}
  return unique;
}

export function toggleFavoriteMarket(symbol, defaultList = []) {
  const key = canonicalFavoriteKey(symbol);
  if (!key) {
    const cur = loadFavoriteMarkets(defaultList);
    return { favorites: cur, list: cur, added: false };
  }
  const current = loadFavoriteMarkets(defaultList);
  const exists = current.includes(key);
  const next = exists ? current.filter((k) => k !== key) : [...current, key];
  const saved = saveFavoriteMarkets(next);
  return { favorites: saved, list: saved, added: !exists };
}

export function isFavoriteMarket(symbol, favList = null) {
  const key = canonicalFavoriteKey(symbol);
  if (!key) return false;
  const list = Array.isArray(favList) ? favList : loadFavoriteMarkets();
  return list.some((k) => canonicalFavoriteKey(k) === key);
}

export function subscribeFavoriteMarkets(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e) => {
    callback(Array.isArray(e?.detail) ? e.detail : loadFavoriteMarkets());
  };
  window.addEventListener(FAV_EVENT, handler);
  return () => window.removeEventListener(FAV_EVENT, handler);
}

// Persistance du dernier marché et timeframe analysé (survit au rafraîchissement et déconnexion/reconnexion)
export function loadLastMarket(mode = 'demo', fallbackSymbol = 'EURUSD', fallbackTimeframe = 'H1') {
  const scope = getUserScope();
  const keys = [`lfx_last_market_${mode}_${scope}`, `lfx_last_market_${mode}_latest`];
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed?.symbol) {
        return {
          symbol: parsed.symbol,
          timeframe: parsed.timeframe || fallbackTimeframe,
        };
      }
    } catch (_) {}
  }
  return { symbol: fallbackSymbol, timeframe: fallbackTimeframe };
}

export function saveLastMarket(mode = 'demo', symbol, timeframe) {
  if (!symbol) return;
  const scope = getUserScope();
  const payload = JSON.stringify({ symbol, timeframe: timeframe || 'H1', updatedAt: Date.now() });
  try {
    if (scope !== 'guest') {
      localStorage.setItem(`lfx_last_market_${mode}_${scope}`, payload);
    }
    localStorage.setItem(`lfx_last_market_${mode}_latest`, payload);
  } catch (_) {}
}
