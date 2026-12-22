import React, { useState, useEffect } from 'react';
import {
  Bookmark, Bell, Layers, Calendar, Newspaper, MessageSquare,
  HelpCircle, X, Trash2, Eye, Sparkles, LayoutGrid, ChevronDown, Star, Clock,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguageStore } from '../../store/languageStore';
import { useCandleCountdown } from './chartShared';
import {
  loadFavoriteMarkets,
  toggleFavoriteMarket,
  isFavoriteMarket,
  subscribeFavoriteMarkets,
} from '../../lib/favoriteMarkets';
import { demoApi } from '../../lib/demoApi';

const TIME_RANGES = [
  { key: '1D', bars: 24 },
  { key: '5D', bars: 60 },
  { key: '1M', bars: 120 },
  { key: '3M', bars: 200 },
  { key: '6M', bars: 320 },
  { key: 'YTD', bars: 400 },
  { key: '1Y', bars: 520 },
  { key: '5Y', bars: 800 },
  { key: 'All', bars: 1200 },
];

/**
 * Barre de statut supérieure TradingView (sur le canvas du graphique) :
 * - Ligne 1 : Paire · TF · Source | ● Open | O H L C + Variation (+%)
 * - Ligne 2 : Boutons rapides [ SELL | Spread | BUY ]
 */
export function TradingViewStatusLine({
  symbolName,
  timeframe,
  currentCandle,
  digits = 5,
  pip = 0.0001,
  onBuy,
  onSell,
  onOpenSymbolPicker,
  showBuySell = true,
  countdownText = '',
  currencyCode = 'USD',
}) {
  const { formatted: autoCountdown, remainingSeconds } = useCandleCountdown(timeframe);
  const displayCountdown = countdownText || autoCountdown;
  const isUrgentCountdown = !countdownText && remainingSeconds <= 30;

  const open = Number(currentCandle?.open);
  const high = Number(currentCandle?.high);
  const low = Number(currentCandle?.low);
  const close = Number(currentCandle?.close);
  const hasCandle = Number.isFinite(open) && Number.isFinite(close) && close > 0;
  const change = hasCandle ? close - open : 0;
  const changePct = hasCandle && open > 0 ? (change / open) * 100 : 0;
  const isUp = change >= 0;

  const spreadPips = 0.7;
  const halfSpread = (spreadPips * pip) / 2;
  const sellPrice = hasCandle ? (close - halfSpread).toFixed(digits) : '—';
  const buyPrice = hasCandle ? (close + halfSpread).toFixed(digits) : '—';

  return (
    <>
      <div className="pointer-events-none absolute left-2 top-1.5 z-20 flex flex-col gap-1 max-w-[calc(100%-90px)]">
        {/* Ligne 1 : Paire cliquable (sans Deriv), TF, Statut Open, OHLC */}
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1.5 rounded-md bg-background/85 backdrop-blur-xs px-2 py-0.5 text-[11px] shadow-xs border border-border/40">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (typeof onOpenSymbolPicker === 'function') {
                onOpenSymbolPicker();
              } else {
                window.dispatchEvent(new CustomEvent('lfx-open-symbol-picker'));
              }
            }}
            title="Changer de paire ou catégorie de marché"
            className="inline-flex items-center gap-1 font-bold text-foreground hover:text-primary hover:bg-muted/80 rounded px-1 -ml-1 py-0.5 transition-colors cursor-pointer"
          >
            <span>{symbolName || 'EUR/USD'} · {timeframe}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Open
          </span>
          {displayCountdown && (
            <span
              title={`Temps restant avant la clôture de la bougie (${timeframe})`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded font-mono text-[10px] font-bold tabular-nums border ${
                isUrgentCountdown
                  ? 'border-red-500/60 bg-red-500/10 text-red-500 animate-pulse'
                  : 'border-border/60 bg-muted/60 text-foreground'
              }`}
            >
              <Clock className="h-2.5 w-2.5 text-primary shrink-0" />
              <span>{displayCountdown}</span>
            </span>
          )}
          {hasCandle && (
            <span className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span className="text-muted-foreground">O<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{open.toFixed(digits)}</span></span>
              <span className="text-muted-foreground">H<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{high.toFixed(digits)}</span></span>
              <span className="text-muted-foreground">L<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{low.toFixed(digits)}</span></span>
              <span className="text-muted-foreground">C<span className={isUp ? 'text-[#089981]' : 'text-[#f23645]'}>{close.toFixed(digits)}</span></span>
              <span className={`font-semibold ${isUp ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                {isUp ? '+' : ''}{change.toFixed(digits)} ({isUp ? '+' : ''}{changePct.toFixed(2)}%)
              </span>
            </span>
          )}
        </div>

        {/* Ligne 2 : Boutons TradingView SELL | Spread | BUY */}
        {showBuySell && (
          <div className="pointer-events-auto inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSell?.(close)}
              className="flex flex-col items-center justify-center min-w-[66px] px-2 py-0.5 rounded-md border border-[#f23645] bg-background/95 hover:bg-[#f23645]/10 transition-colors shadow-xs cursor-pointer"
            >
              <span className="text-[11px] font-bold font-mono text-[#f23645] leading-tight tabular-nums">{sellPrice}</span>
              <span className="text-[8px] font-bold uppercase tracking-wider text-[#f23645]/90 leading-none">SELL</span>
            </button>
            <span className="text-[10px] font-mono font-semibold text-muted-foreground px-0.5 tabular-nums">
              {spreadPips.toFixed(1)}
            </span>
            <button
              type="button"
              onClick={() => onBuy?.(close)}
              className="flex flex-col items-center justify-center min-w-[66px] px-2 py-0.5 rounded-md border border-[#2962ff] bg-background/95 hover:bg-[#2962ff]/10 transition-colors shadow-xs cursor-pointer"
            >
              <span className="text-[11px] font-bold font-mono text-[#2962ff] leading-tight tabular-nums">{buyPrice}</span>
              <span className="text-[8px] font-bold uppercase tracking-wider text-[#2962ff]/90 leading-none">BUY</span>
            </button>
          </div>
        )}
      </div>

      {/* Pilule devise en haut à droite sur l'axe des prix */}
      <div className="pointer-events-none absolute right-2 top-1.5 z-20 hidden sm:flex items-center">
        <span className="px-2 py-0.5 rounded border border-border/60 bg-background/90 text-[11px] font-semibold text-foreground shadow-xs">
          {currencyCode}
        </span>
      </div>
    </>
  );
}

/**
 * Barre inférieure TradingView : 1D 5D 1M 3M 6M YTD 1Y 5Y All | Horloge UTC | % log auto
 */
export function TradingViewBottomBar({ chartRef, containerRef, onSelectRange }) {
  const [activeRange, setActiveRange] = useState('3M');
  const [clock, setClock] = useState('');
  const [autoScale, setAutoScale] = useState(true);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      const offsetMin = -now.getTimezoneOffset();
      const offsetH = Math.floor(offsetMin / 60);
      const sign = offsetH >= 0 ? '+' : '';
      setClock(`${hh}:${mm}:${ss} UTC${sign}${offsetH}`);
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  const handleRangeClick = (r) => {
    setActiveRange(r.key);
    const chart = chartRef?.current;
    if (chart) {
      try {
        const w = containerRef?.current?.clientWidth || 800;
        const barSpace = Math.max(2, Math.min(24, (w - 80) / r.bars));
        chart.setBarSpace?.(barSpace);
        chart.scrollToRealTime?.();
      } catch (_) {}
    }
    onSelectRange?.(r.key);
  };

  return (
    <div
      data-chart-toolbar
      className="flex items-center justify-between gap-2 border-t border-border/70 bg-card/95 px-2 py-1 text-[11px] text-foreground shrink-0 select-none overflow-x-auto no-scrollbar"
    >
      {/* Plages temporelles à gauche */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        {TIME_RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => handleRangeClick(r)}
            className={`px-1.5 py-0.5 rounded font-semibold transition-colors cursor-pointer ${
              activeRange === r.key
                ? 'bg-muted text-primary font-bold'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
            }`}
          >
            {r.key}
          </button>
        ))}
      </div>

      {/* Horloge + Auto Scale à droite */}
      <div className="flex items-center gap-2 shrink-0 text-muted-foreground font-mono">
        <span className="hidden xs:inline tabular-nums">{clock}</span>
        <span className="h-3 w-px bg-border/70 hidden xs:inline" />
        <button
          type="button"
          onClick={() => {
            setAutoScale((v) => !v);
            chartRef?.current?.adjustPaneViewport?.(false, true, true, true, true);
          }}
          className={`px-1.5 py-0.5 rounded font-sans font-semibold transition-colors cursor-pointer ${
            autoScale ? 'text-primary bg-primary/10' : 'hover:bg-muted'
          }`}
        >
          auto
        </button>
      </div>
    </div>
  );
}

/**
 * Barre d'outils droite TradingView (Watchlist, Alertes, Objets, Calendrier, News)
 */
export function TradingViewRightBar({
  symbols = [],
  symbol,
  onSelectSymbol,
  alertsManager,
  onOpenAlertModal,
  activeIndicators = {},
  overlayManager,
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [drawer, setDrawer] = useState(null); // 'watchlist' | 'alerts' | 'objects' | null
  const [watchlistFilter, setWatchlistFilter] = useState('favorites'); // 'favorites' | 'all'
  const [favoriteMarkets, setFavoriteMarkets] = useState(() => loadFavoriteMarkets(['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'R_75']));

  useEffect(() => subscribeFavoriteMarkets(setFavoriteMarkets), []);

  const handleToggleFav = (sym, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const { favorites: nextFavs, added } = toggleFavoriteMarket(sym, ['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'R_75']);
    setFavoriteMarkets(nextFavs);
    demoApi.updateWatchlist(sym, added ? 'add' : 'remove').catch(() => {});
  };

  useEffect(() => {
    const onOpenObjTree = () => setDrawer('objects');
    window.addEventListener('lfx-open-object-tree', onOpenObjTree);
    return () => window.removeEventListener('lfx-open-object-tree', onOpenObjTree);
  }, []);

  const activeAlerts = alertsManager?.alerts || [];
  const activeIndList = Object.keys(activeIndicators).filter((k) => activeIndicators[k]);
  const drawingsList = drawer === 'objects' ? (overlayManager?.listDrawings?.() || []) : [];

  return (
    <div className="relative flex shrink-0">
      {/* Tiroir latéral droit */}
      {drawer && (
        <div className="w-56 sm:w-64 border-l border-border/70 bg-card text-card-foreground flex flex-col overflow-hidden z-20 animate-in slide-in-from-right-4 duration-150">
          <div className="flex items-center justify-between px-3 py-2 border-b text-xs font-bold">
            <span>
              {drawer === 'watchlist' && (isEn ? 'Watchlist' : 'Liste de suivi')}
              {drawer === 'alerts' && (isEn ? 'Price Alerts' : 'Alertes de prix')}
              {drawer === 'objects' && (isEn ? 'Object Tree' : 'Objets & Indicateurs')}
            </span>
            <button type="button" onClick={() => setDrawer(null)} className="p-0.5 rounded hover:bg-muted">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1 text-xs">
            {drawer === 'watchlist' && (
              <>
                <div className="grid grid-cols-2 gap-1 mb-2 p-0.5 rounded-lg bg-muted/60">
                  <button
                    type="button"
                    onClick={() => setWatchlistFilter('favorites')}
                    className={`inline-flex items-center justify-center gap-1 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      watchlistFilter === 'favorites' ? 'bg-amber-500 text-white shadow-xs' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${watchlistFilter === 'favorites' ? 'fill-white text-white' : 'fill-amber-400 text-amber-400'}`} />
                    <span>{isEn ? 'Favorites' : 'Favoris'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWatchlistFilter('all')}
                    className={`py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      watchlistFilter === 'all' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isEn ? 'All' : 'Tous'} ({symbols.length})
                  </button>
                </div>
                {(() => {
                  const list = watchlistFilter === 'favorites'
                    ? symbols.filter((s) => isFavoriteMarket(s.symbol, favoriteMarkets))
                    : symbols;
                  if (list.length === 0) {
                    return (
                      <p className="text-muted-foreground text-center py-4 px-2 text-[11px]">
                        {watchlistFilter === 'favorites'
                          ? (isEn ? 'No favorites yet. Switch to "All" and click ★ on any pair.' : 'Aucun favori. Passez sur « Tous » et cliquez sur ★ sur vos paires.')
                          : (isEn ? 'No symbols' : 'Aucun symbole')}
                      </p>
                    );
                  }
                  return list.map((s) => {
                    const short = String(s.name || s.symbol).replace(/\s*\/\s*/g, '').replace(/^frx/i, '').replace(/^cry/i, '').toUpperCase();
                    const normKey = (v) => String(v || '').replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
                    const isActive = normKey(s.symbol) === normKey(symbol);
                    const isFav = isFavoriteMarket(s.symbol, favoriteMarkets);
                    return (
                      <div
                        key={s.symbol}
                        className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors ${
                          isActive ? 'bg-primary/15 text-primary font-bold' : 'hover:bg-muted'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => handleToggleFav(s.symbol, e)}
                          title={isFav ? (isEn ? 'Remove favorite' : 'Retirer des favoris') : (isEn ? 'Add favorite' : 'Ajouter aux favoris')}
                          className="p-0.5 rounded hover:bg-background/60 cursor-pointer shrink-0"
                        >
                          <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground hover:text-amber-400'}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectSymbol?.(s.symbol)}
                          className="flex-1 flex items-center justify-between text-left cursor-pointer min-w-0"
                        >
                          <span className="truncate">{short}</span>
                          <span className="text-[10px] text-muted-foreground uppercase ml-1 shrink-0">{s.category || 'FX'}</span>
                        </button>
                      </div>
                    );
                  });
                })()}
              </>
            )}

            {drawer === 'alerts' && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAlertModal?.()}
                  className="w-full mb-2 py-1.5 px-2 rounded-lg bg-primary text-primary-foreground font-bold text-xs"
                >
                  + {isEn ? 'Create Alert' : 'Nouvelle alerte'}
                </button>
                {activeAlerts.length === 0 ? (
                  <p className="text-muted-foreground text-center py-4">{isEn ? 'No active alerts' : 'Aucune alerte active'}</p>
                ) : (
                  activeAlerts.map((al) => (
                    <div key={al.id} className="flex items-center justify-between p-2 rounded-lg border bg-background">
                      <span className="font-mono font-bold">{al.targetPrice}</span>
                      <button type="button" onClick={() => alertsManager?.removeAlert?.(al.id)} className="text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </>
            )}

            {drawer === 'objects' && (
              <>
                <div className="text-[10px] font-bold uppercase text-muted-foreground px-1">
                  {isEn ? 'Indicators' : 'Indicateurs'} ({activeIndList.length})
                </div>
                {activeIndList.map((ind) => (
                  <div key={ind} className="flex items-center justify-between px-2 py-1.5 rounded bg-muted/40">
                    <span className="font-medium">{ind}</span>
                    <Eye className="h-3.5 w-3.5 text-primary" />
                  </div>
                ))}
                <div className="text-[10px] font-bold uppercase text-muted-foreground px-1 pt-2">
                  {isEn ? 'Drawings' : 'Tracés'} ({drawingsList.length || overlayManager?.drawingCount || 0})
                </div>
                {drawingsList.length > 0 && (
                  <div className="space-y-1 max-h-56 overflow-y-auto">
                    {drawingsList.map((ov, i) => (
                      <div key={ov.id || i} className="flex items-center justify-between gap-1 px-2 py-1 rounded bg-muted/40 text-[11px]">
                        <button
                          type="button"
                          onClick={() => overlayManager?.setSelectedOverlay?.(ov)}
                          className="truncate text-left flex-1 font-medium hover:text-primary"
                        >
                          {ov.extendData?.text?.trim() || ov.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => overlayManager?.deleteOverlay?.(ov)}
                          className="text-muted-foreground hover:text-destructive p-0.5"
                          title={isEn ? 'Remove drawing' : 'Supprimer'}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {(drawingsList.length > 0 || (overlayManager?.drawingCount || 0) > 0) && (
                  <button
                    type="button"
                    onClick={() => overlayManager?.deleteAllDrawings?.()}
                    className="w-full py-1.5 rounded-lg border border-destructive/40 text-destructive hover:bg-destructive/10 font-semibold"
                  >
                    {isEn ? 'Remove all drawings' : 'Supprimer tous les tracés'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Bande verticale d'icônes droite façon TradingView */}
      <div
        data-chart-toolbar
        className="hidden sm:flex flex-col items-center w-11 sm:w-12 bg-card/95 border-l border-border/70 py-2 gap-1.5 select-none shrink-0"
      >
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'watchlist' ? null : 'watchlist')}
          className={`flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${drawer === 'watchlist' ? 'bg-foreground text-background' : 'text-foreground/80 hover:bg-muted'}`}
          title={isEn ? 'Watchlist' : 'Liste de suivi'}
        >
          <Bookmark className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'alerts' ? null : 'alerts')}
          className={`relative flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${drawer === 'alerts' ? 'bg-foreground text-background' : 'text-foreground/80 hover:bg-muted'}`}
          title={isEn ? 'Alerts' : 'Alertes'}
        >
          <Bell className="h-5 w-5" />
          {activeAlerts.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold leading-tight">
              {activeAlerts.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'objects' ? null : 'objects')}
          className={`flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer ${drawer === 'objects' ? 'bg-foreground text-background' : 'text-foreground/80 hover:bg-muted'}`}
          title={isEn ? 'Object Tree' : 'Arborescence des objets'}
        >
          <Layers className="h-5 w-5" />
        </button>

        <div className="w-6 h-px bg-border/70 my-0.5" />

        <button
          type="button"
          onClick={() => toast.info(isEn ? 'AI Screener ready' : 'Screener prêt')}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-foreground/75 hover:bg-muted cursor-pointer"
          title="Screener"
        >
          <Sparkles className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setDrawer(drawer === 'watchlist' ? null : 'watchlist')}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-foreground/75 hover:bg-muted cursor-pointer"
          title="Calendar"
        >
          <Calendar className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => toast.info(isEn ? 'Market News feed active' : 'Flux d’actualités actif')}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-foreground/75 hover:bg-muted cursor-pointer"
          title="News"
        >
          <Newspaper className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => toast.info(isEn ? 'Community chat' : 'Chat communautaire')}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-foreground/75 hover:bg-muted cursor-pointer"
          title="Chat"
        >
          <MessageSquare className="h-5 w-5" />
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setDrawer(null)}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-foreground/75 hover:bg-muted cursor-pointer"
          title="Apps"
        >
          <LayoutGrid className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => toast.info('LiveFX Trading Terminal (TradingView UI)')}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-foreground/75 hover:bg-muted cursor-pointer"
          title="Help"
        >
          <HelpCircle className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
