import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { init, dispose } from 'klinecharts';
import { Button } from '../ui/button';
import { toast } from 'sonner';
import api from '../../lib/api';
import './chart-landscape.css';
import {
  CHART_STYLES, ensureCustomOverlaysAndIndicators, detectPriceDigits,
  DrawToolsMenu, IndicatorsMenu, ChartWatermark, useFullscreen,
  configureMT4Chart, ChartZoomControls, ChartHoverNavBar, buildKLineStyles,
  useChartStyles, ChartStyleButton, ChartStyleSettingsModal,
  useChartOverlayManager, SelectedOverlayBar, CandleCountdownBadge,
  ChartErrorBoundary, Dropdown, usePriceAlerts, ChartAlertsMenu,
  CreatePriceAlertDialog, ChartContextMenu, ChartTableViewModal, ChartQuickOrderModal,
  resetPriceY, setChartLatestPrice, setChartCandlesData,
  formatAlertNotificationMessage, useChartOnlyZoom,
} from './chartShared';
import TradingViewNavbar, { getStoredTvSettings } from './TradingViewNavbar';
import TradingViewSidebar from './TradingViewSidebar';
import MultiChartPane, { useMultiChartLayout } from './MultiChartPane';
import {
  useOrderflowTools,
  OrderbookPanel,
  OrderflowGuideModal,
  PaidPlanUpgradeModal,
  ActiveOrderflowBadges,
} from './OrderflowTools';
import {
  TradingViewStatusLine,
  TradingViewBottomBar,
  TradingViewRightBar,
} from './TradingViewChartOverlays';
import { useLanguageStore } from '../../store/languageStore';
import { useMarketSocket } from '../../hooks/useMarketSocket';
import {
  Play, Pause, RotateCcw, SkipForward, SkipBack, Film, Eye, Loader2,
  Maximize2, Minimize2, ArrowUpCircle, ArrowDownCircle, XCircle, Scissors,
  Trash2, Plus, Minus, Tag, Check, ChevronDown, ChevronUp, AlertCircle,
  PlusCircle, Zap,
} from 'lucide-react';

const REPLAY_SPEEDS = [
  { key: -8, label: '×-8', dir: -1, delay: 45, step: 2 },
  { key: -5, label: '×-5', dir: -1, delay: 75, step: 1 },
  { key: -3, label: '×-3', dir: -1, delay: 140, step: 1 },
  { key: -2, label: '×-2', dir: -1, delay: 250, step: 1 },
  { key: -1, label: '×-1', dir: -1, delay: 500, step: 1 },
  { key: 1,  label: '×+1', dir: 1,  delay: 500, step: 1 },
  { key: 2,  label: '×+2', dir: 1,  delay: 250, step: 1 },
  { key: 3,  label: '×+3', dir: 1,  delay: 140, step: 1 },
  { key: 5,  label: '×+5', dir: 1,  delay: 75, step: 1 },
  { key: 8,  label: '×+8', dir: 1,  delay: 45, step: 2 },
];

const ORDER_TYPES = [
  { key: 'market', label: 'Au Marché' },
  { key: 'buy_limit', label: 'Buy Limit' },
  { key: 'sell_limit', label: 'Sell Limit' },
  { key: 'buy_stop', label: 'Buy Stop' },
  { key: 'sell_stop', label: 'Sell Stop' },
];

const PIP_VALUE_PER_LOT = 10; // $ par pip et par lot standard (1.00 lot)

const fmtDateLong = (t) =>
  new Date(t * 1000).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const fmt$ = (n) => `${n >= 0 ? '+' : ''}${Number(n).toFixed(2)} $`;

export default function ReplayChart({
  candles, candlesSymbol, symbol, symbolName, symbols = [], onSelectSymbol,
  timeframe, timeframes = ['M1', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4', 'H6', 'H8', 'D1', 'W1', 'MN', '3M'], onSelectTimeframe,
  periodBounds,
  pip = 0.0001, lot = 0.1, initialBalance = 10000,
  loading = false, replaySignal = 0, jumpToStartSignal = 0, toolbarExtras = null, error = null, onRetry = null,
}) {
  useChartOnlyZoom();
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const timerRef = useRef(null);
  const indexRef = useRef(0);
  const cutIndexRef = useRef(null);
  const isCuttingRef = useRef(false);
  const hoveredCandleRef = useRef(null);

  const positionRef = useRef(null);         // { id, side, entryPrice, entryTime, lot, sl, tp }
  const pendingOrdersRef = useRef([]);     // Array<{ id, type, price, lot, sl, tp, createdAtTime }>
  const balanceRef = useRef(initialBalance);
  const indicatorPanesRef = useRef({});
  const lastJumpSignalRef = useRef(0);
  const pendingCutToStartRef = useRef(false);
  const activeReplayTimeRef = useRef(null);
  const lastSymbolRef = useRef(null);
  const klineDataRef = useRef([]);
  const hasLoadedOnceRef = useRef(false);
  const chartUnbindRef = useRef(null);
  const symbolRef = useRef(symbol);
  const timeframeRef = useRef(timeframe);
  const loadingMoreRef = useRef(false);
  const hasMoreHistoryRef = useRef(true);
  const skipNextApplyRef = useRef(false);

  useEffect(() => {
    symbolRef.current = symbol;
    timeframeRef.current = timeframe;
    hasMoreHistoryRef.current = true;
    loadingMoreRef.current = false;
  }, [symbol, timeframe]);

  const [prependedCandles, setPrependedCandles] = useState([]);
  useEffect(() => {
    setPrependedCandles([]);
    hasMoreHistoryRef.current = true;
    loadingMoreRef.current = false;
  }, [candles]);

  const [mode, setMode] = useState('full');       // 'full' | 'replay'
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);          // default ×+1
  const [index, setIndex] = useState(0);
  const [cutIndex, setCutIndex] = useState(null);
  const [isCutting, setIsCutting] = useState(false);

  // Positions et Ordres
  const [position, setPosition] = useState(null);
  const [pendingOrders, setPendingOrders] = useState([]);

  const { language, t } = useLanguageStore();
  const isEnglish = language === 'en';
  const alertsManager = usePriceAlerts(symbolName || 'BACKTEST', chartRef, {
    positions: position ? [position] : [],
    orders: pendingOrders,
    onServerAlertTriggered: (al) => {
      toast.warning(formatAlertNotificationMessage(al, symbolName || 'Prix', isEnglish), { duration: 8000 });
    },
  });
  const [balance, setBalance] = useState(initialBalance);
  const [closedTrades, setClosedTrades] = useState(0);

  // Formulaire de prise d'ordre
  const [orderType, setOrderType] = useState('market');
  const [orderLot, setOrderLot] = useState(lot || 0.1);
  const [orderPrice, setOrderPrice] = useState('');
  const [orderSl, setOrderSl] = useState('');
  const [orderTp, setOrderTp] = useState('');
  const [orderDropdownOpen, setOrderDropdownOpen] = useState(false);
  const [speedDropdownOpen, setSpeedDropdownOpen] = useState(false);
  const [pendingDropdownOpen, setPendingDropdownOpen] = useState(false);
  const [mobileBacktestOpen, setMobileBacktestOpen] = useState(false);
  const [mobileOrderOpen, setMobileOrderOpen] = useState(false);
  const mobileBacktestRef = useRef(null);

  useEffect(() => {
    if (!mobileBacktestOpen) return;
    const onOutside = (e) => {
      if (e.target?.closest?.('[data-chart-dropdown]') || e.target?.closest?.('[data-mobile-backtest-panel]')) return;
      if (mobileBacktestRef.current && mobileBacktestRef.current.contains(e.target)) return;
      setMobileBacktestOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [mobileBacktestOpen]);

  const [activeIndicators, setActiveIndicators] = useState({});
  const [fullscreen, setFullscreen] = useFullscreen();
  const [tvSettings, setTvSettings] = useState(() => getStoredTvSettings());

  // État du menu contextuel (clic-droit style TradingView) et modales d'alerte / tableau / ordre rapide Replay
  const [contextMenu, setContextMenu] = useState({ visible: false, x: 0, y: 0, price: null, formattedPrice: '', symbol: '', point: null });
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertTargetPrice, setAlertTargetPrice] = useState('');
  const [tableViewOpen, setTableViewOpen] = useState(false);
  const [quickOrderModal, setQuickOrderModal] = useState({ open: false, price: null });
  const [lockCursorTime, setLockCursorTime] = useState(null);

  const {
    styles: chartColors,
    applyStyles,
    applyPreset,
    resetDefault,
    open: styleModalOpen,
    setOpen: setStyleModalOpen,
  } = useChartStyles(chartRef);

  const overlayManager = useChartOverlayManager(chartRef, containerRef, { symbol: symbol || symbolName || 'REPLAY', timeframe, alertsManager });
  const restoreDrawingsRef = useRef(overlayManager.restoreDrawings);
  restoreDrawingsRef.current = overlayManager.restoreDrawings;
  const saveDrawingsRef = useRef(overlayManager.saveDrawings);
  saveDrawingsRef.current = overlayManager.saveDrawings;

  const {
    activeLayout,
    template: layoutTemplate,
    isMulti,
    activePaneIdx,
    setActivePaneIdx,
    maximizedPaneIdx,
    toggleMaximizePane,
    syncedViewport,
    setSyncedViewport,
    layoutManager,
    registerPaneController,
    activeChartRef,
    activeContainerRef,
    unifiedOverlayManager,
    activeNavbarSymbol,
    activeNavbarSymbolName,
    activeNavbarTimeframe,
    handleNavbarSelectSymbol,
    handleNavbarSelectTimeframe,
    handlePaneChangeTimeframe,
    handlePaneRequestSymbol,
  } = useMultiChartLayout({
    mode: 'backtest',
    symbol: symbol || 'frxEURUSD',
    symbolName,
    timeframe,
    symbols,
    onSelectSymbol,
    onSelectTimeframe,
    chartRef,
    containerRef,
    primaryOverlayManager: overlayManager,
  });

  const showGrid = isMulti && maximizedPaneIdx === null;
  const showPane0 = !isMulti || maximizedPaneIdx === null || maximizedPaneIdx === 0;
  const orderflow = useOrderflowTools({ chartRef: activeChartRef });

  const mergedCandles = useMemo(() => {
    const base = Array.isArray(candles) ? candles : [];
    if (!prependedCandles.length) return base;
    const seen = new Set();
    const out = [];
    for (const c of [...prependedCandles, ...base]) {
      if (!c || c.time == null || seen.has(c.time)) continue;
      seen.add(c.time);
      out.push(c);
    }
    return out.sort((a, b) => a.time - b.time);
  }, [prependedCandles, candles]);

  const klineData = useMemo(
    () => mergedCandles.map((c) => ({
      timestamp: c.time * 1000,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      time: c.time,
    })),
    [mergedCandles]
  );
  klineDataRef.current = klineData;
  if (klineData.length > 0) hasLoadedOnceRef.current = true;
  const priceDigits = useMemo(() => detectPriceDigits(mergedCandles), [mergedCandles]);

  // Flux temps réel broker sur le bord droit (100% en vue complète avant coupe/replay)
  // pour que la barre des prix horizontale oscille en direct comme chez les brokers
  const isLiveEdge = mode === 'full' && cutIndex === null && !playing && klineData.length > 0 && index >= klineData.length - 1;
  const cleanLiveSymbol = useMemo(
    () => String(symbol || '').trim().replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase(),
    [symbol]
  );
  const liveSubList = useMemo(
    () => (isLiveEdge && cleanLiveSymbol ? [cleanLiveSymbol] : []),
    [isLiveEdge, cleanLiveSymbol]
  );
  const { quotes: liveEdgeQuotes } = useMarketSocket(liveSubList);
  const [liveEdgeCandle, setLiveEdgeCandle] = useState(null);
  const liveEdgeCandleRef = useRef(null);

  useEffect(() => {
    if (!isLiveEdge) {
      liveEdgeCandleRef.current = null;
      setLiveEdgeCandle(null);
    }
  }, [isLiveEdge, symbol, timeframe]);

  useEffect(() => {
    if (!isLiveEdge || !cleanLiveSymbol || !chartRef.current || !klineData.length) return;
    const q = liveEdgeQuotes?.[cleanLiveSymbol] || liveEdgeQuotes?.[symbol];
    if (!q || !(Number(q.mid) > 0)) return;
    const mid = Number(q.mid);
    const baseLast = liveEdgeCandleRef.current || klineData[klineData.length - 1];
    if (!baseLast || !(baseLast.close > 0)) return;
    // Protection anti-saut anormal entre données historiques et tick live
    const isCrypto = /^(BTC|ETH|SOL|BNB|XRP|LTC)/.test(cleanLiveSymbol);
    const maxDiff = isCrypto ? 0.025 : 0.006;
    if (Math.abs(mid - baseLast.close) / baseLast.close > maxDiff) return;

    const updated = {
      ...baseLast,
      close: mid,
      high: Math.max(baseLast.high, mid),
      low: Math.min(baseLast.low, mid),
    };
    liveEdgeCandleRef.current = updated;
    setLiveEdgeCandle(updated);
    try {
      chartRef.current.updateData(updated);
    } catch (_) {}
    setChartLatestPrice(symbolName || 'REPLAY', mid);
  }, [isLiveEdge, cleanLiveSymbol, symbol, symbolName, liveEdgeQuotes, klineData]);

  // Synchronisation du dernier prix et des bougies visibles pour les tracés et positions Long/Short
  useEffect(() => {
    if (klineData && klineData.length > 0) {
      const visibleSlice = klineData.slice(0, Math.min(index + 1, klineData.length));
      setChartCandlesData(symbolName || 'REPLAY', visibleSlice);
      const last = visibleSlice[visibleSlice.length - 1] || klineData[klineData.length - 1];
      if (last?.close) {
        setChartLatestPrice(symbolName || 'REPLAY', last.close);
      }
    }
  }, [klineData, index, symbolName]);

  // Synchronisation lot initial prop
  useEffect(() => {
    if (lot && Number(lot) > 0) {
      setOrderLot(Number(lot));
    }
  }, [lot]);

  // Bornes de période (date de début choisie -> fin ouverte jusqu'à aujourd'hui)
  const { startIdx, endIdx } = useMemo(() => {
    let s = 0, e = (mergedCandles.length || 1) - 1;
    if (mergedCandles.length && periodBounds) {
      if (periodBounds.start != null) {
        s = mergedCandles.findIndex((c) => c.time >= periodBounds.start);
        if (s < 0) s = 0;
      }
      if (periodBounds.end != null) {
        for (let i = mergedCandles.length - 1; i >= 0; i--) {
          if (mergedCandles[i].time <= periodBounds.end) { e = i; break; }
        }
        if (e < s) e = mergedCandles.length - 1;
      }
    }
    return { startIdx: s, endIdx: e };
  }, [mergedCandles, periodBounds]);

  // Synchronisation des Overlays de Niveaux d'Ordre (Entrée Bleu, SL Rouge, TP Vert)
  const syncTradingOverlays = useCallback(() => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.removeOverlay({ groupId: 'order_levels' });

      // 1. Position active
      const pos = positionRef.current;
      if (pos) {
        chart.createOverlay({
          name: 'backtestEntryLine',
          groupId: 'order_levels',
          lock: true,
          points: [{ value: pos.entryPrice }],
          extendData: { digits: priceDigits },
        });
        if (pos.sl != null && !isNaN(pos.sl) && pos.sl > 0) {
          chart.createOverlay({
            name: 'backtestSlLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: pos.sl }],
            extendData: { digits: priceDigits },
          });
        }
        if (pos.tp != null && !isNaN(pos.tp) && pos.tp > 0) {
          chart.createOverlay({
            name: 'backtestTpLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: pos.tp }],
            extendData: { digits: priceDigits },
          });
        }
      }

      // 2. Ordres en attente
      const pOrders = pendingOrdersRef.current || [];
      for (const ord of pOrders) {
        chart.createOverlay({
          name: 'backtestEntryLine',
          groupId: 'order_levels',
          lock: true,
          points: [{ value: ord.price }],
          extendData: { digits: priceDigits },
        });
        if (ord.sl != null && !isNaN(ord.sl) && ord.sl > 0) {
          chart.createOverlay({
            name: 'backtestSlLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: ord.sl }],
            extendData: { digits: priceDigits },
          });
        }
        if (ord.tp != null && !isNaN(ord.tp) && ord.tp > 0) {
          chart.createOverlay({
            name: 'backtestTpLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: ord.tp }],
            extendData: { digits: priceDigits },
          });
        }
      }
    } catch (err) {
      console.warn('syncTradingOverlays error:', err);
    }
  }, [priceDigits]);

  // Calcul du profit flottant ou réalisé
  const profitOf = useCallback((pos, price) => {
    if (!pos || price == null) return 0;
    const diff = (price - pos.entryPrice) * (pos.side === 'buy' ? 1 : -1);
    return (diff / pip) * PIP_VALUE_PER_LOT * (pos.lot || 0.1);
  }, [pip]);

  const annotate = useCallback((text, time, price, color) => {
    chartRef.current?.createOverlay({
      name: 'simpleAnnotation', groupId: 'trades', lock: true,
      points: [{ timestamp: time * 1000, value: price }],
      extendData: text, styles: { text: { color } },
    });
  }, []);

  // Délimitation verticale de la date de début choisie
  const drawPeriodBounds = useCallback(() => {
    const chart = chartRef.current;
    if (!chart || !periodBounds || !mergedCandles.length) return;
    try {
      chart.removeOverlay({ groupId: 'bounds' });
      const first = mergedCandles[0].time, lastT = mergedCandles[mergedCandles.length - 1].time;
      if (periodBounds.start != null && periodBounds.start >= first && periodBounds.start <= lastT) {
        chart.createOverlay({
          name: 'verticalStraightLine', groupId: 'bounds', lock: true,
          points: [{ timestamp: periodBounds.start * 1000 }],
          styles: { line: { color: '#3b82f6', size: 1, style: 'dashed' } },
        });
      }
      if (periodBounds.end != null && periodBounds.end >= first && periodBounds.end <= lastT) {
        chart.createOverlay({
          name: 'verticalStraightLine', groupId: 'bounds', lock: true,
          points: [{ timestamp: periodBounds.end * 1000 }],
          styles: { line: { color: '#a855f7', size: 1, style: 'dashed' } },
        });
      }
    } catch (_) {}
  }, [periodBounds, mergedCandles]);

  // Traitement à chaque nouvelle bougie : exécution ordres limites + SL/TP
  const processCandleTick = useCallback((candle) => {
    if (!candle) return;
    const cLow = candle.low;
    const cHigh = candle.high;
    const cTime = candle.time || (candle.timestamp / 1000);

    // 1. Déclenchement des ordres en attente (Pending Orders)
    const currentOrders = [...pendingOrdersRef.current];
    let triggeredAny = false;

    for (let i = currentOrders.length - 1; i >= 0; i--) {
      const ord = currentOrders[i];
      let triggered = false;

      if (ord.type === 'buy_limit' && cLow <= ord.price) triggered = true;
      else if (ord.type === 'sell_limit' && cHigh >= ord.price) triggered = true;
      else if (ord.type === 'buy_stop' && cHigh >= ord.price) triggered = true;
      else if (ord.type === 'sell_stop' && cLow <= ord.price) triggered = true;

      if (triggered) {
        if (!positionRef.current) {
          const side = ord.type.includes('buy') ? 'buy' : 'sell';
          const newPos = {
            id: Date.now(),
            side,
            entryPrice: ord.price,
            entryTime: cTime,
            lot: ord.lot,
            sl: ord.sl,
            tp: ord.tp,
          };
          positionRef.current = newPos;
          setPosition(newPos);
          annotate(
            `⚡ ${ord.type.replace('_', ' ').toUpperCase()} @ ${ord.price.toFixed(priceDigits)}`,
            cTime,
            ord.price,
            side === 'buy' ? '#22c55e' : '#ef4444'
          );
          toast.success(`⚡ Ordre ${ord.type.replace('_', ' ').toUpperCase()} exécuté à ${ord.price.toFixed(priceDigits)}`);
          currentOrders.splice(i, 1);
          triggeredAny = true;
        }
      }
    }

    if (triggeredAny) {
      pendingOrdersRef.current = currentOrders;
      setPendingOrders(currentOrders);
    }

    // 2. Détection du Stop Loss et Take Profit sur la position active
    const pos = positionRef.current;
    if (pos) {
      let closed = false;
      let exitPrice = 0;
      let isSl = false;
      let isTp = false;

      if (pos.side === 'buy') {
        if (pos.sl != null && !isNaN(pos.sl) && pos.sl > 0 && cLow <= pos.sl) {
          closed = true;
          exitPrice = pos.sl;
          isSl = true;
        } else if (pos.tp != null && !isNaN(pos.tp) && pos.tp > 0 && cHigh >= pos.tp) {
          closed = true;
          exitPrice = pos.tp;
          isTp = true;
        }
      } else {
        // sell
        if (pos.sl != null && !isNaN(pos.sl) && pos.sl > 0 && cHigh >= pos.sl) {
          closed = true;
          exitPrice = pos.sl;
          isSl = true;
        } else if (pos.tp != null && !isNaN(pos.tp) && pos.tp > 0 && cLow <= pos.tp) {
          closed = true;
          exitPrice = pos.tp;
          isTp = true;
        }
      }

      if (closed) {
        const profit = profitOf(pos, exitPrice);
        balanceRef.current += profit;
        setBalance(balanceRef.current);
        positionRef.current = null;
        setPosition(null);
        setClosedTrades((n) => n + 1);

        annotate(
          isTp ? `🎯 TP ${fmt$(profit)}` : `🛑 SL ${fmt$(profit)}`,
          cTime,
          exitPrice,
          profit >= 0 ? '#22c55e' : '#ef4444'
        );

        if (isTp) {
          toast.success(`🎯 Take Profit touché à ${exitPrice.toFixed(priceDigits)} : ${fmt$(profit)}`);
        } else {
          toast.error(`🛑 Stop Loss touché à ${exitPrice.toFixed(priceDigits)} : ${fmt$(profit)}`);
        }
      }
    }

    // 3. Détection des alertes de prix (TradingView / MT5 Replay)
    const triggeredAlerts = alertsManager.checkCandle(candle);
    if (triggeredAlerts && triggeredAlerts.length > 0) {
      setPlaying(false);
      triggeredAlerts.forEach((al) => {
        toast.warning(
          formatAlertNotificationMessage(
            al,
            symbolName || (isEnglish ? 'Price' : 'Prix'),
            isEnglish,
            isEnglish ? ' Replay paused.' : ' Replay mis en pause.'
          ),
          { duration: 8000 }
        );
      });
    }

    // Mise à jour de l'évolution du prix sur les positions Long / Short (TradingView style)
    try {
      const chart = chartRef.current;
      if (chart && candle.close > 0) {
        const visibleSlice = klineData.slice(0, Math.min(indexRef.current + 1, klineData.length));
        setChartCandlesData(symbolName || 'REPLAY', visibleSlice);
        setChartLatestPrice(symbolName || 'REPLAY', candle.close);
        const longOverlays = chart.getOverlayList?.({ name: 'positionLong' }) || [];
        const shortOverlays = chart.getOverlayList?.({ name: 'positionShort' }) || [];
        const allPos = [...longOverlays, ...shortOverlays];
        if (allPos.length > 0) {
          allPos.forEach((ov) => {
            chart.overrideOverlay?.({
              id: ov.id,
              extendData: { ...(ov.extendData || {}), currentPrice: candle.close },
            });
          });
        }
      }
    } catch (_) {}

    syncTradingOverlays();
  }, [annotate, priceDigits, profitOf, syncTradingOverlays, alertsManager, isEnglish, symbolName]);

  // Clic droit sur le graphique Replay : menu contextuel TradingView
  const getPriceFromY = useCallback((clientY) => {
    const el = containerRef.current;
    const chart = chartRef.current;
    if (!el || !chart) return null;

    const rect = el.getBoundingClientRect();
    const relY = clientY - rect.top;
    if (relY < 0 || relY > rect.height) return null;

    let price = null;
    try {
      const res = chart.convertFromPixel?.([{ x: 0, y: relY }], { paneId: 'candle_pane', absolute: true });
      if (res && typeof res.value === 'number' && Number.isFinite(res.value)) {
        price = res.value;
      }
    } catch (_) {}

    if (price == null || !Number.isFinite(price)) {
      try {
        const pane = chart.getDrawPaneById?.('candle_pane');
        const yAxis = pane?.getAxisComponent?.();
        const bounding = pane?.getBounding?.();
        const py = bounding && bounding.top != null ? relY - bounding.top : relY;
        const val = yAxis?.convertFromPixel?.(py);
        if (typeof val === 'number' && Number.isFinite(val)) {
          price = val;
        }
      } catch (_) {}
    }

    const currCandle = klineData[indexRef.current] || klineData[klineData.length - 1];
    if (price == null && currCandle?.close) {
      price = currCandle.close;
    }

    return price;
  }, [klineData]);

  const handleContextMenu = useCallback((e) => {
    e.preventDefault();
    const chart = chartRef.current;
    const el = containerRef.current;
    const clickedPrice = getPriceFromY(e.clientY);
    let point = null;
    if (chart && el) {
      try {
        const rect = el.getBoundingClientRect();
        const res = chart.convertFromPixel?.([{ x: e.clientX - rect.left, y: e.clientY - rect.top }], { paneId: 'candle_pane' });
        const pt = Array.isArray(res) ? res[0] : res;
        if (pt) point = pt;
      } catch (_) {}
    }
    if (clickedPrice != null) {
      const formatted = clickedPrice.toFixed(priceDigits);
      setContextMenu({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        price: clickedPrice,
        formattedPrice: formatted,
        symbol: symbolName || symbol || 'Chart',
        point: point ? { ...point, value: point.value ?? clickedPrice } : { value: clickedPrice },
      });
    }
  }, [getPriceFromY, priceDigits, symbol, symbolName]);

  const handleToggleLockCursorTime = useCallback((menuCtx) => {
    const chart = chartRef.current;
    if (!chart) return;
    if (lockCursorTime) {
      try { chart.removeOverlay?.({ groupId: 'locked_cursor' }); } catch (_) {}
      setLockCursorTime(null);
      toast.info(isEnglish ? 'Vertical cursor time unlocked' : 'Curseur vertical temporel déverrouillé');
      return;
    }
    const curr = klineData[indexRef.current] || klineData[klineData.length - 1];
    const ts = menuCtx?.point?.timestamp || (curr?.timestamp || (curr?.time ? curr.time * 1000 : Date.now()));
    try {
      chart.removeOverlay?.({ groupId: 'locked_cursor' });
      chart.createOverlay({
        name: 'verticalStraightLine',
        groupId: 'locked_cursor',
        lock: true,
        points: [{ timestamp: ts }],
        styles: { line: { color: '#2962ff', size: 1, style: 'dashed', dashedValue: [4, 4] } },
      });
      setLockCursorTime(ts);
      toast.success(isEnglish ? 'Vertical cursor line locked by time' : 'Ligne verticale du curseur verrouillée par temps');
    } catch (_) {}
  }, [isEnglish, klineData, lockCursorTime]);

  const handlePlaceQuickOrder = useCallback(({ pendingType, volume = 1, price, sl = null, tp = null }) => {
    const targetPrice = Number(price);
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) return;
    const curr = klineData[indexRef.current] || klineData[klineData.length - 1];
    const normType = String(pendingType || 'BUY_LIMIT').toLowerCase();
    const newOrder = {
      id: Date.now(),
      type: normType,
      price: targetPrice,
      lot: Number(volume) || 1,
      sl: sl != null && Number.isFinite(Number(sl)) ? Number(sl) : null,
      tp: tp != null && Number.isFinite(Number(tp)) ? Number(tp) : null,
      createdAtTime: curr?.time || Date.now() / 1000,
    };
    const nextPending = [...pendingOrdersRef.current, newOrder];
    pendingOrdersRef.current = nextPending;
    setPendingOrders(nextPending);
    syncTradingOverlays();
    toast.success(`${normType.replace('_', ' ').toUpperCase()} ${newOrder.lot} @ ${targetPrice.toFixed(priceDigits)}`);
  }, [klineData, priceDigits, syncTradingOverlays]);

  const handleSubmitQuickOrderModal = useCallback(({ mode, side, pendingType, volume, price, sl, tp }) => {
    if (mode === 'market') {
      if (positionRef.current) {
        toast.error(isEnglish ? 'Close open position first' : 'Une position est déjà ouverte.');
        return;
      }
      const curr = klineData[indexRef.current] || klineData[klineData.length - 1];
      if (!curr) return;
      const newPos = {
        id: Date.now(),
        side,
        entryPrice: curr.close,
        entryTime: curr.time || (curr.timestamp / 1000),
        lot: Number(volume) || 1,
        sl: sl != null && Number.isFinite(Number(sl)) ? Number(sl) : null,
        tp: tp != null && Number.isFinite(Number(tp)) ? Number(tp) : null,
      };
      positionRef.current = newPos;
      setPosition(newPos);
      syncTradingOverlays();
      toast.success(`Position ${side.toUpperCase()} @ ${curr.close.toFixed(priceDigits)}`);
      return;
    }
    handlePlaceQuickOrder({ pendingType, volume, price, sl, tp });
  }, [handlePlaceQuickOrder, isEnglish, klineData, priceDigits, syncTradingOverlays]);

  // Raccourcis clavier TradingView (Alt+R, Alt+A, Shift+T, Alt+Shift+B)
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      const curr = klineData[indexRef.current] || klineData[klineData.length - 1];
      if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        const chart = chartRef.current;
        if (chart) {
          chart.setBarSpace?.(6);
          chart.scrollToRealTime?.(150);
          resetPriceY(chart);
        }
      } else if (e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAlertTargetPrice(curr?.close ? String(curr.close) : '');
        setAlertModalOpen(true);
      } else if (e.shiftKey && !e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setQuickOrderModal({ open: true, price: curr?.close ?? null });
      } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (curr?.close) handlePlaceQuickOrder({ pendingType: 'BUY_LIMIT', volume: 1, price: curr.close });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handlePlaceQuickOrder, klineData]);

  // Fermer le menu contextuel lors d'un clic ailleurs
  useEffect(() => {
    const handleDocClick = () => {
      setContextMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };
    window.addEventListener('click', handleDocClick);
    return () => window.removeEventListener('click', handleDocClick);
  }, []);

  // Exécution de la coupe à une bougie donnée
  const executeCutAtCandle = useCallback((targetCandle) => {
    const chart = chartRef.current;
    if (!chart || !targetCandle || !klineData.length) return;

    const targetTimestamp = targetCandle.timestamp || (targetCandle.time * 1000);
    const targetIdx = klineData.findIndex((c) => c.timestamp === targetTimestamp);
    if (targetIdx < 0) return;

    // Troncature du graphique
    chart.applyNewData(klineData.slice(0, targetIdx + 1), true);
    cutIndexRef.current = targetIdx;
    setCutIndex(targetIdx);
    indexRef.current = targetIdx;
    setIndex(targetIdx);
    activeReplayTimeRef.current = klineData[targetIdx]?.time ?? Math.floor(targetTimestamp / 1000);

    // Suppression de la ligne de prévisualisation : aucune ligne de coupe ne reste sur le graphique
    chart.removeOverlay({ groupId: 'cut_preview' });
    chart.removeOverlay({ groupId: 'cut_marker' });
    hoveredCandleRef.current = null;

    isCuttingRef.current = false;
    setIsCutting(false);
    setMode('replay');
    setPlaying(false);

    drawPeriodBounds();
    syncTradingOverlays();
    setTimeout(() => restoreDrawingsRef.current?.({ forceRebuild: true }), 30);

    toast.success(
      `✂️ Graphique coupé au ${fmtDateLong(targetTimestamp / 1000)}. Vous pouvez faire votre analyse, puis lancer le Replay.`
    );
  }, [drawPeriodBounds, klineData, syncTradingOverlays]);

  const drawPeriodBoundsRef = useRef(drawPeriodBounds);
  drawPeriodBoundsRef.current = drawPeriodBounds;
  const syncTradingOverlaysRef = useRef(syncTradingOverlays);
  syncTradingOverlaysRef.current = syncTradingOverlays;
  const executeCutAtCandleRef = useRef(executeCutAtCandle);
  executeCutAtCandleRef.current = executeCutAtCandle;

  const initChartInstance = useCallback(() => {
    const el = containerRef.current;
    if (!el || chartRef.current) return chartRef.current;
    ensureCustomOverlaysAndIndicators();
    const chart = init(el);
    chartRef.current = chart;
    chart.setStyles(buildKLineStyles(chartColors));
    const unbindMT4 = configureMT4Chart(chart);

    // Chargement rétroactif infini de tout l'historique antérieur lorsqu'on fait défiler le graphique vers la gauche
    chart.loadMore?.(async (earliestTimestamp) => {
      if (!earliestTimestamp || loadingMoreRef.current || !hasMoreHistoryRef.current) return;
      const currentSym = symbolRef.current;
      const currentTf = timeframeRef.current;
      if (!currentSym || !currentTf) return;

      loadingMoreRef.current = true;
      try {
        const endEpoch = Math.floor(earliestTimestamp / 1000) - 1;
        const firstBar = klineDataRef.current?.[0];
        const anchorPrice = firstBar?.open > 0 ? firstBar.open : undefined;
        const res = await api.get('/backtests/candles', {
          params: {
            provider: 'deriv',
            symbol: currentSym,
            timeframe: currentTf,
            end: endEpoch,
            count: 1000,
            ...(anchorPrice ? { anchorPrice } : {}),
          },
        });
        const rawOlder = Array.isArray(res.data?.candles) ? res.data.candles : [];
        const olderCandles = rawOlder
          .filter((c) => c && c.time != null && c.time * 1000 < earliestTimestamp && c.open > 0 && c.close > 0)
          .sort((a, b) => a.time - b.time);

        if (!olderCandles.length) {
          hasMoreHistoryRef.current = false;
          chart.applyMoreData([], false);
          return;
        }

        const olderKline = olderCandles.map((c) => ({
          timestamp: c.time * 1000,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          time: c.time,
        }));

        skipNextApplyRef.current = true;
        chart.applyMoreData(olderKline, true);
        indexRef.current += olderCandles.length;
        setIndex((i) => i + olderCandles.length);
        if (cutIndexRef.current != null) {
          cutIndexRef.current += olderCandles.length;
          setCutIndex((c) => (c != null ? c + olderCandles.length : null));
        }
        setPrependedCandles((prev) => [...olderCandles, ...prev]);
        restoreDrawingsRef.current?.({ forceRebuild: true });
      } catch (err) {
        console.warn('[ReplayChart] Erreur chargement historique antérieur:', err?.message);
        chart.applyMoreData([], false);
      } finally {
        loadingMoreRef.current = false;
      }
    });

    const crosshairUnsub = chart.subscribeAction('onCrosshairChange', (data) => {
      if (!isCuttingRef.current) return;
      if (data?.kLineData?.timestamp) {
        hoveredCandleRef.current = data.kLineData;
        chart.removeOverlay({ groupId: 'cut_preview' });
        chart.createOverlay({
          name: 'verticalStraightLine',
          groupId: 'cut_preview',
          lock: true,
          points: [{ timestamp: data.kLineData.timestamp }],
          styles: { line: { color: '#f59e0b', size: 1.5, style: 'dashed', dashedValue: [5, 4] } },
        });
      }
    });

    const candleClickUnsub = chart.subscribeAction('onCandleBarClick', (data) => {
      if (isCuttingRef.current) {
        const list = klineDataRef.current || [];
        const clicked = data?.data || (data?.dataIndex != null ? list[data.dataIndex] : hoveredCandleRef.current);
        if (clicked) {
          executeCutAtCandleRef.current?.(clicked);
        }
      }
    });

    chartUnbindRef.current = () => {
      try { saveDrawingsRef.current?.(); } catch (_) {}
      unbindMT4?.();
      try {
        crosshairUnsub?.();
        candleClickUnsub?.();
      } catch (_) {}
      clearInterval(timerRef.current);
      dispose(el);
      chartRef.current = null;
    };
    return chart;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Nettoyage UNIQUE au démontage réel du composant
  useEffect(() => {
    initChartInstance();
    return () => {
      chartUnbindRef.current?.();
      chartUnbindRef.current = null;
    };
  }, [initChartInstance]);

  // Mise à jour fluide en place des bougies (changement de timeframe ou de symbole sans recharger le graphique)
  useEffect(() => {
    if (!klineData.length) return;
    // Ne jamais appliquer d'anciennes bougies (ex. EURUSD) sous un nouveau symbole en cours de chargement
    if (candlesSymbol && symbol && candlesSymbol !== symbol) return;
    if (skipNextApplyRef.current) {
      skipNextApplyRef.current = false;
      drawPeriodBoundsRef.current?.();
      return;
    }
    const chart = chartRef.current || initChartInstance();
    if (!chart) return;
    chart.setPriceVolumePrecision?.(priceDigits, 0);

    const sameSymbol = lastSymbolRef.current === symbol;
    if (!sameSymbol) {
      activeReplayTimeRef.current = null;
      lastSymbolRef.current = symbol;
      try { chart.removeOverlay({ groupId: 'draw' }); } catch (_) {}
      resetPriceY(chart);
    }
    chart._lfxDataSymbol = symbol || symbolName || 'REPLAY';

    const resumeTs = (sameSymbol && !pendingCutToStartRef.current) ? activeReplayTimeRef.current : null;

    if (resumeTs != null) {
      // Conserver exactement la position du backtesting lors d'un changement de timeframe
      let resumeIdx = -1;
      for (let i = klineData.length - 1; i >= 0; i--) {
        if (klineData[i].time <= resumeTs) {
          resumeIdx = i;
          break;
        }
      }
      if (resumeIdx < 0) resumeIdx = 0;

      chart.applyNewData(klineData.slice(0, resumeIdx + 1), true);
      if (!sameSymbol) {
        resetPriceY(chart);
        chart.setBarSpace?.(9);
      }
      chart.scrollToRealTime?.();
      drawPeriodBoundsRef.current?.();
      requestAnimationFrame(() => chart.resize?.());
      restoreDrawingsRef.current?.({ forceRebuild: true });

      indexRef.current = resumeIdx;
      setIndex(resumeIdx);
      setMode('replay');
      setPlaying(false);
      setCutIndex(resumeIdx);
      cutIndexRef.current = resumeIdx;
      setIsCutting(false);
      isCuttingRef.current = false;
      syncTradingOverlaysRef.current?.();
    } else {
      chart.applyNewData(klineData, true);
      if (!sameSymbol) {
        resetPriceY(chart);
        chart.setBarSpace?.(9);
        chart.scrollToRealTime?.();
        chart.adjustPaneViewport?.(false, true, true, true, true);
      }
      drawPeriodBoundsRef.current?.();
      requestAnimationFrame(() => chart.resize?.());
      restoreDrawingsRef.current?.({ forceRebuild: true });

      indexRef.current = klineData.length - 1;
      setIndex(klineData.length - 1);
      setMode('full');
      setPlaying(false);
      setCutIndex(null);
      cutIndexRef.current = null;
      setIsCutting(false);
      isCuttingRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [klineData, priceDigits, symbol, candlesSymbol, initChartInstance]);

  // Clic direct sur le conteneur pour assurer la coupe même si le clic n'atteint pas le corps de la bougie (tactile & souris)
  const handleContainerClick = (e) => {
    if (!isCuttingRef.current) return;
    if (hoveredCandleRef.current) {
      executeCutAtCandle(hoveredCandleRef.current);
      return;
    }
    // Fallback tactile / mobile : calculer la bougie la plus proche du point cliqué
    const el = containerRef.current;
    if (el && klineData.length && e) {
      const rect = el.getBoundingClientRect();
      const clientX = e.clientX ?? (e.touches && e.touches[0]?.clientX);
      if (clientX != null && rect.width > 0) {
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const idx = Math.min(Math.floor(ratio * klineData.length), klineData.length - 1);
        if (klineData[idx]) {
          executeCutAtCandle(klineData[idx]);
        }
      }
    }
  };

  // Redimensionnement réactif (ResizeObserver & window resize pour mobile et desktop)
  useEffect(() => {
    const resize = () => chartRef.current?.resize();
    const timer = setTimeout(resize, 60);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
    };
  }, [fullscreen, activeIndicators]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      chartRef.current?.resize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Basculer l'outil Coupe
  const toggleCut = () => {
    if (isCutting) {
      setIsCutting(false);
      isCuttingRef.current = false;
      chartRef.current?.removeOverlay({ groupId: 'cut_preview' });
      toast.info('Mode Coupe désactivé');
    } else {
      setIsCutting(true);
      isCuttingRef.current = true;
      setPlaying(false);
      toast.info('✂️ Mode Coupe activé : survolez ou touchez la bougie souhaitée pour couper le graphique.');
    }
  };

  // Revenir au graphique complet
  const resetToFull = () => {
    const chart = chartRef.current;
    if (!chart) return;
    setPlaying(false);
    clearInterval(timerRef.current);
    setIsCutting(false);
    isCuttingRef.current = false;
    setCutIndex(null);
    cutIndexRef.current = null;
    activeReplayTimeRef.current = null;

    chart.removeOverlay({ groupId: 'cut_preview' });
    chart.removeOverlay({ groupId: 'cut_marker' });

    chart.applyNewData(klineData, true);
    chart.setBarSpace?.(9);
    chart.scrollToRealTime?.();
    drawPeriodBounds();
    indexRef.current = klineData.length - 1;
    setIndex(klineData.length - 1);
    setMode('full');
    syncTradingOverlays();
    setTimeout(() => restoreDrawingsRef.current?.(), 30);
    toast.info('Affichage complet restauré');
  };

  // Pointer et couper le graphique EXACTEMENT à la date de début choisie tout en conservant tout l'historique antérieur
  const jumpToStartDate = useCallback((autoPlay = false) => {
    const chart = chartRef.current;
    if (!chart || !klineData.length) return;
    const from = startIdx > 0 ? startIdx : Math.min(20, klineData.length - 1);
    chart.applyNewData(klineData.slice(0, from + 1), true);
    chart.setBarSpace?.(9);
    chart.scrollToRealTime?.();
    drawPeriodBounds();
    indexRef.current = from;
    setIndex(from);
    setCutIndex(from);
    cutIndexRef.current = from;
    activeReplayTimeRef.current = klineData[from]?.time ?? null;
    setIsCutting(false);
    isCuttingRef.current = false;
    setMode('replay');
    setPlaying(autoPlay);
    syncTradingOverlays();
    setTimeout(() => restoreDrawingsRef.current?.(), 30);
    if (!autoPlay) {
      const targetTs = klineData[from]?.timestamp || (klineData[from]?.time * 1000);
      if (targetTs) {
        toast.success(
          isEnglish
            ? `✂️ Chart cut exactly at ${fmtDateLong(targetTs / 1000)}. Analyze the chart, then press Play to start Replay.`
            : `✂️ Graphique coupé exactement au ${fmtDateLong(targetTs / 1000)}. Faites votre analyse puis appuyez sur Play pour lancer le Replay.`
        );
      }
    }
  }, [drawPeriodBounds, isEnglish, klineData, startIdx, syncTradingOverlays]);

  // Entrer en replay classique depuis la date de début
  const enterReplay = () => {
    jumpToStartDate(true);
  };

  // Déclencheur Replay externe
  useEffect(() => {
    if (replaySignal > 0 && klineData.length) enterReplay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replaySignal]);

  // Dès que l'utilisateur choisit une date de début, mémoriser la coupe et l'appliquer dès que les bougies correspondantes sont chargées
  useEffect(() => {
    if (jumpToStartSignal > 0 && jumpToStartSignal !== lastJumpSignalRef.current) {
      lastJumpSignalRef.current = jumpToStartSignal;
      pendingCutToStartRef.current = true;
    }
  }, [jumpToStartSignal]);

  useEffect(() => {
    if (!loading && pendingCutToStartRef.current && klineData.length && chartRef.current) {
      pendingCutToStartRef.current = false;
      jumpToStartDate(false);
    }
  }, [jumpToStartSignal, loading, klineData, jumpToStartDate]);

  // Boucle de lecture Replay (avancer / reculer selon vitesse choisie, jusqu'à 8x plus rapide)
  useEffect(() => {
    if (!playing) return;
    const currentSpeedObj = REPLAY_SPEEDS.find((s) => s.key === speed) || REPLAY_SPEEDS.find((s) => s.key === 1) || REPLAY_SPEEDS[5];
    const delay = currentSpeedObj.delay;
    const dir = currentSpeedObj.dir;
    const step = currentSpeedObj.step || 1;

    timerRef.current = setInterval(() => {
      if (dir > 0) {
        // Avance dans le futur : traite chaque bougie pour ne jamais manquer un SL/TP ou ordre en attente
        let lastProcessed = null;
        for (let s = 0; s < step; s++) {
          const next = indexRef.current + 1;
          if (next > endIdx) {
            setPlaying(false);
            toast.info('Fin de la période de replay atteinte');
            break;
          }
          indexRef.current = next;
          const bar = klineData[next];
          if (bar) {
            activeReplayTimeRef.current = bar.time ?? activeReplayTimeRef.current;
            chartRef.current?.updateData(bar);
            processCandleTick(bar);
            lastProcessed = next;
          }
        }
        if (lastProcessed !== null) {
          setIndex(lastProcessed);
        }
      } else {
        // Rembobinage dans le passé
        const minLimit = Math.min(5, klineData.length - 1);
        if (indexRef.current <= minLimit) {
          setPlaying(false);
          toast.info("Début de l'historique atteint");
          return;
        }
        const next = Math.max(minLimit, indexRef.current - step);
        indexRef.current = next;
        activeReplayTimeRef.current = klineData[next]?.time ?? activeReplayTimeRef.current;
        chartRef.current?.applyNewData(klineData.slice(0, next + 1), true);
        setIndex(next);
        drawPeriodBounds();
        syncTradingOverlays();
        if (next <= minLimit) {
          setPlaying(false);
          toast.info("Début de l'historique atteint");
        }
      }
    }, delay);

    return () => clearInterval(timerRef.current);
  }, [playing, speed, klineData, endIdx, drawPeriodBounds, processCandleTick, syncTradingOverlays]);

  // Avance pas à pas (1 bougie)
  const stepForward = () => {
    const next = indexRef.current + 1;
    if (next > endIdx) {
      toast.info('Fin de période atteinte');
      return;
    }
    indexRef.current = next;
    activeReplayTimeRef.current = klineData[next]?.time ?? activeReplayTimeRef.current;
    chartRef.current?.updateData(klineData[next]);
    setIndex(next);
    processCandleTick(klineData[next]);
  };

  // Recul pas à pas (1 bougie)
  const stepBackward = () => {
    const minSafeBars = Math.min(5, klineData.length - 1);
    const next = indexRef.current - 1;
    if (next < minSafeBars) {
      toast.info('Début atteint');
      return;
    }
    indexRef.current = next;
    activeReplayTimeRef.current = klineData[next]?.time ?? activeReplayTimeRef.current;
    chartRef.current?.applyNewData(klineData.slice(0, next + 1), true);
    setIndex(next);
    drawPeriodBounds();
    syncTradingOverlays();
  };

  // Réinitialiser : remet le graphique dans son état initial (historique complet, sans coupe, sans replay)
  const resetReplay = () => {
    const chart = chartRef.current;
    if (!chart || !klineData.length) return;
    setPlaying(false);
    clearInterval(timerRef.current);
    setIsCutting(false);
    isCuttingRef.current = false;
    setCutIndex(null);
    cutIndexRef.current = null;
    activeReplayTimeRef.current = null;
    hoveredCandleRef.current = null;

    try {
      chart.removeOverlay({ groupId: 'cut_preview' });
      chart.removeOverlay({ groupId: 'cut_marker' });
    } catch (_) {}

    chart.applyNewData(klineData, true);
    chart.setBarSpace?.(9);
    chart.scrollToRealTime?.();
    try { chart.setScrollEnabled?.(true); chart.setZoomEnabled?.(true); } catch (_) {}
    drawPeriodBounds();
    indexRef.current = klineData.length - 1;
    setIndex(klineData.length - 1);
    setMode('full');
    syncTradingOverlays();
    setTimeout(() => restoreDrawingsRef.current?.(), 30);
    toast.info(isEnglish ? 'Chart restored to its initial state' : 'Graphique remis à son état initial');
  };

  // Ouvrir un trade au marché (Buy ou Sell avec SL & TP)
  const handleOpenMarket = (side) => {
    if (positionRef.current) {
      toast.error('Une position est déjà ouverte. Clôturez-la avant d\'en ouvrir une nouvelle.');
      return;
    }
    const cur = klineData[indexRef.current];
    if (!cur) return;

    const entryPrice = cur.close;
    const parsedLot = Number(orderLot) > 0 ? Number(orderLot) : (lot || 0.1);
    const parsedSl = orderSl !== '' ? parseFloat(orderSl) : null;
    const parsedTp = orderTp !== '' ? parseFloat(orderTp) : null;

    if (parsedSl != null && !isNaN(parsedSl)) {
      if (side === 'buy' && parsedSl >= entryPrice) {
        toast.error('Pour un Buy, le Stop Loss doit être inférieur au prix d\'entrée.');
        return;
      }
      if (side === 'sell' && parsedSl <= entryPrice) {
        toast.error('Pour un Sell, le Stop Loss doit être supérieur au prix d\'entrée.');
        return;
      }
    }
    if (parsedTp != null && !isNaN(parsedTp)) {
      if (side === 'buy' && parsedTp <= entryPrice) {
        toast.error('Pour un Buy, le Take Profit doit être supérieur au prix d\'entrée.');
        return;
      }
      if (side === 'sell' && parsedTp >= entryPrice) {
        toast.error('Pour un Sell, le Take Profit doit être inférieur au prix d\'entrée.');
        return;
      }
    }

    const newPos = {
      id: Date.now(),
      side,
      entryPrice,
      entryTime: cur.time || (cur.timestamp / 1000),
      lot: parsedLot,
      sl: parsedSl,
      tp: parsedTp,
    };

    positionRef.current = newPos;
    setPosition(newPos);
    annotate(
      side === 'buy' ? `▲ Buy ${parsedLot}` : `▼ Sell ${parsedLot}`,
      cur.time || (cur.timestamp / 1000),
      entryPrice,
      side === 'buy' ? '#22c55e' : '#ef4444'
    );
    syncTradingOverlays();
    toast.success(`Position ${side.toUpperCase()} ouverte à ${entryPrice.toFixed(priceDigits)}`);
  };

  // Placer un ordre en attente (Buy Limit, Sell Limit, Buy Stop, Sell Stop avec SL & TP)
  const handlePlacePendingOrder = () => {
    if (!orderPrice || isNaN(parseFloat(orderPrice))) {
      toast.error('Veuillez spécifier un prix valide pour l\'ordre en attente.');
      return;
    }
    const price = parseFloat(orderPrice);
    const parsedLot = Number(orderLot) > 0 ? Number(orderLot) : (lot || 0.1);
    const parsedSl = orderSl !== '' ? parseFloat(orderSl) : null;
    const parsedTp = orderTp !== '' ? parseFloat(orderTp) : null;

    const cur = klineData[indexRef.current];
    const newOrder = {
      id: Date.now(),
      type: orderType,
      price,
      lot: parsedLot,
      sl: parsedSl,
      tp: parsedTp,
      createdAtTime: cur?.time || Date.now() / 1000,
    };

    const nextPending = [...pendingOrdersRef.current, newOrder];
    pendingOrdersRef.current = nextPending;
    setPendingOrders(nextPending);
    syncTradingOverlays();
    toast.success(`Ordre ${orderType.replace('_', ' ').toUpperCase()} placé à ${price.toFixed(priceDigits)}`);
  };

  // Annuler un ordre en attente
  const handleCancelPendingOrder = (id) => {
    const nextPending = pendingOrdersRef.current.filter((o) => o.id !== id);
    pendingOrdersRef.current = nextPending;
    setPendingOrders(nextPending);
    syncTradingOverlays();
    toast.info('Ordre en attente annulé');
  };

  // Fermeture manuelle de position
  const handleClosePosition = () => {
    const pos = positionRef.current;
    if (!pos) return;
    const cur = klineData[indexRef.current];
    if (!cur) return;
    const profit = profitOf(pos, cur.close);
    balanceRef.current += profit;
    setBalance(balanceRef.current);
    positionRef.current = null;
    setPosition(null);
    setClosedTrades((n) => n + 1);

    const t = cur.time || (cur.timestamp / 1000);
    annotate(`✕ ${fmt$(profit)}`, t, cur.close, profit >= 0 ? '#22c55e' : '#ef4444');
    syncTradingOverlays();
    toast[profit >= 0 ? 'success' : 'error'](`Position fermée : ${fmt$(profit)}`);
  };

  // Réinitialiser la session de trading
  const resetSession = () => {
    positionRef.current = null;
    setPosition(null);
    pendingOrdersRef.current = [];
    setPendingOrders([]);
    balanceRef.current = initialBalance;
    setBalance(initialBalance);
    setClosedTrades(0);
    chartRef.current?.removeOverlay({ groupId: 'trades' });
    chartRef.current?.removeOverlay({ groupId: 'order_levels' });
    toast.info('Solde et trades réinitialisés');
  };

  if (error && !candles?.length && !loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border h-64 text-sm text-destructive gap-3 p-4 text-center">
        <p className="font-semibold">{error}</p>
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry}>
            Réessayer
          </Button>
        )}
      </div>
    );
  }
  if (!candles?.length && !loading) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border h-64 text-sm text-muted-foreground gap-2 p-4 text-center">
        <p className="font-medium">Aucune bougie disponible pour la période sélectionnée.</p>
        <p className="text-xs text-muted-foreground">Essayez d'élargir la période ou de changer d'unité de temps.</p>
        {onRetry && (
          <Button size="sm" variant="outline" className="mt-1" onClick={onRetry}>
            Actualiser
          </Button>
        )}
      </div>
    );
  }

  const baseCur = klineData[index] || klineData[klineData.length - 1];
  const cur = (isLiveEdge && liveEdgeCandle) ? liveEdgeCandle : baseCur;
  const floating = position && cur ? profitOf(position, cur.close) : 0;
  const equity = balance + floating;
  const spanTotal = Math.max(endIdx - startIdx, 1);
  const progressPct = Math.round(((Math.min(Math.max(index, startIdx), endIdx) - startIdx) / spanTotal) * 100);
  const digits = priceDigits;

  const wrapClass = fullscreen
    ? 'fixed inset-0 z-[60] flex flex-col gap-1 bg-background p-1 overflow-hidden overscroll-none'
    : 'flex-1 min-h-0 w-full flex flex-col gap-1 overflow-hidden overscroll-none';
  const chartHeight = fullscreen ? undefined : '100%';

  const renderOrderFormContent = (onAfterSubmit) => (
    <div className="space-y-3">
      <div className="flex items-center justify-between border-b pb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-foreground">
          {isEnglish ? 'New Trade' : 'Nouveau Trade'} ({symbolName || 'Position'})
        </span>
        <span className="text-xs font-mono font-bold text-primary">
          {cur?.close ? cur.close.toFixed(digits) : '—'}
        </span>
      </div>

      {/* Solde & Équité */}
      <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 px-2.5 py-2 text-xs font-mono">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{isEnglish ? 'Balance' : 'Solde'}</div>
          <div className="font-bold text-foreground">{balance.toFixed(2)} $</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{isEnglish ? 'Equity' : 'Équité'}</div>
          <div className={`font-bold ${equity >= initialBalance ? 'text-green-500' : 'text-red-500'}`}>{equity.toFixed(2)} $</div>
        </div>
      </div>

      {/* Choix du type d'ordre */}
      <div>
        <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
          {isEnglish ? 'Order Type' : "Type d'ordre"}
        </label>
        <div className="flex flex-wrap gap-1">
          {ORDER_TYPES.map((t) => (
            <Button
              key={t.key}
              size="sm"
              variant={orderType === t.key ? 'default' : 'outline'}
              className={`h-7 px-2 text-xs font-medium ${orderType === t.key ? 'shadow-xs' : ''}`}
              onClick={() => {
                setOrderType(t.key);
                if (t.key !== 'market' && !orderPrice && cur) {
                  setOrderPrice(cur.close.toFixed(digits));
                }
              }}
            >
              {t.key === 'market' ? (isEnglish ? 'Market' : 'Au Marché') : t.label}
            </Button>
          ))}
        </div>
      </div>

      {orderType !== 'market' && (
        <div>
          <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
            {isEnglish ? 'Trigger Price' : 'Prix de déclenchement'}
          </label>
          <input
            type="number"
            step="any"
            value={orderPrice}
            onChange={(e) => setOrderPrice(e.target.value)}
            placeholder={cur ? cur.close.toFixed(digits) : (isEnglish ? 'Price' : 'Prix')}
            className="w-full h-8 rounded-md border bg-background px-2.5 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-[11px] font-semibold text-muted-foreground block mb-1">Volume (Lot)</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={orderLot}
            onChange={(e) => setOrderLot(e.target.value)}
            className="w-full h-8 rounded-md border bg-background px-2 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label className="text-[11px] font-bold text-red-500 block mb-1">Stop Loss (SL)</label>
          <div className="relative">
            <input
              type="number"
              step="any"
              value={orderSl}
              onChange={(e) => setOrderSl(e.target.value)}
              placeholder={isEnglish ? 'SL Price' : 'Prix SL'}
              className="w-full h-8 rounded-md border border-red-500/40 bg-background px-2 pr-5 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-red-500"
            />
            {orderSl && (
              <button
                onClick={() => setOrderSl('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[11px]"
                title={isEnglish ? 'Clear SL' : 'Effacer SL'}
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="text-[11px] font-bold text-green-500 block mb-1">Take Profit (TP)</label>
          <div className="relative">
            <input
              type="number"
              step="any"
              value={orderTp}
              onChange={(e) => setOrderTp(e.target.value)}
              placeholder={isEnglish ? 'TP Price' : 'Prix TP'}
              className="w-full h-8 rounded-md border border-green-500/40 bg-background px-2 pr-5 text-xs font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-green-500"
            />
            {orderTp && (
              <button
                onClick={() => setOrderTp('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground text-[11px]"
                title={isEnglish ? 'Clear TP' : 'Effacer TP'}
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="pt-1">
        {orderType === 'market' ? (
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              className="h-9 gap-1.5 bg-green-600 hover:bg-green-700 text-white font-bold"
              onClick={() => {
                handleOpenMarket('buy');
                onAfterSubmit?.();
              }}
              disabled={!!position}
            >
              <ArrowUpCircle className="h-4 w-4" /> Buy {cur ? cur.close.toFixed(digits) : ''}
            </Button>
            <Button
              size="sm"
              className="h-9 gap-1.5 bg-red-600 hover:bg-red-700 text-white font-bold"
              onClick={() => {
                handleOpenMarket('sell');
                onAfterSubmit?.();
              }}
              disabled={!!position}
            >
              <ArrowDownCircle className="h-4 w-4" /> Sell {cur ? cur.close.toFixed(digits) : ''}
            </Button>
          </div>
        ) : (
          <Button
            size="sm"
            className={`w-full h-9 font-bold ${
              orderType.includes('buy')
                ? 'bg-primary hover:bg-primary/90 text-primary-foreground'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
            onClick={() => {
              handlePlacePendingOrder();
              onAfterSubmit?.();
            }}
          >
            {isEnglish ? `Place ${orderType.replace('_', ' ').toUpperCase()}` : `Placer ${orderType.replace('_', ' ').toUpperCase()}`}
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <ChartErrorBoundary>
      <div className={wrapClass}>
        {/* ==================== BARRE TRADINGVIEW EXACTE (avec Replay et flèches Undo/Redo sur Backtesting) ==================== */}
        <TradingViewNavbar
          chartRef={activeChartRef}
          containerRef={activeContainerRef}
          symbol={activeNavbarSymbol}
          symbolName={activeNavbarSymbolName}
          symbols={symbols}
          onSelectSymbol={handleNavbarSelectSymbol}
          timeframe={activeNavbarTimeframe}
          timeframes={timeframes}
          onSelectTimeframe={handleNavbarSelectTimeframe}
          activeIndicators={activeIndicators}
          setActiveIndicators={setActiveIndicators}
          panesRef={indicatorPanesRef}
          alertsManager={alertsManager}
          onOpenAlertModal={() => {
            setAlertTargetPrice(cur?.close ? String(cur.close) : '');
            setAlertModalOpen(true);
          }}
          chartColors={chartColors}
          onApplyStyles={applyStyles}
          onApplyPreset={applyPreset}
          onResetStyles={resetDefault}
          fullscreen={fullscreen}
          onToggleFullscreen={() => setFullscreen((f) => !f)}
          isBacktest={true}
          onReplay={() => enterReplay()}
          onUndo={() => {
            if (!unifiedOverlayManager?.undoDrawing?.()) {
              stepBackward();
            }
          }}
          onRedo={() => {
            if (!unifiedOverlayManager?.redoDrawing?.()) {
              stepForward();
            }
          }}
          canUndo={Boolean(unifiedOverlayManager?.canUndo || index > Math.min(5, klineData.length - 1))}
          canRedo={Boolean(unifiedOverlayManager?.canRedo || index < endIdx)}
          onOpenTrade={() => setOrderDropdownOpen((o) => !o)}
          candles={klineData.slice(0, index + 1)}
          currentPrice={cur?.close}
          tvSettings={tvSettings}
          onUpdateTvSettings={setTvSettings}
          layoutManager={layoutManager}
          orderflowManager={orderflow}
          accountInfo={{
            balance,
            equity,
            initialBalance,
            dateText: cur?.time ? fmtDateLong(cur.time) : null,
          }}
          className="pl-28 sm:pl-32"
          replayControls={
            <>
              {/* ========== MOBILE & TABLETTE (< lg) : UN SEUL BOUTON DANS L'ENTÊTE POUR TOUT DÉROULER ========== */}
              <div ref={mobileBacktestRef} className="lg:hidden relative shrink-0">
                <Button
                  size="sm"
                  variant={mobileBacktestOpen || playing || isCutting ? 'default' : 'outline'}
                  onClick={(e) => {
                    e.stopPropagation();
                    setMobileBacktestOpen((v) => !v);
                  }}
                  className="h-7 px-2 gap-1 text-xs font-bold shadow-xs"
                  title={isEnglish ? 'Open Backtest & Dates controls' : 'Ouvrir tous les contrôles Backtest (Dates, Play, Couper, Vitesse, Replay...)'}
                >
                  {playing ? <Pause className="h-3.5 w-3.5 shrink-0" /> : <Play className="h-3.5 w-3.5 shrink-0" />}
                  <span>Backtest</span>
                  <ChevronDown className={`h-3 w-3 transition-transform ${mobileBacktestOpen ? 'rotate-180' : ''}`} />
                </Button>

                {mobileBacktestOpen && typeof document !== 'undefined' && createPortal(
                  <div
                    data-mobile-backtest-panel
                    data-chart-dropdown
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    className="fixed z-[135] top-[48px] left-2 right-2 max-w-md mx-auto max-h-[calc(100dvh-60px)] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-3 space-y-3 animate-in fade-in zoom-in-95 duration-100"
                  >
                    {/* En-tête Solde / Équité / Date */}
                    <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-2.5 py-2 text-xs font-mono">
                      <div>
                        <span className="text-muted-foreground">{isEnglish ? 'Balance:' : 'Solde :'} </span>
                        <b className="text-foreground">{balance.toFixed(2)} $</b>
                      </div>
                      <div>
                        <span className="text-muted-foreground">{isEnglish ? 'Equity:' : 'Équité :'} </span>
                        <b className={equity >= initialBalance ? 'text-green-500' : 'text-red-500'}>{equity.toFixed(2)} $</b>
                      </div>
                    </div>

                    {cur?.time && (
                      <div className="text-[11px] font-mono text-muted-foreground text-center">
                        📅 {fmtDateLong(cur.time)}
                      </div>
                    )}

                    {/* Date de début + Lot */}
                    {toolbarExtras && (
                      <div className="space-y-1.5 border-t border-border/60 pt-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                          {isEnglish ? 'Start Date (Cut) & Lot' : 'Date de début (Coupe) & Lot'}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {toolbarExtras}
                        </div>
                      </div>
                    )}

                    {/* Replay & Couper */}
                    <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => { enterReplay(); setMobileBacktestOpen(false); }}
                        className="h-8 gap-1.5 text-xs font-semibold text-primary border-primary/40"
                      >
                        <Film className="h-3.5 w-3.5" />
                        <span>Replay</span>
                      </Button>

                      <Button
                        size="sm"
                        variant={isCutting ? 'destructive' : 'default'}
                        onClick={() => {
                          const wasCutting = isCutting;
                          toggleCut();
                          if (!wasCutting) setMobileBacktestOpen(false);
                        }}
                        className="h-8 gap-1.5 text-xs font-semibold"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        <span>{isCutting ? (isEnglish ? 'Cancel Cut' : 'Annuler coupe') : (isEnglish ? 'Cut Chart' : 'Couper')}</span>
                      </Button>
                    </div>

                    {cutIndex !== null && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={resetToFull}
                        className="w-full h-8 gap-1.5 text-xs border border-border/50"
                      >
                        <Eye className="h-3.5 w-3.5" /> {isEnglish ? 'Full chart view' : 'Vue complète'}
                      </Button>
                    )}

                    {/* Play, Reculer, Avancer, Recommencer */}
                    <div className="space-y-1.5 border-t border-border/60 pt-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {isEnglish ? 'Playback Controls' : 'Contrôles de lecture'}
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        <Button
                          size="sm"
                          variant={playing ? 'secondary' : 'default'}
                          onClick={() => {
                            if (!playing && mode === 'full' && cutIndex === null) {
                              enterReplay();
                            } else {
                              setPlaying((p) => !p);
                            }
                          }}
                          className="h-9 gap-1 text-xs font-bold col-span-2"
                        >
                          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          <span>{playing ? 'Pause' : 'Play'}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={stepBackward}
                          title={isEnglish ? 'Step back one candle' : "Reculer d'une bougie"}
                          className="h-9 gap-1 text-xs"
                        >
                          <SkipBack className="h-3.5 w-3.5" />
                          <span>-1</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={stepForward}
                          title={isEnglish ? 'Step forward one candle' : "Avancer d'une bougie"}
                          className="h-9 gap-1 text-xs"
                        >
                          <span>+1</span>
                          <SkipForward className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={resetReplay}
                        className="w-full h-8 gap-1.5 text-xs font-medium"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{isEnglish ? 'Restart from start' : 'Recommencer'}</span>
                      </Button>
                    </div>

                    {/* Vitesse */}
                    <div className="space-y-1.5 border-t border-border/60 pt-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <Zap className="h-3 w-3 text-amber-500" />
                        <span>{isEnglish ? 'Speed' : 'Vitesse'}</span>
                      </div>
                      <div className="grid grid-cols-5 gap-1">
                        {REPLAY_SPEEDS.map((s) => {
                          const isSelected = speed === s.key;
                          const isNegative = s.dir < 0;
                          return (
                            <button
                              key={s.key}
                              type="button"
                              onClick={() => setSpeed(s.key)}
                              className={`h-7 rounded-md text-[11px] font-bold tabular-nums border transition-colors ${
                                isSelected
                                  ? isNegative
                                    ? 'bg-amber-600 text-white border-amber-600'
                                    : 'bg-primary text-primary-foreground border-primary'
                                  : 'bg-background hover:bg-muted text-foreground border-border'
                              }`}
                            >
                              {s.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Ordre / Trade mobile */}
                    <div className="border-t border-border/60 pt-2 space-y-2">
                      <Button
                        size="sm"
                        onClick={() => setMobileOrderOpen((v) => !v)}
                        className="w-full h-8 gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold text-xs justify-between"
                      >
                        <span className="flex items-center gap-1.5">
                          <PlusCircle className="h-3.5 w-3.5" />
                          {isEnglish ? 'Place Order (Buy / Sell / Limit)' : 'Prendre un ordre (Buy / Sell / Limit)'}
                        </span>
                        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${mobileOrderOpen ? 'rotate-180' : ''}`} />
                      </Button>
                      {mobileOrderOpen && (
                        <div className="rounded-lg border bg-card p-2.5">
                          {renderOrderFormContent(() => { setMobileOrderOpen(false); setMobileBacktestOpen(false); })}
                        </div>
                      )}
                      {pendingOrders.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-bold text-amber-500 uppercase">
                            {isEnglish ? `Pending (${pendingOrders.length})` : `Ordres en attente (${pendingOrders.length})`}
                          </div>
                          {pendingOrders.map((ord) => (
                            <div key={ord.id} className="flex items-center justify-between gap-2 rounded border bg-muted/40 p-1.5 text-xs font-mono">
                              <span><b className="text-primary">{ord.type.replace('_', ' ').toUpperCase()}</b> {ord.lot} @ {ord.price.toFixed(digits)}</span>
                              <button onClick={() => handleCancelPendingOrder(ord.id)} className="text-muted-foreground hover:text-destructive p-1">✕</button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>,
                  document.body
                )}
              </div>

              {/* ========== DESKTOP (lg+) : CONTRÔLES COMPACTS SUR LA MÊME NAVBAR ========== */}
              <div className="hidden lg:flex items-center gap-1 shrink-0">
                {/* 1. Bouton CUT (Couper) */}
                <Button
                  size="sm"
                  variant={isCutting ? 'destructive' : 'default'}
                  onClick={toggleCut}
                  className={`h-7 px-2 gap-1 font-semibold transition-all ${
                    isCutting ? 'animate-pulse ring-2 ring-destructive' : ''
                  }`}
                  title={isCutting ? (isEnglish ? 'Click on a candle to cut or click again to cancel' : 'Cliquez sur une bougie pour couper ou ré-appuyez pour annuler') : (isEnglish ? 'Activate chart cut replay' : 'Activer la coupe mobile du graphique')}
                >
                  <Scissors className="h-3.5 w-3.5 shrink-0" />
                  <span className="text-xs">{isCutting ? (isEnglish ? 'Cancel' : 'Annuler') : (isEnglish ? 'Cut' : 'Couper')}</span>
                </Button>

                {/* 2. Menu Déroulant VITESSE */}
                <Dropdown
                  open={speedDropdownOpen}
                  setOpen={setSpeedDropdownOpen}
                  width="w-48"
                  trigger={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSpeedDropdownOpen((o) => !o)}
                      className="h-7 px-1.5 text-xs font-bold gap-0.5 tabular-nums border-muted-foreground/30 hover:bg-muted"
                      title={isEnglish ? 'Replay speed and direction' : 'Vitesse et direction de rejeu'}
                    >
                      <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="hidden 2xl:inline">{isEnglish ? 'Speed:' : 'Vitesse :'}</span>
                      <span>{REPLAY_SPEEDS.find((s) => s.key === speed)?.label || '×+1'}</span>
                      <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                    </Button>
                  }
                >
                  <div className="p-1.5 space-y-1">
                    <div className="px-2 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      {isEnglish ? 'Replay Speed' : 'Vitesse de rejeu'}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {REPLAY_SPEEDS.map((s) => {
                        const isSelected = speed === s.key;
                        const isNegative = s.dir < 0;
                        return (
                          <button
                            key={s.key}
                            onClick={() => { setSpeed(s.key); setSpeedDropdownOpen(false); }}
                            className={`flex items-center justify-between rounded-md px-2 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                              isSelected
                                ? isNegative
                                  ? 'bg-amber-600 text-white font-bold'
                                  : 'bg-primary text-primary-foreground font-bold'
                                : 'hover:bg-muted text-foreground'
                            }`}
                          >
                            <span>{isNegative ? '⏪ ' : '⏩ '}{s.label}</span>
                            {isSelected && <Check className="h-3.5 w-3.5 ml-1" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Dropdown>

                {/* 3. Bouton PLAY / PAUSE */}
                <Button
                  size="sm"
                  variant={playing ? 'secondary' : 'default'}
                  onClick={() => {
                    if (!playing && mode === 'full' && cutIndex === null) {
                      enterReplay();
                    } else {
                      setPlaying((p) => !p);
                    }
                  }}
                  className="h-7 gap-1 font-bold px-2 shadow-xs"
                >
                  {playing ? <Pause className="h-3.5 w-3.5 shrink-0" /> : <Play className="h-3.5 w-3.5 shrink-0" />}
                  <span className="text-xs">{playing ? 'Pause' : 'Play'}</span>
                </Button>

                {/* Bougie précédente, suivante & Recommencer */}
                <Button size="sm" variant="outline" onClick={stepBackward} title={isEnglish ? 'Step back one candle' : "Reculer d'une bougie"} className="h-7 w-7 p-0">
                  <SkipBack className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" onClick={stepForward} title={isEnglish ? 'Step forward one candle' : "Avancer d'une bougie"} className="h-7 w-7 p-0">
                  <SkipForward className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="outline" onClick={resetReplay} title={isEnglish ? 'Restart from beginning' : 'Recommencer depuis le point de départ'} className="h-7 w-7 p-0">
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>

                {cutIndex !== null && (
                  <Button size="sm" variant="ghost" onClick={resetToFull} className="gap-1 text-xs h-7 px-1.5" title={isEnglish ? 'Full view' : 'Vue complète'}>
                    <Eye className="h-3.5 w-3.5" />
                    <span className="hidden 2xl:inline">{isEnglish ? 'Full view' : 'Vue complète'}</span>
                  </Button>
                )}

                {/* 4. Menu Déroulant ORDRE / TRADE */}
                <Dropdown
                  open={orderDropdownOpen}
                  setOpen={setOrderDropdownOpen}
                  width="w-80 sm:w-96"
                  trigger={
                    <Button
                      size="sm"
                      onClick={() => setOrderDropdownOpen((o) => !o)}
                      className="h-7 gap-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold px-2 shadow-xs"
                      title={isEnglish ? 'Place Buy / Sell / Limit or Stop order' : 'Placer un ordre Buy / Sell / Ordre Limite ou Stop'}
                    >
                      <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                      <span className="text-xs">{isEnglish ? 'Order' : 'Ordre'}</span>
                      <ChevronDown className="h-3 w-3 shrink-0" />
                    </Button>
                  }
                >
                  <div className="p-3">
                    {renderOrderFormContent(() => setOrderDropdownOpen(false))}
                  </div>
                </Dropdown>

                {/* 5. Ordres en attente */}
                {pendingOrders.length > 0 && (
                  <Dropdown
                    open={pendingDropdownOpen}
                    setOpen={setPendingDropdownOpen}
                    width="w-72"
                    trigger={
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setPendingDropdownOpen((o) => !o)}
                        className="h-7 gap-1 border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 text-xs font-semibold px-1.5"
                      >
                        <span>({pendingOrders.length})</span>
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    }
                  >
                    <div className="p-2 space-y-1.5 max-h-60 overflow-y-auto">
                      <div className="text-[11px] font-bold text-muted-foreground uppercase px-1">{isEnglish ? 'Pending Orders' : 'Ordres en attente'}</div>
                      {pendingOrders.map((ord) => (
                        <div key={ord.id} className="flex items-center justify-between gap-2 rounded border bg-muted/40 p-1.5 text-xs font-mono">
                          <div>
                            <b className="text-primary">{ord.type.replace('_', ' ').toUpperCase()}</b> {ord.lot} @ {ord.price.toFixed(digits)}
                            {(ord.sl || ord.tp) && (
                              <div className="text-[10px] text-muted-foreground">
                                {ord.sl && <span className="text-red-500 mr-1.5">SL {Number(ord.sl).toFixed(digits)}</span>}
                                {ord.tp && <span className="text-green-500">TP {Number(ord.tp).toFixed(digits)}</span>}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => handleCancelPendingOrder(ord.id)}
                            className="text-muted-foreground hover:text-destructive p-1"
                            title={isEnglish ? 'Cancel' : 'Annuler'}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </Dropdown>
                )}

                {/* Lot & Période (Dates début et fin) toujours visibles sur PC */}
                {toolbarExtras}

                {/* Solde / Équité sur très grands écrans 2xl+ (aussi disponible dans Ordre et menu Plus) */}
                <div className="hidden 2xl:flex items-center gap-1.5 text-xs font-mono ml-1 border-l pl-1.5 border-border/50">
                  <span className="whitespace-nowrap">
                    {isEnglish ? 'Bal:' : 'Solde :'} <b className="text-foreground">{balance.toFixed(0)}$</b>
                  </span>
                  <span className="whitespace-nowrap">
                    <b className={equity >= initialBalance ? 'text-green-500' : 'text-red-500'}>{equity.toFixed(0)}$</b>
                  </span>
                </div>
              </div>
            </>
          }
        />

        {/* Message d'aide si Coupe activée */}
        {isCutting && (
          <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1 text-[11px] sm:text-xs text-amber-500 shrink-0 animate-fadeIn">
            <Scissors className="h-3.5 w-3.5 shrink-0" />
            <span>{isEnglish ? 'Move cursor over the chart and click the candle where you want to cut historical data to start analysis.' : "Déplacez le curseur sur le graphique et cliquez sur la bougie où vous voulez couper l'historique pour commencer l'analyse."}</span>
          </div>
        )}

        {/* Barre ultra-fine de Position active (si position ouverte) */}
        {position && (
          <div className="flex items-center justify-between gap-2 rounded-md bg-muted/80 px-2 py-0.5 border border-primary/20 text-[11px] sm:text-xs shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto min-w-0">
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${position.side === 'buy' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
                {position.side} {position.lot}
              </span>
              <span className="font-mono shrink-0">{isEnglish ? 'Entry: ' : 'Entrée : '}<b className="text-blue-500">{position.entryPrice.toFixed(digits)}</b></span>
              {position.sl && <span className="font-mono shrink-0">SL: <b className="text-red-500">{Number(position.sl).toFixed(digits)}</b></span>}
              {position.tp && <span className="font-mono shrink-0">TP: <b className="text-green-500">{Number(position.tp).toFixed(digits)}</b></span>}
              <span className="font-semibold font-mono shrink-0">
                P&L : <b className={floating >= 0 ? 'text-green-500' : 'text-red-500'}>{fmt$(floating)}</b>
              </span>
            </div>
            <Button size="sm" variant="destructive" onClick={handleClosePosition} className="h-6 px-2 text-[11px] gap-1 shrink-0 ml-auto">
              <XCircle className="h-3 w-3" /> {isEnglish ? 'Close' : 'Fermer'}
            </Button>
          </div>
        )}

        {/* Barre de progression temporelle ultra-fine (Slider) */}
        <div className="w-full px-1 py-0 flex items-center gap-2 shrink-0 h-4">
          <input
            type="range"
            min={startIdx}
            max={endIdx}
            value={Math.min(Math.max(index, startIdx), endIdx)}
            onChange={(e) => {
              const i = Number(e.target.value);
              const chart = chartRef.current;
              if (!chart) return;
              chart.applyNewData(klineData.slice(0, i + 1), true);
              drawPeriodBounds();
              indexRef.current = i;
              activeReplayTimeRef.current = klineData[i]?.time ?? activeReplayTimeRef.current;
              setIndex(i);
              syncTradingOverlays();
            }}
            className="w-full h-1 cursor-pointer appearance-none rounded-full bg-muted accent-primary hover:h-1.5 transition-all"
            title={isEnglish ? 'Replay time slider' : 'Curseur temporel de replay'}
          />
          <span className="text-[10px] text-muted-foreground tabular-nums shrink-0 font-mono leading-none">
            {progressPct}%
          </span>
        </div>

        {/* ==================== CONTENEUR DU GRAPHIQUE + SIDEBAR TRADINGVIEW ==================== */}
        <div className="flex flex-1 min-h-0 w-full overflow-hidden">
          <TradingViewSidebar
            chartRef={activeChartRef}
            overlayManager={unifiedOverlayManager}
            activeIndicators={activeIndicators}
            setActiveIndicators={setActiveIndicators}
            panesRef={indicatorPanesRef}
          />
          <div
            className={`relative flex-1 min-h-0 w-full overflow-hidden ${showGrid ? 'grid gap-[2px] bg-border/80' : 'flex'}`}
            style={{
              height: chartHeight,
              ...(showGrid ? {
                gridTemplateColumns: layoutTemplate.gridCols,
                gridTemplateRows: layoutTemplate.gridRows,
              } : {}),
            }}
          >
          <div
            onMouseDown={() => isMulti && setActivePaneIdx(0)}
            onTouchStart={() => isMulti && setActivePaneIdx(0)}
            className={`relative flex-1 min-h-0 min-w-0 w-full h-full rounded-none border-0 overflow-hidden transition-colors ${
              isCutting ? 'cursor-crosshair' : ''
            } ${!showPane0 ? 'hidden' : ''} ${
              isMulti && maximizedPaneIdx === null
                ? (activePaneIdx === 0 ? 'ring-2 ring-inset ring-primary/80 z-10' : 'ring-1 ring-inset ring-border/70')
                : ''
            }`}
            style={{
              backgroundColor: chartColors?.bgColor || undefined,
              ...(showGrid && layoutTemplate.cells?.[0]
                ? { gridColumn: layoutTemplate.cells[0].col, gridRow: layoutTemplate.cells[0].row }
                : {}),
            }}
            data-chart-container
            onClick={handleContainerClick}
          >
          {isMulti && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActivePaneIdx(0);
                toggleMaximizePane(0);
              }}
              title={maximizedPaneIdx === 0 ? 'Revenir à la grille multi-graphiques' : 'Agrandir ce graphique'}
              className="absolute right-1.5 top-1 z-30 flex items-center justify-center h-6 w-6 rounded-md bg-background/85 hover:bg-muted border border-border/50 text-foreground shadow-xs cursor-pointer"
            >
              {maximizedPaneIdx === 0 ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          )}
          <ChartStyleSettingsModal
            open={styleModalOpen}
            onClose={() => setStyleModalOpen(false)}
            styles={chartColors}
            onApplyStyles={applyStyles}
            onApplyPreset={applyPreset}
            onReset={resetDefault}
          />

          {overlayManager?.selectedOverlay && (
            <SelectedOverlayBar
              overlay={overlayManager.selectedOverlay}
              chartRef={chartRef}
              onDelete={overlayManager.deleteSelected}
              onDeselect={() => overlayManager.setSelectedOverlay(null)}
              onCreateLimitOrder={({ side, entryPrice: ep, tpPrice: tp, slPrice: sl, lot: oLot }) => {
                const newOrder = {
                  id: Date.now(),
                  type: side,
                  price: Number(ep),
                  lot: Number(oLot) > 0 ? Number(oLot) : (lot || 0.1),
                  sl: sl ? Number(sl) : null,
                  tp: tp ? Number(tp) : null,
                  createdAtTime: cur?.time || Date.now() / 1000,
                };
                const nextPending = [...pendingOrdersRef.current, newOrder];
                pendingOrdersRef.current = nextPending;
                setPendingOrders(nextPending);
                syncTradingOverlays();
                toast.success(`${side.replace('_', ' ').toUpperCase()} @ ${Number(ep).toFixed(digits)}`);
              }}
              onAddAlert={(price) => {
                setAlertTargetPrice(price ? String(price) : (cur?.close ? String(cur.close) : ''));
                setAlertModalOpen(true);
              }}
            />
          )}

          {/* En-tête flottant TradingView (Status Line + Boutons Buy/Sell + Spread) */}
          <TradingViewStatusLine
            symbolName={symbolName}
            timeframe={timeframe}
            currentCandle={cur}
            digits={digits}
            pip={pip}
            onBuy={() => handleOpenMarket('buy')}
            onSell={() => handleOpenMarket('sell')}
            onOpenSymbolPicker={() => handlePaneRequestSymbol(0)}
            showBuySell={tvSettings.statusBuySellButtons !== false}
          />

          <div
            ref={containerRef}
            className="w-full h-full"
            style={{ width: '100%', height: '100%', minHeight: '140px', touchAction: 'none', overscrollBehavior: 'contain' }}
            onContextMenu={handleContextMenu}
          />
          <ChartHoverNavBar chartRef={chartRef} containerRef={containerRef} />
          <ChartWatermark bgColor={chartColors?.bgColor} />
          {loading && (!hasLoadedOnceRef.current || (candlesSymbol && symbol && candlesSymbol !== symbol)) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/70 backdrop-blur-[2px] z-30 gap-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-xs text-muted-foreground font-medium">
                {isEnglish ? `Loading ${symbolName || symbol}...` : `Chargement de ${symbolName || symbol}...`}
              </p>
            </div>
          )}
          {loading && hasLoadedOnceRef.current && (!candlesSymbol || !symbol || candlesSymbol === symbol) && (
            <div className="absolute top-12 right-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/90 backdrop-blur px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm pointer-events-none">
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
              <span>{timeframe}…</span>
            </div>
          )}
          {error && !loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/85 z-30 p-4 text-center gap-2">
              <AlertCircle className="h-8 w-8 text-destructive" />
              <p className="text-sm font-semibold text-destructive">{error}</p>
              {onRetry && (
                <Button size="sm" variant="outline" onClick={onRetry} className="mt-1 gap-1.5">
                  <RotateCcw className="h-3.5 w-3.5" /> Réessayer
                </Button>
              )}
            </div>
          )}

          {/* Menu contextuel TradingView complet au clic droit */}
          <ChartContextMenu
            menu={contextMenu}
            onClose={() => setContextMenu((prev) => ({ ...prev, visible: false }))}
            chartRef={chartRef}
            overlayManager={overlayManager}
            currentPrice={cur?.close}
            onAddAlert={(price) => {
              setAlertTargetPrice(price != null ? String(price) : '');
              setAlertModalOpen(true);
            }}
            onPlaceQuickOrder={handlePlaceQuickOrder}
            onOpenOrderDialog={(price) => setQuickOrderModal({ open: true, price })}
            onOpenTableView={() => setTableViewOpen(true)}
            onOpenObjectTree={() => window.dispatchEvent(new CustomEvent('lfx-open-object-tree'))}
            onOpenSettings={() => window.dispatchEvent(new CustomEvent('lfx-open-chart-settings'))}
            lockCursorTime={Boolean(lockCursorTime)}
            onToggleLockCursorTime={handleToggleLockCursorTime}
            chartColors={chartColors}
            onApplyStyles={applyStyles}
            onApplyPreset={applyPreset}
            onResetStyles={resetDefault}
            isEnglish={isEnglish}
          />

          <ChartTableViewModal
            open={tableViewOpen}
            onClose={() => setTableViewOpen(false)}
            candles={klineData.slice(0, index + 1)}
            symbol={symbolName || symbol || 'Chart'}
            digits={priceDigits}
            isEnglish={isEnglish}
          />

          <ChartQuickOrderModal
            open={quickOrderModal.open}
            onClose={() => setQuickOrderModal({ open: false, price: null })}
            symbol={symbolName || symbol || 'Chart'}
            initialPrice={quickOrderModal.price}
            currentPrice={cur?.close}
            digits={priceDigits}
            onSubmitOrder={handleSubmitQuickOrderModal}
            isEnglish={isEnglish}
          />

          {/* Modal de création d'alerte TradingView / MT5 Replay */}
          <CreatePriceAlertDialog
            open={alertModalOpen}
            onClose={() => setAlertModalOpen(false)}
            initialPrice={alertTargetPrice}
            symbol={symbolName || 'Chart'}
            currentPrice={cur?.close}
            isEnglish={isEnglish}
            alertsManager={alertsManager}
            onCreateAlert={async (data) => {
              await alertsManager.createAlert(data);
            }}
          />
        </div>

        {/* Panneaux graphiques secondaires (My Layout : 2 à 16 graphiques) */}
        {isMulti && layoutTemplate.cells.slice(1).map((cell, offset) => {
          const pIdx = offset + 1;
          const isHidden = maximizedPaneIdx !== null && maximizedPaneIdx !== pIdx;
          if (isHidden) return null;
          const paneCfg = activeLayout.panes?.[pIdx] || { symbol: 'frxGBPJPY', timeframe };
          return (
            <MultiChartPane
              key={`bt-pane-${pIdx}`}
              paneIndex={pIdx}
              mode="backtest"
              symbol={paneCfg.symbol}
              timeframe={paneCfg.timeframe || timeframe}
              symbols={symbols}
              chartColors={chartColors}
              isActive={activePaneIdx === pIdx}
              isMaximized={maximizedPaneIdx === pIdx}
              compact={layoutTemplate.count >= 6}
              onActivate={setActivePaneIdx}
              onToggleMaximize={toggleMaximizePane}
              onRequestChangeSymbol={handlePaneRequestSymbol}
              onChangeTimeframe={handlePaneChangeTimeframe}
              onRegisterController={registerPaneController}
              onAddAlert={(price) => {
                setAlertTargetPrice(price != null ? String(price) : (cur?.close ? String(cur.close) : ''));
                setAlertModalOpen(true);
              }}
              onOpenTrade={() => setOrderDropdownOpen((o) => !o)}
              syncDateRange={Boolean(activeLayout.sync?.dateRange)}
              syncedViewport={syncedViewport}
              onViewportBroadcast={setSyncedViewport}
              style={showGrid ? { gridColumn: cell.col, gridRow: cell.row } : { flex: 1 }}
            />
          );
        })}

          {/* Badges compacts + Carnet d'ordres flottant (Orderbook PRO) */}
          <ActiveOrderflowBadges
            activeTools={orderflow.activeTools}
            onToggleTool={orderflow.toggleTool}
            onOpenGuide={orderflow.openGuide}
          />
          <OrderbookPanel
            open={Boolean(orderflow.activeTools.orderbook)}
            symbolName={activeNavbarSymbolName || activeNavbarSymbol || symbolName || symbol}
            currentPrice={cur?.close}
            digits={digits}
            pip={pip}
            pendingOrders={pendingOrders}
            onClose={() => orderflow.toggleTool('orderbook')}
            onOpenGuide={orderflow.openGuide}
          />
        </div>
          <TradingViewRightBar
            symbols={symbols}
            symbol={activeNavbarSymbol}
            onSelectSymbol={handleNavbarSelectSymbol}
            alertsManager={alertsManager}
            onOpenAlertModal={() => {
              setAlertTargetPrice(cur?.close ? String(cur.close) : '');
              setAlertModalOpen(true);
            }}
            activeIndicators={activeIndicators}
            overlayManager={unifiedOverlayManager}
          />
        </div>
        <TradingViewBottomBar chartRef={activeChartRef} containerRef={activeContainerRef} />

        {/* Modales pédagogiques & abonnement PRO Orderflow */}
        <OrderflowGuideModal
          open={Boolean(orderflow.guideToolId)}
          initialToolId={orderflow.guideToolId || 'orderbook'}
          onClose={orderflow.closeGuide}
          activeTools={orderflow.activeTools}
          onToggleTool={orderflow.toggleTool}
          isPaidUser={orderflow.isPaidUser}
        />
        <PaidPlanUpgradeModal
          toolId={orderflow.upgradeToolId}
          onClose={orderflow.closeUpgradeModal}
          onOpenGuide={orderflow.openGuide}
        />
      </div>
    </ChartErrorBoundary>
  );
}
