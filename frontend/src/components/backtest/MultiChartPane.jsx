import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { init, dispose } from 'klinecharts';
import { Loader2, Maximize2, Minimize2, ChevronDown, Clock } from 'lucide-react';
import api from '../../lib/api';
import { demoApi } from '../../lib/demoApi';
import {
  buildPanesForTemplate,
  deleteSavedLayoutById,
  getLayoutTemplate,
  loadActiveLayout,
  loadSavedLayouts,
  saveActiveLayout,
  upsertSavedLayout,
} from '../../lib/chartLayouts';
import {
  buildKLineStyles,
  ChartHoverNavBar,
  ChartWatermark,
  configureMT4Chart,
  detectPriceDigits,
  ensureCustomOverlaysAndIndicators,
  resetPriceY,
  SelectedOverlayBar,
  setChartCandlesData,
  setChartLatestPrice,
  useCandleCountdown,
  useChartOverlayManager,
} from './chartShared';

/**
 * Hook partagé de gestion du Multi-Chart Layout ("My Layout") pour Trading Démo et Backtesting.
 * Coordonne les outils de dessin, la barre latérale, les raccourcis et la capture sur TOUS les graphiques de la grille.
 */
export function useMultiChartLayout({
  mode = 'demo',
  symbol,
  symbolName,
  timeframe,
  symbols = [],
  onSelectSymbol,
  onSelectTimeframe,
  chartRef,
  containerRef,
  primaryOverlayManager = null,
}) {
  const [activeLayout, setActiveLayout] = useState(() =>
    loadActiveLayout(mode, symbol || (mode === 'backtest' ? 'frxEURUSD' : 'EURUSD'), timeframe || 'H1')
  );
  const [savedLayouts, setSavedLayouts] = useState(() => loadSavedLayouts(mode, activeLayout));
  const [activePaneIdx, setActivePaneIdx] = useState(0);
  const [maximizedPaneIdx, setMaximizedPaneIdx] = useState(null);
  const [syncedViewport, setSyncedViewport] = useState(null);
  const [, setRegistryTick] = useState(0);

  // Registre en direct des contrôleurs de chaque panneau (paneIndex -> { chartRef, containerRef, overlayManager })
  const paneControllersRef = useRef(new Map());
  const primaryOmRef = useRef(primaryOverlayManager);
  primaryOmRef.current = primaryOverlayManager;

  // Toujours maintenir le panneau 0 à jour dans le registre
  paneControllersRef.current.set(0, {
    chartRef,
    containerRef,
    overlayManager: primaryOverlayManager,
  });

  const registerPaneController = useCallback((paneIdx, controller) => {
    if (controller) {
      paneControllersRef.current.set(paneIdx, controller);
    } else {
      paneControllersRef.current.delete(paneIdx);
    }
    setRegistryTick((t) => (t + 1) % 100000);
  }, []);

  const template = useMemo(() => getLayoutTemplate(activeLayout?.templateId || '1x1'), [activeLayout?.templateId]);
  const isMulti = template.count > 1;

  // Synchroniser le panneau 0 avec les props symbol/timeframe du parent
  useEffect(() => {
    setActiveLayout((prev) => {
      const p0 = prev.panes?.[0];
      if (p0?.symbol === symbol && p0?.timeframe === timeframe) return prev;
      const nextPanes = [...(prev.panes || [])];
      nextPanes[0] = { symbol: symbol || p0?.symbol, timeframe: timeframe || p0?.timeframe || 'H1' };
      const next = { ...prev, panes: nextPanes };
      saveActiveLayout(mode, next);
      return next;
    });
  }, [symbol, timeframe, mode]);

  // Redimensionner automatiquement le graphique principal quand le layout ou le mode maximisé change
  useEffect(() => {
    const el = containerRef?.current;
    const triggerResize = () => {
      try { chartRef?.current?.resize?.(); } catch (_) {}
    };
    const t1 = setTimeout(triggerResize, 30);
    const t2 = setTimeout(triggerResize, 160);
    let ro = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(triggerResize);
      ro.observe(el);
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      try { ro?.disconnect(); } catch (_) {}
    };
  }, [template.id, maximizedPaneIdx, chartRef, containerRef]);

  // Sync Date range (barSpace) depuis le graphique principal
  useEffect(() => {
    const chart = chartRef?.current;
    if (!chart || !activeLayout?.sync?.dateRange) return;
    const unsub = chart.subscribeAction?.('onZoom', () => {
      try {
        setSyncedViewport({ source: 0, barSpace: chart.getBarSpace?.(), ts: Date.now() });
      } catch (_) {}
    });
    return () => { try { unsub?.(); } catch (_) {} };
  }, [chartRef, activeLayout?.sync?.dateRange, template.id]);

  // Appliquer le barSpace synchronisé sur le graphique principal si un panneau secondaire a zoomé
  useEffect(() => {
    if (!activeLayout?.sync?.dateRange || !syncedViewport || syncedViewport.source === 0) return;
    if (chartRef?.current && Number.isFinite(Number(syncedViewport.barSpace))) {
      try { chartRef.current.setBarSpace?.(Number(syncedViewport.barSpace)); } catch (_) {}
    }
  }, [activeLayout?.sync?.dateRange, syncedViewport, chartRef]);

  const selectTemplate = useCallback((templateId) => {
    setMaximizedPaneIdx(null);
    setActivePaneIdx(0);
    setActiveLayout((prev) => {
      const nextPanes = buildPanesForTemplate(templateId, prev.panes || [], symbol, timeframe, mode, symbols);
      const next = { ...prev, templateId, panes: nextPanes, updatedAt: Date.now() };
      saveActiveLayout(mode, next);
      return next;
    });
  }, [mode, symbol, timeframe, symbols]);

  const updateSync = useCallback((key, value) => {
    setActiveLayout((prev) => {
      const nextSync = { ...(prev.sync || {}), [key]: Boolean(value) };
      let nextPanes = prev.panes || [];
      if (key === 'symbol' && value) {
        const refSym = nextPanes[activePaneIdx]?.symbol || symbol;
        nextPanes = nextPanes.map((p) => ({ ...p, symbol: refSym }));
        if (refSym && refSym !== symbol) onSelectSymbol?.(refSym);
      }
      if (key === 'interval' && value) {
        const refTf = nextPanes[activePaneIdx]?.timeframe || timeframe;
        nextPanes = nextPanes.map((p) => ({ ...p, timeframe: refTf }));
        if (refTf && refTf !== timeframe) onSelectTimeframe?.(refTf);
      }
      const next = { ...prev, sync: nextSync, panes: nextPanes, updatedAt: Date.now() };
      saveActiveLayout(mode, next);
      return next;
    });
  }, [mode, activePaneIdx, symbol, timeframe, onSelectSymbol, onSelectTimeframe]);

  const saveLayout = useCallback(() => {
    const { savedLayout, list } = upsertSavedLayout(mode, activeLayout);
    setActiveLayout(savedLayout);
    setSavedLayouts(list);
    return savedLayout;
  }, [mode, activeLayout]);

  const saveLayoutAs = useCallback((newName) => {
    const copy = {
      ...activeLayout,
      id: `layout_${Date.now()}`,
      name: newName,
      updatedAt: Date.now(),
    };
    const { savedLayout, list } = upsertSavedLayout(mode, copy);
    setActiveLayout(savedLayout);
    setSavedLayouts(list);
    return savedLayout;
  }, [mode, activeLayout]);

  const loadLayout = useCallback((target) => {
    if (!target) return;
    setMaximizedPaneIdx(null);
    setActivePaneIdx(0);
    const tpl = getLayoutTemplate(target.templateId || '1x1');
    const targetP0 = target.panes?.[0];
    const nextPanes = buildPanesForTemplate(
      tpl.id,
      target.panes || [],
      targetP0?.symbol || symbol,
      targetP0?.timeframe || timeframe,
      mode,
      symbols
    );
    const loaded = {
      ...target,
      templateId: tpl.id,
      panes: nextPanes,
      sync: { symbol: false, interval: false, dateRange: false, ...(target.sync || {}) },
    };
    setActiveLayout(loaded);
    saveActiveLayout(mode, loaded);
    if (nextPanes[0]?.symbol) onSelectSymbol?.(nextPanes[0].symbol);
    if (nextPanes[0]?.timeframe) onSelectTimeframe?.(nextPanes[0].timeframe);
  }, [mode, symbol, timeframe, symbols, onSelectSymbol, onSelectTimeframe]);

  const deleteLayout = useCallback((id) => {
    const next = deleteSavedLayoutById(mode, id);
    setSavedLayouts(next);
  }, [mode]);

  const handleNavbarSelectSymbol = useCallback((nextSym) => {
    if (!nextSym) return;
    if (activeLayout.sync?.symbol) {
      onSelectSymbol?.(nextSym);
      setActiveLayout((prev) => {
        const next = { ...prev, panes: (prev.panes || []).map((p) => ({ ...p, symbol: nextSym })) };
        saveActiveLayout(mode, next);
        return next;
      });
      return;
    }
    if (isMulti && activePaneIdx > 0 && activePaneIdx < template.count) {
      setActiveLayout((prev) => {
        const nextPanes = [...(prev.panes || [])];
        nextPanes[activePaneIdx] = { ...(nextPanes[activePaneIdx] || { timeframe }), symbol: nextSym };
        const next = { ...prev, panes: nextPanes };
        saveActiveLayout(mode, next);
        return next;
      });
      return;
    }
    onSelectSymbol?.(nextSym);
  }, [activeLayout.sync?.symbol, isMulti, activePaneIdx, template.count, mode, timeframe, onSelectSymbol]);

  const handleNavbarSelectTimeframe = useCallback((nextTf) => {
    if (!nextTf) return;
    if (activeLayout.sync?.interval) {
      onSelectTimeframe?.(nextTf);
      setActiveLayout((prev) => {
        const next = { ...prev, panes: (prev.panes || []).map((p) => ({ ...p, timeframe: nextTf })) };
        saveActiveLayout(mode, next);
        return next;
      });
      return;
    }
    if (isMulti && activePaneIdx > 0 && activePaneIdx < template.count) {
      setActiveLayout((prev) => {
        const nextPanes = [...(prev.panes || [])];
        nextPanes[activePaneIdx] = { ...(nextPanes[activePaneIdx] || { symbol }), timeframe: nextTf };
        const next = { ...prev, panes: nextPanes };
        saveActiveLayout(mode, next);
        return next;
      });
      return;
    }
    onSelectTimeframe?.(nextTf);
  }, [activeLayout.sync?.interval, isMulti, activePaneIdx, template.count, mode, symbol, onSelectTimeframe]);

  const handlePaneChangeTimeframe = useCallback((paneIdx, nextTf) => {
    if (activeLayout.sync?.interval) {
      onSelectTimeframe?.(nextTf);
      setActiveLayout((prev) => {
        const next = { ...prev, panes: (prev.panes || []).map((p) => ({ ...p, timeframe: nextTf })) };
        saveActiveLayout(mode, next);
        return next;
      });
      return;
    }
    if (paneIdx === 0) {
      onSelectTimeframe?.(nextTf);
      return;
    }
    setActiveLayout((prev) => {
      const nextPanes = [...(prev.panes || [])];
      nextPanes[paneIdx] = { ...(nextPanes[paneIdx] || { symbol }), timeframe: nextTf };
      const next = { ...prev, panes: nextPanes };
      saveActiveLayout(mode, next);
      return next;
    });
  }, [activeLayout.sync?.interval, mode, symbol, onSelectTimeframe]);

  const handlePaneRequestSymbol = useCallback((paneIdx) => {
    setActivePaneIdx(paneIdx);
    window.dispatchEvent(new CustomEvent('lfx-open-symbol-picker'));
  }, []);

  const toggleMaximizePane = useCallback((paneIdx) => {
    setMaximizedPaneIdx((curr) => (curr === paneIdx ? null : paneIdx));
  }, []);

  const activePane = (isMulti && activePaneIdx > 0 && activeLayout.panes?.[activePaneIdx])
    ? activeLayout.panes[activePaneIdx]
    : { symbol, timeframe };

  const activeNavbarSymbol = activePane?.symbol || symbol;
  const activeNavbarTimeframe = activePane?.timeframe || timeframe;
  const activeNavbarSymbolName = (isMulti && activePaneIdx > 0)
    ? formatSymLabel(activeNavbarSymbol, symbols)
    : (symbolName || formatSymLabel(symbol, symbols));

  const layoutManager = useMemo(() => ({
    activeLayout,
    savedLayouts,
    selectTemplate,
    updateSync,
    saveLayout,
    saveLayoutAs,
    loadLayout,
    deleteLayout,
  }), [activeLayout, savedLayouts, selectTemplate, updateSync, saveLayout, saveLayoutAs, loadLayout, deleteLayout]);

  // Ref dynamique pointant toujours vers le graphique / conteneur du panneau actuellement actif (ou maximisé)
  const effectiveIdx = maximizedPaneIdx != null ? maximizedPaneIdx : activePaneIdx;
  const effectiveIdxRef = useRef(effectiveIdx);
  effectiveIdxRef.current = effectiveIdx;

  const activeChartRef = useMemo(() => ({
    get current() {
      const ctrl = paneControllersRef.current.get(effectiveIdxRef.current) || paneControllersRef.current.get(0);
      return ctrl?.chartRef?.current || chartRef?.current || null;
    },
  }), [chartRef]);

  const activeContainerRef = useMemo(() => ({
    get current() {
      const ctrl = paneControllersRef.current.get(effectiveIdxRef.current) || paneControllersRef.current.get(0);
      return ctrl?.containerRef?.current || containerRef?.current || null;
    },
  }), [containerRef]);

  // Gestionnaire d'outils unifié multi-graphiques :
  // - Sélectionner un outil l'arme sur TOUS les graphiques visibles : dès que l'utilisateur clique sur le graphique de son choix,
  //   l'outil se trace dessus et se désarme automatiquement sur les autres.
  // - Aimant, Gomme, Verrouillage, Masquage, Continuer à dessiner se synchronisent sur tous les graphiques.
  // - Annuler / Rétablir / Supprimer / Liste d'objets agissent sur le graphique actif.
  const activeCtrl = paneControllersRef.current.get(effectiveIdx) || paneControllersRef.current.get(0);
  const activeOm = activeCtrl?.overlayManager || primaryOverlayManager;

  const unifiedOverlayManager = useMemo(() => {
    const getAllManagers = () => {
      const list = [];
      paneControllersRef.current.forEach((ctrl, idx) => {
        if (idx < template.count && ctrl?.overlayManager) {
          list.push(ctrl.overlayManager);
        }
      });
      if (!list.length && primaryOmRef.current) list.push(primaryOmRef.current);
      return list;
    };
    const getActiveManager = () => {
      const ctrl = paneControllersRef.current.get(effectiveIdxRef.current) || paneControllersRef.current.get(0);
      return ctrl?.overlayManager || primaryOmRef.current;
    };

    return {
      selectedOverlay: activeOm?.selectedOverlay || primaryOverlayManager?.selectedOverlay || null,
      setSelectedOverlay: (ov) => {
        if (!ov) {
          getAllManagers().forEach((m) => m.setSelectedOverlay?.(null));
        } else {
          getActiveManager()?.setSelectedOverlay?.(ov);
        }
      },
      createDrawing: (name, extra = {}) => {
        const managers = getAllManagers();
        let firstId = null;
        managers.forEach((m) => {
          try {
            const id = m.createDrawing?.(name, extra);
            if (!firstId && id) firstId = id;
          } catch (_) {}
        });
        return firstId;
      },
      cancelPendingDrawing: () => {
        getAllManagers().forEach((m) => {
          try { m.cancelPendingDrawing?.(); } catch (_) {}
        });
      },
      deleteOverlay: (target) => {
        getAllManagers().forEach((m) => {
          try { m.deleteOverlay?.(target); } catch (_) {}
        });
      },
      deleteSelected: () => {
        getAllManagers().forEach((m) => {
          if (m.selectedOverlay) {
            try { m.deleteSelected?.(); } catch (_) {}
          }
        });
      },
      deleteAllDrawings: () => {
        getActiveManager()?.deleteAllDrawings?.();
      },
      saveDrawings: () => {
        getAllManagers().forEach((m) => {
          try { m.saveDrawings?.(); } catch (_) {}
        });
      },
      restoreDrawings: (opts) => {
        getAllManagers().forEach((m) => {
          try { m.restoreDrawings?.(opts); } catch (_) {}
        });
      },
      undoDrawing: () => Boolean(getActiveManager()?.undoDrawing?.()),
      redoDrawing: () => Boolean(getActiveManager()?.redoDrawing?.()),
      listDrawings: () => getActiveManager()?.listDrawings?.() || [],
      pasteCopiedOverlay: (pt) => Boolean(getActiveManager()?.pasteCopiedOverlay?.(pt)),
      canUndo: Boolean(activeOm?.canUndo),
      canRedo: Boolean(activeOm?.canRedo),
      magnetMode: primaryOverlayManager?.magnetMode || 'off',
      setMagnetMode: (modeVal) => {
        getAllManagers().forEach((m) => m.setMagnetMode?.(modeVal));
      },
      keepDrawing: Boolean(primaryOverlayManager?.keepDrawing),
      setKeepDrawing: (val) => {
        getAllManagers().forEach((m) => m.setKeepDrawing?.(val));
      },
      eraserMode: Boolean(primaryOverlayManager?.eraserMode),
      setEraserMode: (val) => {
        getAllManagers().forEach((m) => m.setEraserMode?.(val));
      },
      drawingsLocked: Boolean(primaryOverlayManager?.drawingsLocked),
      setDrawingsLocked: (val) => {
        getAllManagers().forEach((m) => m.setDrawingsLocked?.(val));
      },
      drawingsHidden: Boolean(primaryOverlayManager?.drawingsHidden),
      setDrawingsVisible: (val) => {
        getAllManagers().forEach((m) => m.setDrawingsVisible?.(val));
      },
      drawingCount: activeOm?.drawingCount || 0,
    };
  }, [activeOm, primaryOverlayManager, template.count]);

  return {
    activeLayout,
    template,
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
  };
}

const PANE_TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4', 'H6', 'H8', 'D1', 'W1', 'MN', '3M'];

function getTimeframeMs(tf) {
  if (!tf) return 3600000;
  if (tf === '3M') return 90 * 86400 * 1000;
  if (tf.startsWith('M') && tf !== 'MN') return (parseInt(tf.slice(1), 10) || 1) * 60000;
  if (tf.startsWith('H')) return (parseInt(tf.slice(1), 10) || 1) * 3600000;
  if (tf === 'D1') return 86400000;
  if (tf === 'W1') return 7 * 86400000;
  if (tf === 'MN') return 30 * 86400000;
  return 3600000;
}

function getBucketMs(rawMs, tf) {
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
    const q = Math.floor(d.getUTCMonth() / 3) * 3;
    return Date.UTC(d.getUTCFullYear(), q, 1);
  }
  const ms = getTimeframeMs(tf);
  return Math.floor(rawMs / ms) * ms;
}

function formatSymLabel(symbol, symbolsList = []) {
  const norm = (v) => String(v || '').replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
  const match = (symbolsList || []).find((s) => norm(s?.symbol) === norm(symbol));
  if (match?.name) return match.name;
  const bare = String(symbol || 'EURUSD').replace(/^(frx|cry)/i, '');
  if (bare.length === 6 && /^[A-Z]{6}$/i.test(bare)) return `${bare.slice(0, 3)} / ${bare.slice(3)}`;
  return bare;
}

/**
 * Panneau graphique secondaire autonome pour les grilles multi-graphiques (My Layout : 2 à 16 graphiques).
 * Fonctionne en temps réel sur Trading Démo et en historique sur Backtesting.
 */
export default function MultiChartPane({
  paneIndex,
  mode = 'demo', // 'demo' | 'backtest'
  symbol,
  timeframe = 'H1',
  symbols = [],
  chartColors,
  liveQuote = null,
  isActive = false,
  isMaximized = false,
  compact = false,
  onActivate,
  onToggleMaximize,
  onRequestChangeSymbol,
  onChangeTimeframe,
  onRegisterController,
  onAddAlert,
  onOpenTrade,
  syncDateRange = false,
  syncedViewport = null,
  onViewportBroadcast,
  style = {},
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const lastCandleRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [digits, setDigits] = useState(5);
  const [latestBar, setLatestBar] = useState(null);
  const [tfOpen, setTfOpen] = useState(false);

  const displayName = useMemo(() => formatSymLabel(symbol, symbols), [symbol, symbols]);
  const { formatted: paneCountdown } = useCandleCountdown(timeframe);

  const overlayManager = useChartOverlayManager(chartRef, containerRef, {
    symbol: symbol || `PANE_${paneIndex}`,
    timeframe,
  });
  const restoreRef = useRef(overlayManager.restoreDrawings);
  restoreRef.current = overlayManager.restoreDrawings;

  // Enregistrer ce panneau dans le registre multi-graphiques pour que TOUS les outils de la sidebar fonctionnent dessus
  useEffect(() => {
    onRegisterController?.(paneIndex, {
      chartRef,
      containerRef,
      overlayManager,
    });
  }, [paneIndex, overlayManager, onRegisterController]);

  useEffect(() => {
    return () => {
      onRegisterController?.(paneIndex, null);
    };
  }, [paneIndex, onRegisterController]);

  // Initialisation KLineCharts + ResizeObserver automatique quand la grille change
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    ensureCustomOverlaysAndIndicators();
    const chart = init(el);
    chart.setStyles(buildKLineStyles(chartColors));
    chart.setBarSpace?.(compact ? 6 : 8);
    const unbindMT4 = configureMT4Chart(chart);
    chartRef.current = chart;

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          try { chartRef.current?.resize?.(); } catch (_) {}
        })
      : null;
    if (ro) ro.observe(el);

    const unsubZoom = chart.subscribeAction?.('onZoom', () => {
      if (syncDateRange && onViewportBroadcast) {
        try {
          onViewportBroadcast({ source: paneIndex, barSpace: chart.getBarSpace?.() });
        } catch (_) {}
      }
    });

    return () => {
      try { ro?.disconnect(); } catch (_) {}
      try { unsubZoom?.(); } catch (_) {}
      unbindMT4?.();
      dispose(el);
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Synchroniser les styles visuels (couleurs bougies / fond) avec le graphique principal
  useEffect(() => {
    if (chartRef.current && chartColors) {
      try {
        chartRef.current.setStyles(buildKLineStyles(chartColors));
      } catch (_) {}
    }
  }, [chartColors]);

  // Synchronisation Date Range / barSpace si "Sync in layout -> Date range" est activé
  useEffect(() => {
    if (!syncDateRange || !syncedViewport || syncedViewport.source === paneIndex) return;
    if (chartRef.current && Number.isFinite(Number(syncedViewport.barSpace))) {
      try {
        chartRef.current.setBarSpace?.(Number(syncedViewport.barSpace));
      } catch (_) {}
    }
  }, [syncDateRange, syncedViewport, paneIndex]);

  // Chargement des bougies selon le mode (demo vs backtest)
  useEffect(() => {
    if (!symbol || !timeframe) return;
    let cancelled = false;
    setLoading(true);

    const loadCandles = async () => {
      try {
        let raw = [];
        if (mode === 'backtest') {
          const endDate = new Date();
          const startDate = new Date(endDate.getTime() - 90 * 86400 * 1000);
          const toIso = (d) => d.toISOString().slice(0, 10);
          const res = await api.get('/backtests/candles', {
            params: {
              provider: 'deriv',
              symbol,
              timeframe,
              start_date: toIso(startDate),
              end_date: toIso(endDate),
              count: 600,
            },
          });
          raw = res.data?.candles || [];
        } else {
          const res = await demoApi.candles(symbol, timeframe, 600);
          raw = res?.candles || [];
        }

        if (cancelled || !chartRef.current) return;

        const byBucket = new Map();
        for (const c of raw) {
          const rawMs = c.time != null ? c.time * 1000 : Number(c.timestamp);
          const bucket = getBucketMs(rawMs, timeframe);
          const open = Number(c.open);
          const high = Number(c.high);
          const low = Number(c.low);
          const close = Number(c.close);
          const volume = Number(c.volume || 0);
          if (Number.isFinite(bucket) && Number.isFinite(open) && open > 0 && close > 0 && high >= low) {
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
        if (kline.length > 0) {
          const d = detectPriceDigits(kline);
          setDigits(d);
          chartRef.current.setPriceVolumePrecision?.(d, 0);
          chartRef.current._lfxDataSymbol = symbol;
          chartRef.current.applyNewData(kline, true);
          resetPriceY(chartRef.current);
          chartRef.current.setBarSpace?.(compact ? 6 : 8);
          chartRef.current.scrollToRealTime?.();
          const last = kline[kline.length - 1];
          lastCandleRef.current = last;
          setLatestBar(last);
          setChartCandlesData(symbol, kline);
          setChartLatestPrice(symbol, last.close);
          restoreRef.current?.({ forceRebuild: true });
          requestAnimationFrame(() => chartRef.current?.resize?.());
        }
      } catch (_) {
        // silencieux pour ne pas bloquer les autres graphiques
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadCandles();
    return () => { cancelled = true; };
  }, [symbol, timeframe, mode, compact]);

  // Mise à jour live en temps réel (mode Trading Démo)
  useEffect(() => {
    if (mode !== 'demo' || !liveQuote || !chartRef.current) return;
    const price = Number(liveQuote.mid ?? liveQuote.bid ?? liveQuote.price);
    if (!Number.isFinite(price) || price <= 0) return;
    const prev = lastCandleRef.current;
    if (!prev) return;
    const nowBucket = getBucketMs(Date.now(), timeframe);
    let updated;
    if (nowBucket > prev.timestamp) {
      updated = { timestamp: nowBucket, open: prev.close, high: Math.max(prev.close, price), low: Math.min(prev.close, price), close: price, volume: 0 };
    } else {
      updated = { ...prev, high: Math.max(prev.high, price), low: Math.min(prev.low, price), close: price };
    }
    lastCandleRef.current = updated;
    setLatestBar(updated);
    try {
      chartRef.current.updateData(updated);
    } catch (_) {}
  }, [liveQuote, mode, timeframe]);

  const change = latestBar ? (latestBar.close - latestBar.open) : 0;
  const changePct = latestBar && latestBar.open > 0 ? (change / latestBar.open) * 100 : 0;
  const isUp = change >= 0;

  return (
    <div
      data-chart-container
      onMouseDown={() => onActivate?.(paneIndex)}
      onTouchStart={() => onActivate?.(paneIndex)}
      style={{
        ...style,
        backgroundColor: chartColors?.bgColor || '#ffffff',
      }}
      className={`relative w-full h-full min-h-0 min-w-0 overflow-hidden select-none transition-shadow ${
        isActive
          ? 'ring-2 ring-inset ring-primary/80 z-10'
          : 'ring-1 ring-inset ring-border/70'
      }`}
    >
      {/* Barre d'action flottante TradingView pour personnaliser/supprimer tout outil posé sur ce graphique */}
      {overlayManager?.selectedOverlay && (
        <SelectedOverlayBar
          overlay={overlayManager.selectedOverlay}
          chartRef={chartRef}
          onDelete={overlayManager.deleteSelected}
          onDeselect={() => overlayManager.setSelectedOverlay(null)}
          onCreateLimitOrder={() => onOpenTrade?.()}
          onAddAlert={(price) => onAddAlert?.(price)}
        />
      )}
      {/* Barre d'état compacte façon TradingView sur chaque graphique secondaire */}
      <div className="pointer-events-none absolute left-1.5 top-1 z-20 flex flex-wrap items-center gap-1 max-w-[calc(100%-46px)]">
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1 rounded-md bg-background/85 backdrop-blur-xs px-1.5 py-0.5 text-[10px] sm:text-[11px] border border-border/40 shadow-xs">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onActivate?.(paneIndex);
              onRequestChangeSymbol?.(paneIndex);
            }}
            className="inline-flex items-center gap-0.5 font-bold text-foreground hover:text-primary cursor-pointer"
            title="Changer la paire de ce graphique"
          >
            <span className="truncate max-w-[140px]">{displayName}</span>
            <ChevronDown className="h-2.5 w-2.5 text-muted-foreground shrink-0" />
          </button>

          <span className="text-muted-foreground">·</span>

          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivate?.(paneIndex);
                setTfOpen((v) => !v);
              }}
              className="font-bold text-foreground hover:text-primary px-0.5 rounded cursor-pointer"
              title="Changer l'unité de temps de ce graphique"
            >
              {timeframe}
            </button>
            {tfOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-5 z-40 w-44 rounded-lg border bg-popover text-popover-foreground shadow-xl p-1 grid grid-cols-4 gap-0.5"
              >
                {PANE_TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => {
                      onChangeTimeframe?.(paneIndex, tf);
                      setTfOpen(false);
                    }}
                    className={`h-6 rounded text-[10px] font-semibold cursor-pointer ${
                      tf === timeframe ? 'bg-primary text-primary-foreground' : 'hover:bg-muted'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="inline-flex items-center gap-1 px-1 py-0.2 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold text-[9px]">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {mode === 'demo' ? 'Live' : 'Replay'}
          </span>

          {paneCountdown && (
            <span
              title={`Temps restant avant la clôture (${timeframe})`}
              className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-muted/70 font-mono text-[9px] font-bold text-foreground tabular-nums"
            >
              <Clock className="h-2.5 w-2.5 text-primary shrink-0" />
              <span>{paneCountdown}</span>
            </span>
          )}

          {!compact && latestBar && (
            <span className={`hidden sm:inline font-mono font-semibold text-[10px] tabular-nums ${isUp ? 'text-[#089981]' : 'text-[#f23645]'}`}>
              {isUp ? '+' : ''}{change.toFixed(digits)} ({isUp ? '+' : ''}{changePct.toFixed(2)}%)
            </span>
          )}
        </div>
      </div>

      {/* Bouton Agrandir / Restaurer ce graphique (coin haut droit, comme sur la capture) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onActivate?.(paneIndex);
          onToggleMaximize?.(paneIndex);
        }}
        title={isMaximized ? 'Revenir à la grille multi-graphiques' : 'Agrandir ce graphique'}
        className="absolute right-1.5 top-1 z-20 flex items-center justify-center h-6 w-6 rounded-md bg-background/85 hover:bg-muted border border-border/50 text-foreground shadow-xs cursor-pointer"
      >
        {isMaximized ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
      </button>

      {/* Canvas KLineCharts */}
      <div
        ref={containerRef}
        className="w-full h-full cursor-crosshair"
        style={{ width: '100%', height: '100%', touchAction: 'none', overscrollBehavior: 'contain' }}
      />

      {/* Boutons Zoom/Scroll au survol en bas + Logo LiveFX toujours visible (grille ET Fullscreen) */}
      <ChartHoverNavBar chartRef={chartRef} containerRef={containerRef} />
      <ChartWatermark bgColor={chartColors?.bgColor} compact={!isMaximized && compact} />

      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/55 z-30 pointer-events-none">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      )}
    </div>
  );
}
