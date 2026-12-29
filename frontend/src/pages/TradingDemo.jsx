// Terminal Trading Demo — page conteneur. Assemble l'en-tête compte, la watchlist,
// le graphique, le ticket d'ordre et les panneaux positions/ordres/historique.
// Cotations temps réel via WebSocket ; métriques rafraîchies périodiquement (serveur
// = source de vérité). Responsive : disposition bureau + navigation mobile.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LineChart, ShoppingCart, List, Clock, History as HistoryIcon, Star, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { demoApi, DEMO_CATEGORIES, DEFAULT_DEMO_INSTRUMENTS } from '../lib/demoApi';
import {
  loadLastMarket,
  saveLastMarket,
  loadFavoriteMarkets,
  saveFavoriteMarkets,
  toggleFavoriteMarket,
  subscribeFavoriteMarkets,
  canonicalFavoriteKey,
} from '../lib/favoriteMarkets';
import { useMarketSocket } from '../hooks/useMarketSocket';
import AccountHeader from '../components/trading-demo/AccountHeader';
import Watchlist from '../components/trading-demo/Watchlist';
import DemoChart from '../components/trading-demo/DemoChart';
import OrderTicket from '../components/trading-demo/OrderTicket';
import { PositionsPanel, OrdersPanel, HistoryPanel, CloseDialog, EditStopsDialog } from '../components/trading-demo/Panels';
import { useLanguageStore } from '../store/languageStore';

const SYMBOL_ALIASES_DEMO = {
  OTCSPC: 'US500', SPX: 'US500', SPX500: 'US500',
  OTCNDX: 'US100', NDQ: 'US100', NAS100: 'US100',
  OTCDJI: 'US30', DJI: 'US30',
  BTCUSDT: 'BTCUSD', ETHUSDT: 'ETHUSD', SOLUSDT: 'SOLUSD', XRPUSDT: 'XRPUSD', LTCUSDT: 'LTCUSD',
};

function canonicalDemoKey(sym) {
  const raw = String(sym || '').trim().toUpperCase().replace(/[\/\s_-]/g, '');
  const stripped = raw.replace(/^(FRX|CRY)/, '');
  return SYMBOL_ALIASES_DEMO[raw] || SYMBOL_ALIASES_DEMO[stripped] || stripped;
}

function findMatchingInstrument(list, targetSym) {
  if (!Array.isArray(list) || !targetSym) return null;
  const exact = list.find((i) => i.symbol === targetSym);
  if (exact) return exact;
  const targetKey = canonicalDemoKey(targetSym);
  return list.find((i) => canonicalDemoKey(i.symbol) === targetKey) || null;
}

function buildFallbackInstrument(targetSym) {
  const clean = canonicalDemoKey(targetSym) || 'EURUSD';
  const isJpy = clean.includes('JPY');
  const isMetal = /^X(AU|AG|PT|PD)/.test(clean);
  const isCrypto = /^(BTC|ETH|SOL|XRP|LTC|BNB)/.test(clean);
  const isIndex = /^(US500|US100|US30|OTC|UK100|DE40|FR40|JP225)/.test(clean);
  const isForex = /^(EUR|GBP|USD|JPY|CHF|CAD|AUD|NZD){2}$/.test(clean);
  const displayName = isForex ? `${clean.slice(0, 3)} / ${clean.slice(3)}` : clean;
  return {
    symbol: targetSym,
    name: displayName,
    category: isForex ? 'FOREX' : isMetal ? 'METALS' : isCrypto ? 'CRYPTO' : isIndex ? 'INDICES' : 'SYNTHETIC',
    digits: isJpy ? 3 : isForex ? 5 : 2,
    pip_size: isJpy ? 0.01 : isForex ? 0.0001 : 0.1,
    contract_size: isForex ? 100000 : 1,
    leverage: 100,
    min_lot: 0.01,
    max_lot: 100,
    lot_step: 0.01,
  };
}

const REFRESH_MS = 15000;
const TABS = [
  { key: 'chart', label: 'Graphique', Icon: LineChart },
  { key: 'trade', label: 'Trader', Icon: ShoppingCart },
  { key: 'positions', label: 'Positions', Icon: List },
  { key: 'orders', label: 'Ordres', Icon: Clock },
  { key: 'history', label: 'Historique', Icon: HistoryIcon },
  { key: 'watchlist', label: 'Marchés', Icon: Star },
];

export default function TradingDemo() {
  const { language } = useLanguageStore();
  const isEn = language === 'en';

  const getTabLabel = (key) => {
    switch (key) {
      case 'chart': return isEn ? 'Chart' : 'Graphique';
      case 'trade': return isEn ? 'Trade' : 'Trader';
      case 'positions': return isEn ? 'Positions' : 'Positions';
      case 'orders': return isEn ? 'Orders' : 'Ordres';
      case 'history': return isEn ? 'History' : 'Historique';
      case 'watchlist': return isEn ? 'Markets' : 'Marchés';
      default: return key;
    }
  };

  const [account, setAccount] = useState(null);
  const [instruments, setInstruments] = useState(DEFAULT_DEMO_INSTRUMENTS);
  const [favorites, setFavorites] = useState(() => loadFavoriteMarkets(['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'R_75']));
  const [positions, setPositions] = useState([]);
  const [orders, setOrders] = useState([]);
  const [trades, setTrades] = useState([]);

  const [cat, setCat] = useState('FOREX');
  const initialDemoMarket = useMemo(() => loadLastMarket('demo', 'EURUSD', 'H1'), []);
  const [selected, setSelected] = useState(initialDemoMarket.symbol);
  const [timeframe, setTimeframe] = useState(initialDemoMarket.timeframe);

  useEffect(() => {
    saveLastMarket('demo', selected, timeframe);
  }, [selected, timeframe]);

  useEffect(() => {
    return subscribeFavoriteMarkets((nextFavs) => setFavorites(nextFavs));
  }, []);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState('chart');
  const [closeTarget, setCloseTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);

  const refsBaseline = useRef({}); // symbol -> premier mid vu (pour la variation %)

  // Symboles à suivre en temps réel : symbole actif en priorité #1 + favoris + catégorie courante.
  const visibleSymbols = useMemo(() => {
    const catSyms = instruments.filter((i) => i.category === cat).map((i) => i.symbol);
    return Array.from(new Set([selected, ...favorites, ...catSyms].filter(Boolean)));
  }, [instruments, cat, favorites, selected]);

  const { quotes, connected } = useMarketSocket(visibleSymbols);

  // Mémorise la 1re cotation vue par symbole (baseline variation %).
  useEffect(() => {
    for (const [sym, q] of Object.entries(quotes)) {
      if (refsBaseline.current[sym] == null && q?.mid > 0) refsBaseline.current[sym] = q.mid;
    }
  }, [quotes]);

  const selectedInstrument = useMemo(() => {
    const fromInst = findMatchingInstrument(instruments, selected);
    if (fromInst) return fromInst;
    const fromDefaults = findMatchingInstrument(DEFAULT_DEMO_INSTRUMENTS, selected);
    if (fromDefaults) return fromDefaults;
    return selected ? buildFallbackInstrument(selected) : DEFAULT_DEMO_INSTRUMENTS[0];
  }, [instruments, selected]);
  const selectedQuote = quotes[selectedInstrument?.symbol] || quotes[selected] || null;

  // Chargements initiaux (résilients : chaque appel a un fallback indépendant).
  const loadStatic = async () => {
    try {
      const inst = await demoApi.instruments();
      if (Array.isArray(inst?.instruments) && inst.instruments.length > 0) {
        setInstruments(inst.instruments);
      }
    } catch (_) {
      setInstruments((prev) => (prev && prev.length ? prev : DEFAULT_DEMO_INSTRUMENTS));
    }
    try {
      const wl = await demoApi.watchlist();
      if (Array.isArray(wl?.symbols) && wl.symbols.length > 0) {
        const local = loadFavoriteMarkets([]);
        const merged = Array.from(new Set([...local, ...wl.symbols.map(canonicalFavoriteKey)]));
        setFavorites(saveFavoriteMarkets(merged));
      }
    } catch (_) {}
  };
  const refresh = async () => {
    try {
      const [acc, pos, ord] = await Promise.all([demoApi.getAccount(), demoApi.positions(), demoApi.orders()]);
      setAccount(acc.account); setPositions(pos.positions || []); setOrders(ord.orders || []);
    } catch (e) { /* silencieux (poll) */ }
  };
  const loadHistory = async () => {
    try { const h = await demoApi.history(); setTrades(h.trades || []); } catch (e) { /* noop */ }
  };

  useEffect(() => { loadStatic(); refresh(); }, []);
  useEffect(() => {
    const t = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refresh();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (activeTab === 'history') loadHistory(); }, [activeTab]);

  // Actions.
  const onMarket = async (body) => { setBusy(true); try { const r = await demoApi.openMarket(body); setAccount(r.account); await refresh(); } finally { setBusy(false); } };
  const onPending = async (body) => { setBusy(true); try { await demoApi.createPending(body); await refresh(); } finally { setBusy(false); } };
  const doClose = async (vol) => { try { await demoApi.closePosition(closeTarget.id, vol); toast.success('Position fermée'); setCloseTarget(null); await refresh(); await loadHistory(); } catch (e) { toast.error(e.response?.data?.message || 'Échec'); } };
  const doEdit = async (body) => { try { await demoApi.updatePosition(editTarget.id, body); toast.success('SL/TP mis à jour'); setEditTarget(null); await refresh(); } catch (e) { toast.error(e.response?.data?.message || 'Échec'); } };
  const cancelOrder = async (o) => { try { await demoApi.cancelPending(o.id); toast.success('Ordre annulé'); await refresh(); } catch (e) { toast.error('Échec'); } };
  const toggleFav = async (symbol, isFav) => {
    const { favorites: nextLocal } = toggleFavoriteMarket(symbol, ['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'R_75']);
    setFavorites(nextLocal);
    try {
      await demoApi.updateWatchlist(symbol, isFav ? 'remove' : 'add');
    } catch (_) {}
  };
  const resetAccount = async () => { try { const r = await demoApi.reset(); setAccount(r.account); await refresh(); await loadHistory(); toast.success('Compte démo réinitialisé'); } catch (e) { toast.error('Échec'); } };

  const handleSelectSymbol = (rawSym) => {
    const matched = findMatchingInstrument(instruments, rawSym) || findMatchingInstrument(DEFAULT_DEMO_INSTRUMENTS, rawSym);
    setSelected(matched ? matched.symbol : rawSym);
  };

  const watchlistEl = (
    <Watchlist instruments={instruments} quotes={quotes} refs={refsBaseline.current}
      selected={selected} onSelect={(s) => { handleSelectSymbol(s); setActiveTab('chart'); }}
      favorites={favorites} onToggleFav={toggleFav} cat={cat} onCat={setCat} />
  );
  const chartEl = (
    <DemoChart
      symbol={selectedInstrument?.symbol || selected}
      symbolName={selectedInstrument?.name}
      symbols={instruments}
      onSelectSymbol={handleSelectSymbol}
      timeframe={timeframe}
      onSelectTimeframe={setTimeframe}
      liveQuote={selectedQuote}
      allQuotes={quotes}
      positions={positions}
      orders={orders}
      onOpenTrade={() => setActiveTab('trade')}
      onPlaceMarket={onMarket}
      onPlacePending={onPending}
    />
  );
  const ticketEl = (
    <OrderTicket instrument={selectedInstrument} quote={selectedQuote} onMarket={onMarket} onPending={onPending} busy={busy} />
  );

  const isChartView = activeTab === 'chart';

  // En vue graphique : bloquer le scroll du document pour que le graphique et le logo restent parfaitement fixes
  useEffect(() => {
    if (isChartView) {
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = '';
      };
    } else {
      document.body.style.overflow = '';
    }
  }, [isChartView]);


  return (
    <div className={`w-full ${isChartView ? 'h-full flex-1 min-h-0 flex flex-col overflow-hidden bg-background pb-[52px] lg:pb-0' : 'space-y-4 p-3 sm:p-5 max-w-7xl mx-auto pb-20'}`}>
      {/* Barre de navigation des onglets : masquée sur téléphone pour éviter le doublon avec la barre du bas */}
      <div className={`hidden lg:flex items-center justify-between gap-2 border-b bg-card/75 backdrop-blur px-2 sm:px-4 py-2 ${isChartView ? 'flex-shrink-0 pl-28 sm:pl-32' : ''}`}>
        <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto">
          {TABS.map(({ key, label, Icon }) => {
            const count = key === 'positions' ? positions.length : key === 'orders' ? orders.length : null;
            return (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  activeTab === key
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{getTabLabel(key)}</span>
                {count != null && count > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    activeTab === key ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-primary/15 text-primary'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${connected ? 'bg-green-500/10 text-green-600' : 'bg-yellow-500/10 text-yellow-600'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-green-500 animate-pulse' : 'bg-yellow-500'}`} />
            <span className="hidden sm:inline">{connected ? (isEn ? 'Live' : 'En direct') : (isEn ? 'Connecting...' : 'Connexion...')}</span>
          </span>
          {isChartView && (
            <button
              onClick={() => setActiveTab('trade')}
              className="hidden sm:flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              <ShoppingCart className="h-3.5 w-3.5" /> {isEn ? 'Trade' : 'Trader'}
            </button>
          )}
        </div>
      </div>

      {/* AccountHeader (Balance, Equity, Marge...) : VISIBLE UNIQUEMENT SUR trade, positions, orders, history */}
      {['trade', 'positions', 'orders', 'history'].includes(activeTab) && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg md:text-xl font-extrabold flex items-center gap-2">
              <LineChart className="h-5 w-5 text-primary" /> {isEn ? 'Demo Account' : 'Compte Démo'}
            </h1>
            <button
              onClick={resetAccount}
              className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border bg-card hover:bg-accent transition-colors font-medium"
            >
              <RefreshCw className="h-3.5 w-3.5" /> {isEn ? 'Reset Account' : 'Réinitialiser le compte'}
            </button>
          </div>
          <AccountHeader account={account} connected={connected} />
        </div>
      )}

      {/* Contenu principal : le graphique occupe tout l'espace vertical disponible sans espace mort en bas ni sur les côtés */}
      {isChartView && (
        <div className="flex-1 min-h-0 w-full p-0 m-0 overflow-hidden">
          {chartEl}
        </div>
      )}

      {activeTab === 'trade' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-1">{ticketEl}</div>
          <div className="hidden lg:block lg:col-span-2 space-y-4">
            <div className="h-[460px] rounded-xl border overflow-hidden bg-card">
              {chartEl}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'positions' && (
        <div className="border rounded-xl bg-card/40 p-2 sm:p-4">
          <PositionsPanel positions={positions} quotes={quotes} onClose={setCloseTarget} onUpdate={setEditTarget} />
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="border rounded-xl bg-card/40 p-2 sm:p-4">
          <OrdersPanel orders={orders} onCancel={cancelOrder} />
        </div>
      )}

      {activeTab === 'history' && (
        <div className="border rounded-xl bg-card/40 p-2 sm:p-4">
          <HistoryPanel trades={trades} />
        </div>
      )}

      {activeTab === 'watchlist' && (
        <div className="max-w-3xl mx-auto h-[75vh]">
          {watchlistEl}
        </div>
      )}

      {/* Navigation mobile fixe au bas */}
      <div className="fixed bottom-0 inset-x-0 z-40 flex justify-around border-t bg-background/95 backdrop-blur py-1.5 lg:hidden">
        {TABS.map(({ key, label, Icon }) => {
          const count = key === 'positions' ? positions.length : key === 'orders' ? orders.length : null;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`relative flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-medium transition-colors ${
                activeTab === key ? 'text-primary font-bold' : 'text-muted-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{getTabLabel(key)}</span>
              {count != null && count > 0 && (
                <span className="absolute top-0 right-1 min-w-[14px] h-[14px] px-0.5 rounded-full bg-primary text-primary-foreground text-[8px] flex items-center justify-center font-bold">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {closeTarget && <CloseDialog position={closeTarget} onConfirm={doClose} onCancel={() => setCloseTarget(null)} />}
      {editTarget && <EditStopsDialog position={editTarget} onConfirm={doEdit} onCancel={() => setEditTarget(null)} />}
    </div>
  );
}
