// Graphique chandeliers du terminal démo (KLineCharts). Réutilise les styles,
// outils de dessin et indicateurs partagés avec le module Backtesting.
// Historique via /api/demo/candles ; la dernière bougie est mise à jour en direct
// à partir du prix `mid` reçu par WebSocket.
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { init, dispose } from 'klinecharts';
import { Loader2, Maximize2, Minimize2, ChevronDown, Plus } from 'lucide-react';
import { Button } from '../ui/button';
import { toast } from 'sonner';
import '../backtest/chart-landscape.css';
import {
  CHART_STYLES, ensureCustomOverlaysAndIndicators, detectPriceDigits,
  DrawToolsMenu, IndicatorsMenu, ChartWatermark, useFullscreen, Dropdown,
  configureMT4Chart, ChartZoomControls, ChartHoverNavBar, buildKLineStyles,
  useChartStyles, ChartStyleButton, ChartStyleSettingsModal,
  useChartOverlayManager, SelectedOverlayBar, CandleCountdownBadge,
  ChartErrorBoundary, usePriceAlerts, ChartAlertsMenu,
  CreatePriceAlertDialog, ChartContextMenu, ChartTableViewModal, ChartQuickOrderModal,
  resetPriceY, setChartLatestPrice, setChartCandlesData,
  formatAlertNotificationMessage, useChartOnlyZoom,
} from '../backtest/chartShared';
import TradingViewNavbar, { getStoredTvSettings } from '../backtest/TradingViewNavbar';
import TradingViewSidebar from '../backtest/TradingViewSidebar';
import MultiChartPane, { useMultiChartLayout } from '../backtest/MultiChartPane';
import {
  useOrderflowTools,
  OrderbookPanel,
  OrderflowGuideModal,
  PaidPlanUpgradeModal,
  ActiveOrderflowBadges,
} from '../backtest/OrderflowTools';
import {
  TradingViewStatusLine,
  TradingViewBottomBar,
  TradingViewRightBar,
} from '../backtest/TradingViewChartOverlays';
import { demoApi, DEMO_TIMEFRAMES } from '../../lib/demoApi';
import { useLanguageStore } from '../../store/languageStore';
import { useRealtimeQuote } from '../../hooks/useMarketSocket';

const RELOAD_MS = 45000;

export default function DemoChart({ symbol, symbolName, symbols = [], onSelectSymbol, timeframe, onSelectTimeframe, liveQuote, allQuotes = {}, positions = [], orders = [], onOpenTrade, onPlaceMarket, onPlacePending }) {
  useChartOnlyZoom();
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const timerRef = useRef(null);
  const lastRef = useRef(null);
  const digitsSetRef = useRef(false);
  const panesRef = useRef({});
  const loadRef = useRef(null);
  const symbolRef = useRef(symbol);
  const timeframeRef = useRef(timeframe);
  const loadingMoreRef = useRef(false);
  const hasMoreHistoryRef = useRef(true);
  const lastLoadedSymbolRef = useRef(null);
  const hasLoadedOnceRef = useRef(false);

  useEffect(() => {
    symbolRef.current = symbol;
    timeframeRef.current = timeframe;
    hasMoreHistoryRef.current = true;
    loadingMoreRef.current = false;
  }, [symbol, timeframe]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [digits, setDigits] = useState(5);
  const [liveCandle, setLiveCandle] = useState(null);
  const lastUiSyncRef = useRef(0);
  const outlierTickRef = useRef({ price: null, count: 0 });
  const syncLiveCandleUi = useCallback((candle, force = false) => {
    if (!candle) return;
    const now = Date.now();
    if (force || now - lastUiSyncRef.current >= 150) {
      lastUiSyncRef.current = now;
      setLiveCandle({ ...candle });
    }
  }, []);
  const [activeIndicators, setActiveIndicators] = useState({});
  const [fullscreen, setFullscreen] = useFullscreen();
  const [tvSettings, setTvSettings] = useState(() => getStoredTvSettings());

  // État du menu contextuel (clic-droit style TradingView) et modales d'alerte / vue tableau / ordre rapide
  const [contextMenu, setContextMenu] = useState({ visible: false, x: 0, y: 0, price: null, formattedPrice: '', symbol: '', point: null });
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [alertTargetPrice, setAlertTargetPrice] = useState('');
  const [tableViewOpen, setTableViewOpen] = useState(false);
  const [quickOrderModal, setQuickOrderModal] = useState({ open: false, price: null });
  const [lockCursorTime, setLockCursorTime] = useState(null);
  const [hoverAxis, setHoverAxis] = useState({ visible: false, y: 0, price: null, formattedPrice: '' });

  const { language } = useLanguageStore();
  const isEnglish = language === 'en';
  const alertsManager = usePriceAlerts(symbol, chartRef, {
    positions,
    orders,
    onServerAlertTriggered: (al) => {
      toast.warning(formatAlertNotificationMessage(al, symbolName || symbol, isEnglish), { duration: 8000 });
    },
  });

  const {
    styles: chartColors,
    applyStyles,
    applyPreset,
    resetDefault,
    open: styleModalOpen,
    setOpen: setStyleModalOpen,
  } = useChartStyles(chartRef);

  const overlayManager = useChartOverlayManager(chartRef, containerRef, { symbol, timeframe, alertsManager });
  const restoreDrawingsRef = useRef(overlayManager.restoreDrawings);
  restoreDrawingsRef.current = overlayManager.restoreDrawings;

  // Synchronisation des lignes d'Entrée, Stop Loss (SL) et Take Profit (TP) des positions et ordres démo actifs
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !symbol) return;
    try {
      chart.removeOverlay({ groupId: 'order_levels' });
      const cleanSym = String(symbol).replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
      const matchSymbol = (item) => {
        if (!item?.symbol) return false;
        return String(item.symbol).replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase() === cleanSym;
      };

      (Array.isArray(positions) ? positions : []).filter(matchSymbol).forEach((pos) => {
        const entry = Number(pos.entry_price ?? pos.entryPrice);
        const sl = Number(pos.stop_loss ?? pos.sl);
        const tp = Number(pos.take_profit ?? pos.tp);
        if (Number.isFinite(entry) && entry > 0) {
          chart.createOverlay({
            name: 'backtestEntryLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: entry }],
            extendData: { digits },
          });
        }
        if (Number.isFinite(sl) && sl > 0) {
          chart.createOverlay({
            name: 'backtestSlLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: sl }],
            extendData: { digits },
          });
        }
        if (Number.isFinite(tp) && tp > 0) {
          chart.createOverlay({
            name: 'backtestTpLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: tp }],
            extendData: { digits },
          });
        }
      });

      (Array.isArray(orders) ? orders : []).filter(matchSymbol).forEach((ord) => {
        const entry = Number(ord.price ?? ord.entry_price);
        const sl = Number(ord.stop_loss ?? ord.sl);
        const tp = Number(ord.take_profit ?? ord.tp);
        if (Number.isFinite(entry) && entry > 0) {
          chart.createOverlay({
            name: 'backtestEntryLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: entry }],
            extendData: { digits },
          });
        }
        if (Number.isFinite(sl) && sl > 0) {
          chart.createOverlay({
            name: 'backtestSlLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: sl }],
            extendData: { digits },
          });
        }
        if (Number.isFinite(tp) && tp > 0) {
          chart.createOverlay({
            name: 'backtestTpLine',
            groupId: 'order_levels',
            lock: true,
            points: [{ value: tp }],
            extendData: { digits },
          });
        }
      });
    } catch (_) {}
  }, [positions, orders, symbol, digits]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    ensureCustomOverlaysAndIndicators();
    const chart = init(el);
    chart.setStyles(buildKLineStyles(chartColors));
    chart.setBarSpace?.(9);
    const unbindMT4 = configureMT4Chart(chart);
    chartRef.current = chart;

    // Chargement infini d'historique antérieur (multi-années / mois précédents) au défilement vers la gauche
    chart.loadMore?.(async (earliestTimestamp) => {
      if (!earliestTimestamp || loadingMoreRef.current || !hasMoreHistoryRef.current) return;
      const currentSym = symbolRef.current;
      const currentTf = timeframeRef.current;
      if (!currentSym || !currentTf) return;

      loadingMoreRef.current = true;
      try {
        const endEpoch = Math.floor(earliestTimestamp / 1000) - 1;
        const res = await demoApi.candles(currentSym, currentTf, 1000, endEpoch);
        const olderRaw = res.candles || [];
        if (!olderRaw.length) {
          hasMoreHistoryRef.current = false;
          chart.applyMoreData([], false);
          return;
        }
        const byBucket = new Map();
        for (const c of olderRaw) {
          const rawMs = c.time * 1000;
          const bucket = getCandleBucketMs(rawMs, currentTf);
          if (bucket < earliestTimestamp) {
            const open = Number(c.open);
            const high = Number(c.high);
            const low = Number(c.low);
            const close = Number(c.close);
            const volume = Number(c.volume || 0);
            if (Number.isFinite(bucket) && Number.isFinite(open) && open > 0 && close > 0) {
              const exist = byBucket.get(bucket);
              if (!exist) {
                byBucket.set(bucket, { timestamp: bucket, open, high, low, close, volume });
              } else {
                exist.high = Math.max(exist.high, high);
                exist.low = Math.min(exist.low, low);
                exist.close = close;
                exist.volume += volume;
              }
            }
          }
        }
        const olderKline = Array.from(byBucket.values()).sort((a, b) => a.timestamp - b.timestamp);
        if (!olderKline.length) {
          if (!olderRaw.length) hasMoreHistoryRef.current = false;
          chart.applyMoreData([], false);
        } else {
          chart.applyMoreData(olderKline, true);
          const fullList = chart.getDataList?.();
          if (Array.isArray(fullList) && fullList.length > 0) {
            setChartCandlesData(currentSym, fullList);
          }
          restoreDrawingsRef.current?.({ forceRebuild: true });
        }
      } catch (err) {
        console.warn('[DemoChart] Erreur chargement historique antérieur:', err.message);
        chart.applyMoreData([], false);
      } finally {
        loadingMoreRef.current = false;
      }
    });

    // Redimensionnement automatique pour garantir 100% de largeur et hauteur occupées
    const triggerFullResize = () => {
      if (chartRef.current) {
        chartRef.current.resize();
        chartRef.current.scrollToRealTime?.();
      }
    };
    triggerFullResize();
    requestAnimationFrame(triggerFullResize);
    setTimeout(triggerFullResize, 50);
    setTimeout(triggerFullResize, 150);
    setTimeout(triggerFullResize, 350);
    setTimeout(triggerFullResize, 700);

    return () => {
      unbindMT4?.();
      clearInterval(timerRef.current);
      dispose(el);
      chartRef.current = null;
    };
  }, []);

  // Helper pour convertir une unité de temps en millisecondes
  const getTimeframeMs = (tf) => {
    if (!tf) return 60 * 1000;
    if (tf === '3M') return 90 * 86400 * 1000;
    if (tf.startsWith('M') && tf !== 'MN') {
      const mins = parseInt(tf.slice(1), 10) || 1;
      return mins * 60 * 1000;
    }
    if (tf.startsWith('H')) {
      const hrs = parseInt(tf.slice(1), 10) || 1;
      return hrs * 3600 * 1000;
    }
    if (tf === 'D1') return 86400 * 1000;
    if (tf === 'W1') return 7 * 86400 * 1000;
    if (tf === 'MN') return 30 * 86400 * 1000;
    return 60 * 1000;
  };

  const getCandleBucketMs = (rawMs, tf) => {
    if (tf === 'W1') {
      const d = new Date(rawMs);
      const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const day = (t.getUTCDay() + 6) % 7;
      t.setUTCDate(t.getUTCDate() - day);
      return t.getTime();
    }
    if (tf === 'MN') {
      const d = new Date(rawMs);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    }
    if (tf === '3M') {
      const d = new Date(rawMs);
      const qMonth = Math.floor(d.getUTCMonth() / 3) * 3;
      return Date.UTC(d.getUTCFullYear(), qMonth, 1);
    }
    const tfMs = getTimeframeMs(tf);
    return Math.floor(rawMs / tfMs) * tfMs;
  };

  // Synchronise le dernier cours sur tous les outils de position Long/Short pour afficher leur évolution en continu
  const syncPositionOverlays = useCallback((price) => {
    const chart = chartRef.current;
    if (!chart || price == null || !Number.isFinite(Number(price))) return;
    try {
      const dataList = chart.getDataList?.();
      if (Array.isArray(dataList) && dataList.length > 0) {
        setChartCandlesData(symbolRef.current, dataList);
      }
      const longOverlays = chart.getOverlayList?.({ name: 'positionLong' }) || [];
      const shortOverlays = chart.getOverlayList?.({ name: 'positionShort' }) || [];
      const allPos = [...longOverlays, ...shortOverlays];
      if (allPos.length > 0) {
        allPos.forEach((ov) => {
          chart.overrideOverlay?.({
            id: ov.id,
            extendData: { ...(ov.extendData || {}), currentPrice: Number(price) },
          });
        });
      }
    } catch (_) {}
  }, []);

  const normSym = (s) => String(s || '').replace(/^frx/i, '').replace(/^cry/i, '').replace(/[\/\s_-]/g, '').toUpperCase();

  useEffect(() => {
    if (!symbol || !timeframe) return;
    let cancelled = false;
    const sameSymbol = normSym(lastLoadedSymbolRef.current) === normSym(symbol);
    lastLoadedSymbolRef.current = symbol;

    if (!sameSymbol) {
      // Réinitialisation stricte lors d'un changement de paire pour éviter toute fuite de prix de la paire précédente
      lastRef.current = null;
      setLiveCandle(null);
      outlierTickRef.current = { price: null, count: 0 };
      digitsSetRef.current = false;
      hasLoadedOnceRef.current = false;
    }

    // Cache réel sessionStorage uniquement (jamais de bougies fictives superposées aux ticks live)
    const cacheKey = `lfx_candles_${symbol}_${timeframe}`;
    let preloaded = null;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.open > 0) {
          preloaded = parsed;
        }
      }
    } catch (_) {}

    if (preloaded && preloaded.length && chartRef.current) {
      const d = detectPriceDigits(preloaded);
      chartRef.current.setPriceVolumePrecision?.(d, 0);
      setDigits(d);
      digitsSetRef.current = true;
      hasLoadedOnceRef.current = true;
      lastRef.current = preloaded[preloaded.length - 1] || null;
      syncLiveCandleUi(lastRef.current, true);
      setChartCandlesData(symbol, preloaded);
      chartRef.current._lfxDataSymbol = symbol;
      chartRef.current.applyNewData(preloaded, true);
      if (!sameSymbol) {
        resetPriceY(chartRef.current);
        chartRef.current.setBarSpace?.(9);
        chartRef.current.scrollToRealTime?.();
      }
      restoreDrawingsRef.current?.({ forceRebuild: true });
      requestAnimationFrame(() => {
        chartRef.current?.resize();
        restoreDrawingsRef.current?.();
      });
      setLoading(false);
    }

    const load = async (isBackground = false, retryCount = 0) => {
      try {
        if (!isBackground && retryCount === 0 && !preloaded) setLoading(true);
        const data = await demoApi.candles(symbol, timeframe, 1500);
        if (cancelled || !chartRef.current || normSym(symbolRef.current) !== normSym(symbol)) return;
        const raw = data.candles || [];
        const byBucket = new Map();
        for (const c of raw) {
          const rawMs = c.time * 1000;
          const bucket = getCandleBucketMs(rawMs, timeframe);
          const open = Number(c.open);
          const high = Number(c.high);
          const low = Number(c.low);
          const close = Number(c.close);
          const volume = Number(c.volume || 0);
          if (
            Number.isFinite(bucket) &&
            Number.isFinite(open) &&
            Number.isFinite(high) &&
            Number.isFinite(low) &&
            Number.isFinite(close) &&
            open > 0 &&
            close > 0 &&
            high >= low
          ) {
            const exist = byBucket.get(bucket);
            if (!exist) {
              byBucket.set(bucket, { timestamp: bucket, open, high, low, close, volume });
            } else {
              exist.high = Math.max(exist.high, high);
              exist.low = Math.min(exist.low, low);
              exist.close = close;
              exist.volume += volume;
            }
          }
        }
        const kline = Array.from(byBucket.values()).sort((a, b) => a.timestamp - b.timestamp);

        if (kline.length) {
          const d = detectPriceDigits(kline);
          chartRef.current.setPriceVolumePrecision?.(d, 0);
          setDigits(d);
          digitsSetRef.current = true;
          hasLoadedOnceRef.current = true;

          if (!isBackground) {
            setChartCandlesData(symbol, kline);
            chartRef.current._lfxDataSymbol = symbol;
            chartRef.current.applyNewData(kline, true);
            if (!sameSymbol || !preloaded) {
              if (!sameSymbol) resetPriceY(chartRef.current);
              chartRef.current.setBarSpace?.(9);
              chartRef.current.scrollToRealTime?.();
            }
            lastRef.current = kline[kline.length - 1] || null;
            syncLiveCandleUi(lastRef.current, true);
            try { sessionStorage.setItem(cacheKey, JSON.stringify(kline)); } catch (_) {}
            restoreDrawingsRef.current?.({ forceRebuild: true });
            requestAnimationFrame(() => {
              chartRef.current?.resize();
              restoreDrawingsRef.current?.();
            });
          } else {
            // Background sync silencieux : réconcilier proprement avec la bougie serveur sans garder de spike aberrant
            const latest = kline[kline.length - 1];
            if (latest && chartRef.current) {
              const currentLast = lastRef.current;
              if (!currentLast) {
                lastRef.current = latest;
                chartRef.current.updateData(latest);
                syncLiveCandleUi(latest, true);
              } else if (latest.close > 0 && currentLast.close > 0 && Math.abs(latest.close - currentLast.close) / latest.close > 0.008) {
                // Si le close local a dévié par rapport au serveur (ex: tick isolé), réaligner sur le serveur
                lastRef.current = latest;
                chartRef.current.updateData(latest);
                syncLiveCandleUi(latest, true);
              } else if (latest.timestamp === currentLast.timestamp) {
                // Même bougie en cours : conserver open/high/low du serveur + close live le plus frais
                const merged = {
                  ...latest,
                  close: currentLast.close,
                  high: Math.max(latest.high, currentLast.close),
                  low: Math.min(latest.low, currentLast.close),
                };
                lastRef.current = merged;
                chartRef.current.updateData(merged);
                syncLiveCandleUi(merged);
              } else if (latest.timestamp > currentLast.timestamp) {
                // Nouvelle bougie confirmée par le serveur
                lastRef.current = latest;
                chartRef.current.updateData(latest);
                syncLiveCandleUi(latest, true);
              }
            }
          }

          // Mise à jour immédiate du dernier prix pour l'évolution des positions Long/Short
          const currentClose = kline[kline.length - 1]?.close;
          if (currentClose) {
            setChartLatestPrice(symbol, currentClose);
            syncPositionOverlays(currentClose);
          }
        }
        setError(null);
      } catch (err) {
        if (!cancelled && !isBackground) {
          if (retryCount < 2) {
            setTimeout(() => { if (!cancelled) load(false, retryCount + 1); }, 1000);
            return;
          }
          setError(err.response?.data?.message || 'Données indisponibles');
        }
      } finally {
        if (!cancelled && !isBackground && (retryCount >= 2 || !error)) setLoading(false);
      }
    };

    loadRef.current = load;
    load(false);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      load(true);
    }, RELOAD_MS);
    return () => { cancelled = true; clearInterval(timerRef.current); };
  }, [symbol, timeframe, syncPositionOverlays]);

  // Traitement instantané du tick de prix (ouverture nouvelle bougie ou mise à jour courante)
  const processLivePriceTick = useCallback((q) => {
    const chart = chartRef.current;
    if (!chart || !q || !(q.mid > 0)) return;
    if (!q.symbol || normSym(q.symbol) !== normSym(symbolRef.current)) return;

    const mid = Number(q.mid);
    if (!Number.isFinite(mid) || mid <= 0) return;

    const last = lastRef.current;
    if (!last || !last.close) return;

    const tickTime = Number(q.ts) || Date.now();
    const currentBucket = getCandleBucketMs(tickTime, timeframeRef.current);

    // Protection intelligente anti-saut/fausse bougie (bloque tout tick aberrant ou écart de fournisseur isolé)
    const cleanSymUpper = normSym(symbolRef.current);
    const isCryptoSym = /^(BTC|ETH|SOL|BNB|XRP|LTC)/.test(cleanSymUpper);
    const maxSingleJump = isCryptoSym ? 0.025 : 0.006;
    const hardMaxJump = 0.05;
    const relDiff = last.close > 0 ? Math.abs(mid - last.close) / last.close : 0;
    if (relDiff > hardMaxJump) return;
    if (relDiff > maxSingleJump) {
      // Exiger 2 ticks consécutifs cohérents pour accepter un vrai gap de marché/news
      const prevOut = outlierTickRef.current;
      if (prevOut.price != null && Math.abs(mid - prevOut.price) / prevOut.price < 0.003) {
        outlierTickRef.current = { price: mid, count: prevOut.count + 1 };
      } else {
        outlierTickRef.current = { price: mid, count: 1 };
      }
      if (outlierTickRef.current.count < 2) return;
    } else {
      outlierTickRef.current = { price: null, count: 0 };
    }

    if (currentBucket > last.timestamp) {
      // Clôture naturelle et ouverture d'une nouvelle bougie en temps réel
      const newCandle = {
        timestamp: currentBucket,
        open: mid,
        high: mid,
        low: mid,
        close: mid,
        volume: 0,
      };
      lastRef.current = newCandle;
      chart.updateData(newCandle);
      syncLiveCandleUi(newCandle, true);
    } else {
      // Mise à jour continue et fluide de la bougie en cours & de la barre de prix horizontale (style broker)
      const updated = {
        ...last,
        close: mid,
        high: Math.max(last.high, mid),
        low: Math.min(last.low, mid),
      };
      lastRef.current = updated;
      chart.updateData(updated);
      syncLiveCandleUi(updated);
    }

    // Mise à jour en temps réel du store de prix et de l'évolution sur les positions Long / Short
    setChartLatestPrice(symbol, mid);
    syncPositionOverlays(mid);

    // Détection immédiate d'alertes de prix (TradingView / MT5)
    const triggered = alertsManager.checkLivePrice(mid);
    if (triggered && triggered.length > 0) {
      triggered.forEach((alert) => {
        toast.warning(
          formatAlertNotificationMessage(alert, symbolName || symbol, isEnglish),
          { duration: 8000 }
        );
      });
    }
  }, [symbol, timeframe, alertsManager, isEnglish, symbolName, syncPositionOverlays]);

  // Conversion fiable de pixel Y en niveau de prix sur l'échelle
  const getPriceFromY = useCallback((clientY) => {
    const el = containerRef.current;
    const chart = chartRef.current;
    if (!el || !chart) return null;

    const rect = el.getBoundingClientRect();
    const relY = clientY - rect.top;
    if (relY < 0 || relY > rect.height) return null;

    let price = null;
    try {
      const res = chart.convertFromPixel?.({ x: 0, y: relY }, { paneId: 'candle_pane', absolute: true });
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

    if (price == null && lastRef.current?.close) {
      price = lastRef.current.close;
    }

    return price;
  }, []);

  const updateHoverAxis = useCallback((clientY) => {
    const price = getPriceFromY(clientY);
    const el = containerRef.current;
    if (price != null && el) {
      const rect = el.getBoundingClientRect();
      const relY = clientY - rect.top;
      setHoverAxis({
        visible: true,
        y: relY,
        price,
        formattedPrice: price.toFixed(digits),
      });
    }
  }, [digits, getPriceFromY]);

  const handleMouseMove = useCallback((e) => {
    updateHoverAxis(e.clientY);
  }, [updateHoverAxis]);

  const handleMouseLeave = useCallback(() => {
    setHoverAxis((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  const handleTouch = useCallback((e) => {
    if (e.touches && e.touches[0]) {
      updateHoverAxis(e.touches[0].clientY);
    }
  }, [updateHoverAxis]);

  const handleAddAlert = useCallback((price) => {
    const val = price != null ? String(Number(price).toFixed(digits)) : (lastRef.current?.close ? String(Number(lastRef.current.close).toFixed(digits)) : '');
    setAlertTargetPrice(val);
    setAlertModalOpen(true);
  }, [digits]);

  // Clic droit sur le graphique : ouverture du menu contextuel TradingView complet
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
      const formatted = clickedPrice.toFixed(digits);
      setContextMenu({
        visible: true,
        x: e.clientX,
        y: e.clientY,
        price: clickedPrice,
        formattedPrice: formatted,
        symbol: symbolName || symbol,
        point: point ? { ...point, value: point.value ?? clickedPrice } : { value: clickedPrice },
      });
    }
  }, [digits, getPriceFromY, symbol, symbolName]);

  const handleToggleLockCursorTime = useCallback((menuCtx) => {
    const chart = chartRef.current;
    if (!chart) return;
    if (lockCursorTime) {
      try { chart.removeOverlay?.({ groupId: 'locked_cursor' }); } catch (_) {}
      setLockCursorTime(null);
      toast.info(isEnglish ? 'Vertical cursor time unlocked' : 'Curseur vertical temporel déverrouillé');
      return;
    }
    const ts = menuCtx?.point?.timestamp || (lastRef.current?.time ? lastRef.current.time * 1000 : Date.now());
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
  }, [isEnglish, lockCursorTime]);

  const handlePlaceQuickOrder = useCallback(async ({ pendingType, volume = 1, price }) => {
    const targetPrice = Number(price);
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) return;
    if (typeof onPlacePending === 'function') {
      try {
        await onPlacePending({
          symbol,
          type: pendingType,
          volume: Number(volume) || 1,
          entry_price: targetPrice,
        });
        toast.success(`${pendingType.replace('_', ' ')} ${volume} ${symbol} @ ${targetPrice.toFixed(digits)}`);
        return;
      } catch (err) {
        toast.error(err?.response?.data?.message || err?.message || (isEnglish ? 'Order failed' : "Échec de l'ordre"));
        return;
      }
    }
    onOpenTrade?.();
  }, [digits, isEnglish, onOpenTrade, onPlacePending, symbol]);

  const handleSubmitQuickOrderModal = useCallback(async ({ mode, side, pendingType, volume, price, sl, tp }) => {
    if (mode === 'market') {
      if (typeof onPlaceMarket === 'function') {
        try {
          await onPlaceMarket({ symbol, side: side.toUpperCase(), volume, stop_loss: sl, take_profit: tp });
          toast.success(`${side.toUpperCase()} ${volume} ${symbol}`);
          return;
        } catch (err) {
          toast.error(err?.response?.data?.message || err?.message || 'Erreur');
          return;
        }
      }
      onOpenTrade?.();
      return;
    }
    if (typeof onPlacePending === 'function') {
      try {
        await onPlacePending({ symbol, type: pendingType, volume, entry_price: price, stop_loss: sl, take_profit: tp });
        toast.success(`${pendingType.replace('_', ' ')} ${volume} ${symbol} @ ${Number(price).toFixed(digits)}`);
      } catch (err) {
        toast.error(err?.response?.data?.message || err?.message || 'Erreur');
      }
    } else {
      onOpenTrade?.();
    }
  }, [digits, onOpenTrade, onPlaceMarket, onPlacePending, symbol]);

  // Raccourcis clavier TradingView (Alt+R, Alt+A, Shift+T, Alt+Shift+B)
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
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
        handleAddAlert(lastRef.current?.close);
      } else if (e.shiftKey && !e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setQuickOrderModal({ open: true, price: lastRef.current?.close ?? null });
      } else if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        const curP = lastRef.current?.close;
        if (curP) {
          handlePlaceQuickOrder({ pendingType: 'BUY_LIMIT', volume: 1, price: curP });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleAddAlert, handlePlaceQuickOrder]);

  // Fermer le menu contextuel lors d'un clic ailleurs
  useEffect(() => {
    const handleDocClick = () => {
      setContextMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };
    window.addEventListener('click', handleDocClick);
    return () => window.removeEventListener('click', handleDocClick);
  }, []);

  // Abonnement direct 0 ms de latence sans re-render React du parent
  useRealtimeQuote(symbol, processLivePriceTick);

  // Fallback si prop liveQuote reçue
  useEffect(() => {
    if (liveQuote) processLivePriceTick(liveQuote);
  }, [liveQuote, processLivePriceTick]);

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
    mode: 'demo',
    symbol,
    symbolName,
    timeframe,
    symbols,
    onSelectSymbol,
    onSelectTimeframe,
    chartRef,
    containerRef,
    primaryOverlayManager: overlayManager,
  });

  const orderflow = useOrderflowTools({ chartRef: activeChartRef });
  const orderbookPrice =
    allQuotes?.[activeNavbarSymbol]?.mid ??
    allQuotes?.[activeNavbarSymbol]?.bid ??
    liveCandle?.close ??
    liveQuote?.mid ??
    liveQuote?.bid ??
    lastRef.current?.close ??
    null;

  const wrapClass = fullscreen
    ? 'fixed inset-0 z-[60] flex flex-col gap-1 bg-background p-1 overflow-hidden overscroll-none'
    : 'h-full w-full flex flex-col gap-1 overflow-hidden overscroll-none p-0 m-0';

  const showGrid = isMulti && maximizedPaneIdx === null;
  const showPane0 = !isMulti || maximizedPaneIdx === null || maximizedPaneIdx === 0;

  return (
    <ChartErrorBoundary>
      <div className={wrapClass}>
        {/* Barre TradingView exacte avec My Layout multi-graphiques */}
        <TradingViewNavbar
          chartRef={activeChartRef}
          containerRef={activeContainerRef}
          symbol={activeNavbarSymbol}
          symbolName={activeNavbarSymbolName}
          symbols={symbols}
          onSelectSymbol={handleNavbarSelectSymbol}
          timeframe={activeNavbarTimeframe}
          timeframes={DEMO_TIMEFRAMES}
          onSelectTimeframe={handleNavbarSelectTimeframe}
          activeIndicators={activeIndicators}
          setActiveIndicators={setActiveIndicators}
          panesRef={panesRef}
          alertsManager={alertsManager}
          onOpenAlertModal={() => handleAddAlert(lastRef.current?.close)}
          chartColors={chartColors}
          onApplyStyles={applyStyles}
          onApplyPreset={applyPreset}
          onResetStyles={resetDefault}
          fullscreen={fullscreen}
          onToggleFullscreen={() => setFullscreen((f) => !f)}
          isBacktest={false}
          onOpenTrade={() => {
            setFullscreen(false);
            onOpenTrade?.();
          }}
          currentPrice={lastRef.current?.close}
          tvSettings={tvSettings}
          onUpdateTvSettings={setTvSettings}
          layoutManager={layoutManager}
          orderflowManager={orderflow}
          className="pl-24 sm:pl-28"
        />

        <div className="flex flex-1 min-h-0 w-full overflow-hidden">
          <TradingViewSidebar
            chartRef={activeChartRef}
            overlayManager={unifiedOverlayManager}
            activeIndicators={activeIndicators}
            setActiveIndicators={setActiveIndicators}
            panesRef={panesRef}
          />
          <div
            className={`relative flex-1 min-h-0 w-full overflow-hidden ${showGrid ? 'grid gap-[2px] bg-border/80' : 'flex'}`}
            style={showGrid ? {
              gridTemplateColumns: layoutTemplate.gridCols,
              gridTemplateRows: layoutTemplate.gridRows,
            } : undefined}
          >
          <div
            onMouseDown={() => isMulti && setActivePaneIdx(0)}
            onTouchStart={() => isMulti && setActivePaneIdx(0)}
            className={`relative flex-1 min-h-0 min-w-0 w-full h-full rounded-none border-0 overflow-hidden transition-colors ${
              !showPane0 ? 'hidden' : ''
            } ${
              isMulti && maximizedPaneIdx === null
                ? (activePaneIdx === 0 ? 'ring-2 ring-inset ring-primary/80 z-10' : 'ring-1 ring-inset ring-border/70')
                : ''
            }`}
            style={{
              backgroundColor: chartColors?.bgColor || '#ffffff',
              ...(showGrid && layoutTemplate.cells?.[0]
                ? { gridColumn: layoutTemplate.cells[0].col, gridRow: layoutTemplate.cells[0].row }
                : {}),
            }}
            data-chart-container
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
            <TradingViewStatusLine
              symbolName={symbolName || symbol}
              timeframe={timeframe}
              currentCandle={liveCandle || lastRef.current}
              digits={digits}
              onBuy={() => onOpenTrade?.()}
              onSell={() => onOpenTrade?.()}
              onOpenSymbolPicker={() => handlePaneRequestSymbol(0)}
              showBuySell={tvSettings.statusBuySellButtons !== false}
            />
          <ChartStyleSettingsModal
            open={styleModalOpen}
            onClose={() => setStyleModalOpen(false)}
            styles={chartColors}
            onApplyStyles={applyStyles}
            onApplyPreset={applyPreset}
            onReset={resetDefault}
          />

          {/* Barre d'action contextuelle au clic sur un outil de dessin (Paramètres couleur/épaisseur/style & Suppression) */}
          {overlayManager?.selectedOverlay && (
            <SelectedOverlayBar
              overlay={overlayManager.selectedOverlay}
              chartRef={chartRef}
              onDelete={overlayManager.deleteSelected}
              onDeselect={() => overlayManager.setSelectedOverlay(null)}
              onCreateLimitOrder={({ side, entryPrice: ep, tpPrice: tp, slPrice: sl }) => {
                toast.success(`${side === 'buy_limit' ? 'Buy Limit' : 'Sell Limit'} @ ${Number(ep).toFixed(digits)} | SL ${Number(sl).toFixed(digits)} | TP ${Number(tp).toFixed(digits)}`);
                onOpenTrade?.();
              }}
              onAddAlert={(price) => handleAddAlert(price)}
            />
          )}

          <div
            ref={containerRef}
            className="w-full h-full cursor-crosshair"
            style={{ width: '100%', height: '100%', minHeight: '140px', touchAction: 'none', overscrollBehavior: 'contain' }}
            onContextMenu={handleContextMenu}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onTouchStart={handleTouch}
            onTouchMove={handleTouch}
          />
          <ChartHoverNavBar chartRef={chartRef} containerRef={containerRef} />
          <ChartWatermark bgColor={chartColors?.bgColor} />
          {loading && !hasLoadedOnceRef.current && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/60 z-30">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          )}
          {loading && hasLoadedOnceRef.current && (
            <div className="absolute top-12 right-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-card/90 backdrop-blur px-2.5 py-1 text-[11px] font-medium text-foreground shadow-sm pointer-events-none">
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
              <span>{timeframe}…</span>
            </div>
          )}
          {error && !loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-xs z-30 p-4 text-center">
              <p className="text-sm font-medium text-destructive mb-3">{error}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setError(null);
                  setLoading(true);
                  if (typeof loadRef.current === 'function') {
                    loadRef.current(false, 2);
                  }
                }}
                className="gap-2 text-xs"
              >
                {isEnglish ? 'Retry' : 'Réessayer'}
              </Button>
            </div>
          )}

          {/* Bouton '+' TradingView sur l'axe des prix (pour souris et écrans tactiles) */}
          {hoverAxis.visible && hoverAxis.price != null && (
            <div
              className="absolute right-0 z-30 flex items-center pointer-events-auto select-none"
              style={{
                top: `${Math.max(10, Math.min(hoverAxis.y - 12, (containerRef.current?.clientHeight || 400) - 30))}px`,
              }}
            >
              {/* Ligne pointillée fine vers l'axe */}
              <div className="hidden sm:block absolute right-7 w-20 border-b border-dashed border-amber-400/50 pointer-events-none" />
              {/* Bouton '+' TradingView style */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAddAlert(hoverAxis.price);
                }}
                title={isEnglish ? `Add alert at ${hoverAxis.formattedPrice}` : `Ajouter une alerte à ${hoverAxis.formattedPrice}`}
                className="flex items-center justify-center w-6 h-6 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 font-bold rounded-l shadow-md transition-all hover:w-7"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
              </button>
            </div>
          )}

          {/* Raccourci rapide '+' alerte pour écrans tactiles mobiles */}
          <button
            type="button"
            onClick={() => handleAddAlert(lastRef.current?.close)}
            className="sm:hidden absolute bottom-3 right-3 z-20 flex items-center gap-1 px-2.5 py-1 bg-amber-500/90 text-slate-950 text-[11px] font-bold rounded-full shadow-lg active:scale-95 backdrop-blur-xs"
            title={isEnglish ? 'Add Price Alert' : 'Ajouter une alerte'}
          >
            <Plus className="w-3.5 h-3.5 stroke-[3]" />
            <span>{isEnglish ? 'Alert' : 'Alerte'}</span>
          </button>

          {/* Menu contextuel TradingView complet au clic droit */}
          <ChartContextMenu
            menu={contextMenu}
            onClose={() => setContextMenu((prev) => ({ ...prev, visible: false }))}
            chartRef={chartRef}
            overlayManager={overlayManager}
            currentPrice={lastRef.current?.close}
            onAddAlert={(price) => handleAddAlert(price)}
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
            candles={chartRef.current?.getDataList?.() || []}
            symbol={symbolName || symbol}
            digits={digits}
            isEnglish={isEnglish}
          />

          <ChartQuickOrderModal
            open={quickOrderModal.open}
            onClose={() => setQuickOrderModal({ open: false, price: null })}
            symbol={symbolName || symbol}
            initialPrice={quickOrderModal.price}
            currentPrice={lastRef.current?.close}
            digits={digits}
            onSubmitOrder={handleSubmitQuickOrderModal}
            isEnglish={isEnglish}
          />

          {/* Modal de création d'alerte TradingView / MT5 */}
          <CreatePriceAlertDialog
            open={alertModalOpen}
            onClose={() => setAlertModalOpen(false)}
            targetPrice={alertTargetPrice}
            initialPrice={alertTargetPrice}
            symbol={symbolName || symbol}
            currentPrice={lastRef.current?.close ? Number(lastRef.current.close).toFixed(digits) : ''}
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
          const paneCfg = activeLayout.panes?.[pIdx] || { symbol: 'GBPJPY', timeframe };
          return (
            <MultiChartPane
              key={`demo-pane-${pIdx}`}
              paneIndex={pIdx}
              mode="demo"
              symbol={paneCfg.symbol}
              timeframe={paneCfg.timeframe || timeframe}
              symbols={symbols}
              chartColors={chartColors}
              liveQuote={allQuotes?.[paneCfg.symbol] || null}
              isActive={activePaneIdx === pIdx}
              isMaximized={maximizedPaneIdx === pIdx}
              compact={layoutTemplate.count >= 6}
              onActivate={setActivePaneIdx}
              onToggleMaximize={toggleMaximizePane}
              onRequestChangeSymbol={handlePaneRequestSymbol}
              onChangeTimeframe={handlePaneChangeTimeframe}
              onRegisterController={registerPaneController}
              onAddAlert={(price) => handleAddAlert(price)}
              onOpenTrade={() => {
                setFullscreen(false);
                onOpenTrade?.();
              }}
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
            currentPrice={orderbookPrice}
            digits={digits}
            pendingOrders={orders}
            onClose={() => orderflow.toggleTool('orderbook')}
            onOpenGuide={orderflow.openGuide}
          />
        </div>
          <TradingViewRightBar
            symbols={symbols}
            symbol={activeNavbarSymbol}
            onSelectSymbol={handleNavbarSelectSymbol}
            alertsManager={alertsManager}
            onOpenAlertModal={() => handleAddAlert(lastRef.current?.close)}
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

function TimeframeDropdown({ timeframe, onSelectTimeframe, isEnglish = false }) {
  const [open, setOpen] = useState(false);
  return (
    <Dropdown
      open={open}
      setOpen={setOpen}
      width="w-52"
      trigger={
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-2.5 text-xs gap-1.5 font-semibold bg-card hover:bg-muted"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          title={isEnglish ? 'Timeframe' : 'Unité de temps'}
        >
          <span className="text-muted-foreground text-[11px] font-normal">TF:</span>
          <span>{timeframe}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </Button>
      }
    >
      <div className="p-1.5 grid grid-cols-4 gap-1">
        {DEMO_TIMEFRAMES.map((tf) => (
          <Button
            key={tf}
            size="sm"
            variant={tf === timeframe ? 'default' : 'ghost'}
            className="h-7 px-2 text-xs font-semibold"
            onClick={(e) => {
              e.stopPropagation();
              onSelectTimeframe(tf);
              setOpen(false);
            }}
          >
            {tf}
          </Button>
        ))}
      </div>
    </Dropdown>
  );
}
