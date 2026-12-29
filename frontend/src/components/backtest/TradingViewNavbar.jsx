import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search, Plus, ChevronDown, Bell, RotateCcw, Undo2, Redo2,
  Settings, Maximize2, Minimize2, Camera, Lightbulb, X, Check,
  BarChart2, TrendingUp, Calendar, Newspaper, Users, Layers,
  Copy, Edit3, Download, FolderOpen, FilePlus, Zap, Star,
  Sliders, Eye, Volume2, ArrowUpCircle, ArrowDownCircle, MoreHorizontal,
  Save, Trash2, Flame, Lock, HelpCircle, Crown,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import {
  MAIN_INDICATORS, SUB_INDICATORS, INDICATOR_LABELS,
  DRAW_TOOLS, DEFAULT_CHART_PRESETS, buildKLineStyles,
  saveStoredChartStyles, getStoredChartStyles,
} from './chartShared';
import { PRO_ORDERFLOW_TOOLS } from './OrderflowTools';
import { useLanguageStore } from '../../store/languageStore';
import {
  loadFavoriteMarkets,
  toggleFavoriteMarket,
  isFavoriteMarket,
  subscribeFavoriteMarkets,
} from '../../lib/favoriteMarkets';
import {
  CHART_LAYOUT_GROUPS,
  getLayoutTemplate,
  formatLayoutRelativeTime,
} from '../../lib/chartLayouts';
import { demoApi } from '../../lib/demoApi';

// Icône SVG précise de chaque grille multi-graphiques (1 à 16 graphiques)
function LayoutGridIcon({ template, size = 18 }) {
  const tpl = template || getLayoutTemplate('1x1');
  const pad = 1.5;
  const inner = 18 - pad * 2;
  const gap = tpl.count >= 10 ? 0.55 : tpl.count >= 6 ? 0.8 : 1.1;
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.25" className="shrink-0">
      <rect x={pad} y={pad} width={inner} height={inner} rx="1.6" />
      {(tpl.cells || []).map((cell, idx) => {
        if (tpl.count === 1) return null;
        const x = pad + cell.x * inner + gap * 0.35;
        const y = pad + cell.y * inner + gap * 0.35;
        const w = Math.max(0.8, cell.w * inner - gap * 0.7);
        const h = Math.max(0.8, cell.h * inner - gap * 0.7);
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={w}
            height={h}
            rx="0.4"
            strokeWidth={tpl.count >= 10 ? 0.75 : 1}
          />
        );
      })}
    </svg>
  );
}

// Liste des fournisseurs de marché affichés dans la recherche de symbole (style TradingView)
const SYMBOL_PROVIDERS = [
  { id: 'ICE', label: 'ICE', desc: 'ICE Data Services', badgeColor: '#1e3a8a' },
  { id: 'OANDA', label: 'OANDA', desc: 'OANDA Corporation', badgeColor: '#0f172a' },
  { id: 'FXCM', label: 'FXCM', desc: 'FXCM Markets', badgeColor: '#1d4ed8' },
  { id: 'FOREXCOM', label: 'FOREXCOM', desc: 'FOREX.com', badgeColor: '#16a34a' },
  { id: 'Pepperstone', label: 'Pepperstone', desc: 'Pepperstone Group', badgeColor: '#2563eb' },
  { id: 'IC', label: 'IC', desc: 'IC Markets', badgeColor: '#059669' },
  { id: 'Vantage', label: 'Vantage', desc: 'Vantage Markets', badgeColor: '#0f766e' },
  { id: 'Eightcap', label: 'Eightcap', desc: 'Eightcap Global', badgeColor: '#15803d' },
  { id: 'Fusion Markets', label: 'Fusion Markets', desc: 'Fusion Markets', badgeColor: '#7c3aed' },
];

// Types de bougies / graphiques (style TradingView)
export const TV_CHART_TYPES = [
  { key: 'ohlc', label: 'Bars', labelFr: 'Barres (OHLC)', klineType: 'ohlc' },
  { key: 'candle_solid', label: 'Candles', labelFr: 'Bougies', klineType: 'candle_solid' },
  { key: 'candle_stroke', label: 'Hollow candles', labelFr: 'Bougies creuses', klineType: 'candle_stroke' },
  { key: 'candle_up_stroke', label: 'Volume candles', labelFr: 'Bougies volume', klineType: 'candle_up_stroke' },
  { key: 'line', label: 'Line', labelFr: 'Ligne', klineType: 'area', lineOnly: true },
  { key: 'line_markers', label: 'Line with markers', labelFr: 'Ligne avec marqueurs', klineType: 'area', lineOnly: true },
  { key: 'step_line', label: 'Step line', labelFr: 'Ligne en escalier', klineType: 'area', lineOnly: true },
  { key: 'area', label: 'Area', labelFr: 'Zone (Area)', klineType: 'area' },
  { key: 'hlc_area', label: 'HLC area', labelFr: 'Zone HLC', klineType: 'area' },
  { key: 'baseline', label: 'Baseline', labelFr: 'Ligne de base', klineType: 'area' },
  { key: 'columns', label: 'Columns', labelFr: 'Colonnes', klineType: 'candle_solid' },
  { key: 'high_low', label: 'High-low', labelFr: 'Haut-Bas', klineType: 'ohlc' },
  { key: 'volume_footprint', label: 'Volume footprint', labelFr: 'Empreinte volume', klineType: 'candle_solid' },
  { key: 'tpo', label: 'Time price opportunity', labelFr: 'TPO (Market Profile)', klineType: 'candle_stroke' },
  { key: 'svp', label: 'Session volume profile', labelFr: 'Profil de volume', klineType: 'candle_solid' },
];

const RECENT_COMPARE_SYMBOLS = [
  { symbol: 'frxEURUSD', short: 'EURUSD', name: 'Euro / U.S. Dollar', category: 'FOREX', source: 'FXCM' },
  { symbol: 'frxGBPUSD', short: 'GBPUSD', name: 'British Pound / U.S. Dollar', category: 'FOREX', source: 'FXCM' },
  { symbol: 'frxUSDCAD', short: 'USDCAD', name: 'U.S. Dollar / Canadian Dollar', category: 'FOREX', source: 'FXCM' },
  { symbol: 'OTC_SPC', short: 'SPX', name: 'S&P 500', category: 'INDEX', source: 'SP' },
  { symbol: 'OTC_NDX', short: 'NDQ', name: 'US 100 Index', category: 'INDEX', source: 'TVC' },
  { symbol: 'OTC_DJI', short: 'DJI', name: 'Dow Jones Industrial Average', category: 'INDEX', source: 'DJ' },
  { symbol: 'frxXAUUSD', short: 'XAUUSD', name: 'Gold / U.S. Dollar', category: 'METAL', source: 'OANDA' },
  { symbol: 'cryBTCUSD', short: 'BTCUSD', name: 'Bitcoin / U.S. Dollar', category: 'CRYPTO', source: 'COINBASE' },
];

// Paramètres avancés TradingView persistés dans localStorage
const TV_SETTINGS_KEY = 'lfx_tv_chart_settings_v1';
export const DEFAULT_TV_SETTINGS = {
  // Symbol
  colorBarsPrevClose: false,
  showBody: true,
  showBorders: true,
  showWick: true,
  precision: 'Default',
  timezone: 'America/New_York',
  // Status line
  statusLogo: true,
  statusTitle: 'Name',
  statusOpenMarket: true,
  statusChartValues: true,
  statusBarChange: true,
  statusVolume: false,
  statusLastDayChange: false,
  statusBuySellButtons: false,
  statusBgOpacity: 85,
  // Scales and lines
  currencyAndUnit: 'Always visible',
  scaleModes: 'Visible on mouse over',
  lockPriceToBar: false,
  scalesPlacement: 'Auto',
  noOverlappingLabels: true,
  plusButton: true,
  countdownToBarClose: true,
  symbolLabelMode: 'Name, value, line',
  // Canvas
  bgMode: 'Solid',
  vertGridEnabled: true,
  horizGridEnabled: true,
  watermarkMode: 'Symbol',
  watermarkColor: 'rgba(148, 163, 184, 0.14)',
  scalesTextSize: 12,
  // Trading
  oneClickTrading: false,
  executionSound: false,
  executionSoundVol: 50,
  executionSoundName: 'Alarm Clock',
  onlyRejectionNotifs: false,
  showPositionsAndOrders: true,
  reversePositionBtn: true,
  // Alerts
  alertLines: true,
  alertLineColor: '#22c55e',
  onlyActiveAlerts: true,
  alertVolumeEnabled: true,
  alertVolume: 70,
  autoHideToasts: true,
  // Events
  showIdeas: false,
  showEconomicEvents: true,
  onlyFutureEvents: true,
  eventsBreaks: false,
  latestNews: true,
  newsNotification: false,
};

export function getStoredTvSettings() {
  try {
    const raw = localStorage.getItem(TV_SETTINGS_KEY);
    if (raw) return { ...DEFAULT_TV_SETTINGS, ...JSON.parse(raw) };
  } catch (_) {}
  return { ...DEFAULT_TV_SETTINGS };
}

export function saveStoredTvSettings(s) {
  try {
    localStorage.setItem(TV_SETTINGS_KEY, JSON.stringify(s));
  } catch (_) {}
}

// Helper: calculer RSI & Moyennes Mobiles simples à partir des bougies visibles pour le panneau Technicals
function computeTechnicalSummary(candles = []) {
  if (!Array.isArray(candles) || candles.length < 15) {
    return { rsi: 50, ma20: null, ma50: null, last: null, buyCount: 4, neutralCount: 4, sellCount: 4, verdict: 'Neutral' };
  }
  const closes = candles.map((c) => Number(c.close)).filter((n) => Number.isFinite(n));
  const last = closes[closes.length - 1];
  const sma = (n) => (closes.length >= n ? closes.slice(-n).reduce((a, b) => a + b, 0) / n : null);
  const ma10 = sma(10);
  const ma20 = sma(20);
  const ma50 = sma(50);
  const ma100 = sma(100);

  let gains = 0;
  let losses = 0;
  for (let i = closes.length - 14; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const rs = losses === 0 ? 100 : gains / losses;
  const rsi = 100 - 100 / (1 + rs);

  let buy = 0;
  let sell = 0;
  let neutral = 0;
  [ma10, ma20, ma50, ma100].forEach((m) => {
    if (m == null) return;
    if (last > m * 1.0005) buy++;
    else if (last < m * 0.9995) sell++;
    else neutral++;
  });
  if (rsi < 35) buy += 2;
  else if (rsi > 65) sell += 2;
  else neutral += 2;

  const verdict = buy > sell + 1 ? 'Strong Buy' : buy > sell ? 'Buy' : sell > buy + 1 ? 'Strong Sell' : sell > buy ? 'Sell' : 'Neutral';
  return { rsi, ma20, ma50, last, buyCount: buy, neutralCount: neutral, sellCount: sell, verdict };
}

export default function TradingViewNavbar({
  chartRef,
  containerRef,
  symbol,
  symbolName,
  symbols = [],
  onSelectSymbol,
  timeframe,
  timeframes = ['M1', 'M5', 'M15', 'M30', 'H1', 'H2', 'H4', 'H6', 'H8', 'D1', 'W1', 'MN', '3M'],
  onSelectTimeframe,
  activeIndicators = {},
  setActiveIndicators,
  panesRef,
  alertsManager,
  onOpenAlertModal,
  chartColors,
  onApplyStyles,
  onApplyPreset,
  onResetStyles,
  fullscreen,
  onToggleFullscreen,
  isBacktest = false,
  onReplay,
  onUndo,
  onRedo,
  canUndo = false,
  canRedo = false,
  onOpenTrade,
  replayControls = null,
  accountInfo = null,
  candles = [],
  currentPrice = null,
  tvSettings: externalTvSettings,
  onUpdateTvSettings,
  layoutManager = null,
  orderflowManager = null,
  className = '',
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';

  const [selectedSource, setSelectedSource] = useState('');
  const [chartTypeKey, setChartTypeKey] = useState('candle_solid');
  const [tvSettings, setTvSettings] = useState(() => externalTvSettings || getStoredTvSettings());

  // Modales & menus déroulants
  const [symbolModalOpen, setSymbolModalOpen] = useState(false);
  const [symbolQuery, setSymbolQuery] = useState('');
  const [symbolCatFilter, setSymbolCatFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('All sources');
  const [favoriteMarkets, setFavoriteMarkets] = useState(() => loadFavoriteMarkets(['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'R_75']));

  useEffect(() => subscribeFavoriteMarkets(setFavoriteMarkets), []);

  const handleToggleFavoriteMarket = (sym, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const { favorites: nextFavs, added } = toggleFavoriteMarket(sym, ['EURUSD', 'GBPUSD', 'XAUUSD', 'BTCUSD', 'R_75']);
    setFavoriteMarkets(nextFavs);
    demoApi.updateWatchlist(sym, added ? 'add' : 'remove').catch(() => {});
  };

  const [switchMenuOpen, setSwitchMenuOpen] = useState(false);
  const [analysisModal, setAnalysisModal] = useState(null); // 'technicals' | 'seasonals' | 'news' | 'community' | null

  const [compareModalOpen, setCompareModalOpen] = useState(false);
  const [compareQuery, setCompareQuery] = useState('');

  const [tfMenuOpen, setTfMenuOpen] = useState(false);
  const [candleMenuOpen, setCandleMenuOpen] = useState(false);
  const [orderflowMenuOpen, setOrderflowMenuOpen] = useState(false);

  const [indModalOpen, setIndModalOpen] = useState(false);
  const [indTab, setIndTab] = useState('indicators'); // 'indicators' | 'templates'
  const [indSearch, setIndSearch] = useState('');
  const [savedIndTemplates, setSavedIndTemplates] = useState(() => {
    try {
      const raw = localStorage.getItem('lfx_ind_templates_v1');
      return raw ? JSON.parse(raw) : [
        { id: 'ict_smc', name: 'ICT Smart Money (EMA + ICT KZ)', list: ['EMA', 'ICT_KZ'] },
        { id: 'scalp', name: 'Scalping (MA + RSI)', list: ['MA', 'RSI'] },
        { id: 'swing', name: 'Swing (BOLL + MACD)', list: ['BOLL', 'MACD'] },
      ];
    } catch (_) { return []; }
  });

  const [layoutGridOpen, setLayoutGridOpen] = useState(false);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const [saveAsModalOpen, setSaveAsModalOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [loadLayoutModalOpen, setLoadLayoutModalOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [layoutName, setLayoutName] = useState(() => {
    try { return localStorage.getItem('lfx_current_layout_name') || 'My Layout'; } catch (_) { return 'My Layout'; }
  });
  const [autosave, setAutosave] = useState(true);
  const [shareLayout, setShareLayout] = useState(false);
  const [savedLayouts, setSavedLayouts] = useState(() => {
    try {
      const raw = localStorage.getItem('lfx_saved_layouts_v1');
      return raw ? JSON.parse(raw) : [{ id: 'default_my_layout', name: 'My Layout', templateId: '1x1', symbol: symbolName || symbol || 'EURUSD', tf: timeframe || 'H1', updatedAt: Date.now() }];
    } catch (_) { return []; }
  });

  const activeLayoutObj = layoutManager?.activeLayout || {
    id: 'default_my_layout',
    name: layoutName || 'My Layout',
    templateId: '1x1',
    panes: [{ symbol: symbol || 'EURUSD', timeframe: timeframe || 'H1' }],
    sync: { symbol: false, interval: false, dateRange: false },
    updatedAt: Date.now(),
  };
  const currentTemplate = getLayoutTemplate(activeLayoutObj.templateId || '1x1');
  const activeLayoutName = activeLayoutObj.name || layoutName || 'My Layout';
  const effectiveSavedLayouts = layoutManager?.savedLayouts || savedLayouts;

  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('symbol');
  const [draftTvSettings, setDraftTvSettings] = useState(tvSettings);
  const [draftColors, setDraftColors] = useState(chartColors || getStoredChartStyles());

  const [ideaModalOpen, setIdeaModalOpen] = useState(false);
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaBias, setIdeaBias] = useState('Long');
  const [ideaText, setIdeaText] = useState('');
  const [communityIdeas, setCommunityIdeas] = useState(() => {
    try {
      const raw = localStorage.getItem('lfx_community_ideas_v1');
      return raw ? JSON.parse(raw) : [];
    } catch (_) { return []; }
  });

  // Fermer tous les dropdowns sur clic extérieur
  const navRef = useRef(null);
  useEffect(() => {
    const onDocClick = (e) => {
      if (e.target?.closest?.('[data-chart-dropdown]')) return;
      if (navRef.current && !navRef.current.contains(e.target)) {
        setSwitchMenuOpen(false);
        setTfMenuOpen(false);
        setCandleMenuOpen(false);
        setLayoutGridOpen(false);
        setLayoutMenuOpen(false);
        setMoreMenuOpen(false);
        setOrderflowMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('touchstart', onDocClick, { passive: true });
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('touchstart', onDocClick);
    };
  }, []);

  useEffect(() => {
    const onOpenPicker = () => {
      setSwitchMenuOpen(false);
      setTfMenuOpen(false);
      setCandleMenuOpen(false);
      setLayoutMenuOpen(false);
      setMoreMenuOpen(false);
      setSymbolModalOpen(true);
    };
    window.addEventListener('lfx-open-symbol-picker', onOpenPicker);
    return () => window.removeEventListener('lfx-open-symbol-picker', onOpenPicker);
  }, []);

  // Raccourci clavier Ctrl+S pour Save Layout
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveLayout();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const shortSymbol = useMemo(() => {
    const raw = String(symbolName || symbol || 'EURUSD').replace(/\s*\/\s*/g, '').replace(/^frx/i, '').replace(/^cry/i, '');
    return raw.toUpperCase();
  }, [symbolName, symbol]);

  // Appliquer le type de bougie sur KLineCharts
  const handleSelectChartType = (item) => {
    setChartTypeKey(item.key);
    setCandleMenuOpen(false);
    const chart = chartRef?.current;
    if (chart) {
      try {
        chart.setStyles({
          candle: {
            type: item.klineType || 'candle_solid',
          },
        });
      } catch (_) {}
    }
    toast.success(`${isEn ? 'Chart type:' : 'Type de graphique :'} ${isEn ? item.label : item.labelFr}`);
  };

  // Toggle indicateur sur KLineCharts
  const handleToggleIndicator = (name) => {
    const chart = chartRef?.current;
    if (!chart) return;
    const isMain = MAIN_INDICATORS.includes(name);
    if (activeIndicators[name]) {
      try {
        if (isMain) {
          chart.removeIndicator('candle_pane', name);
        } else {
          const paneId = panesRef?.current?.[name];
          if (paneId) chart.removeIndicator(paneId, name);
        }
      } catch (_) {}
      setActiveIndicators?.((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    } else {
      try {
        if (isMain) {
          chart.createIndicator(name, true, { id: 'candle_pane' });
        } else {
          const paneId = chart.createIndicator(name, false);
          if (panesRef?.current) panesRef.current[name] = paneId;
        }
      } catch (_) {}
      setActiveIndicators?.((prev) => ({ ...prev, [name]: true }));
    }
  };

  const handleSaveIndicatorTemplate = () => {
    const activeList = Object.keys(activeIndicators).filter((k) => activeIndicators[k]);
    if (!activeList.length) {
      toast.info(isEn ? 'Activate at least one indicator first' : 'Activez au moins un indicateur avant de sauvegarder');
      return;
    }
    const name = window.prompt(isEn ? 'Template name:' : 'Nom du modèle :', `Template ${savedIndTemplates.length + 1}`);
    if (!name?.trim()) return;
    const next = [...savedIndTemplates, { id: String(Date.now()), name: name.trim(), list: activeList }];
    setSavedIndTemplates(next);
    try { localStorage.setItem('lfx_ind_templates_v1', JSON.stringify(next)); } catch (_) {}
    toast.success(isEn ? 'Indicator template saved' : 'Modèle d’indicateurs enregistré');
  };

  const handleApplyIndicatorTemplate = (tpl) => {
    Object.keys(activeIndicators).forEach((k) => {
      if (activeIndicators[k] && !tpl.list.includes(k)) handleToggleIndicator(k);
    });
    tpl.list.forEach((ind) => {
      if (!activeIndicators[ind]) handleToggleIndicator(ind);
    });
    setIndModalOpen(false);
    toast.success(`${isEn ? 'Applied:' : 'Appliqué :'} ${tpl.name}`);
  };

  // Actions Layout (My Layout)
  const handleSaveLayout = () => {
    try { chartRef?.current?._lfxSaveDrawings?.(); } catch (_) {}
    if (layoutManager?.saveLayout) {
      const saved = layoutManager.saveLayout();
      toast.success(`${isEn ? 'Layout saved:' : 'Layout enregistré :'} ${saved?.name || activeLayoutName}`);
      setLayoutMenuOpen(false);
      return;
    }
    const entry = {
      id: activeLayoutName.toLowerCase().replace(/\s+/g, '_') || 'default_my_layout',
      name: activeLayoutName,
      templateId: currentTemplate.id,
      symbol: shortSymbol,
      tf: timeframe,
      indicators: Object.keys(activeIndicators).filter((k) => activeIndicators[k]),
      chartType: chartTypeKey,
      updatedAt: Date.now(),
    };
    const next = [entry, ...savedLayouts.filter((l) => l.name !== activeLayoutName)].slice(0, 20);
    setSavedLayouts(next);
    try {
      localStorage.setItem('lfx_saved_layouts_v1', JSON.stringify(next));
      localStorage.setItem('lfx_current_layout_name', activeLayoutName);
    } catch (_) {}
    toast.success(`${isEn ? 'Layout saved:' : 'Layout enregistré :'} ${activeLayoutName}`);
    setLayoutMenuOpen(false);
  };

  const handleConfirmSaveAs = (e) => {
    e?.preventDefault?.();
    const trimmed = saveAsName.trim();
    if (!trimmed) return;
    try { chartRef?.current?._lfxSaveDrawings?.(); } catch (_) {}
    if (layoutManager?.saveLayoutAs) {
      layoutManager.saveLayoutAs(trimmed);
    } else {
      setLayoutName(trimmed);
      const entry = {
        id: `layout_${Date.now()}`,
        name: trimmed,
        templateId: currentTemplate.id,
        symbol: shortSymbol,
        tf: timeframe,
        updatedAt: Date.now(),
      };
      const next = [entry, ...savedLayouts].slice(0, 20);
      setSavedLayouts(next);
      try {
        localStorage.setItem('lfx_saved_layouts_v1', JSON.stringify(next));
        localStorage.setItem('lfx_current_layout_name', trimmed);
      } catch (_) {}
    }
    toast.success(`${isEn ? 'Saved layout as:' : 'Layout enregistré sous :'} ${trimmed}`);
    setSaveAsModalOpen(false);
    setSaveAsName('');
  };

  const handleDownloadChartData = () => {
    const dataList = chartRef?.current?.getDataList?.() || candles || [];
    if (!dataList.length) {
      toast.error(isEn ? 'No candle data to download' : 'Aucune donnée à télécharger');
      return;
    }
    const header = 'time,open,high,low,close,volume\n';
    const rows = dataList.map((c) => {
      const iso = new Date(c.timestamp || c.time * 1000).toISOString();
      return `${iso},${c.open},${c.high},${c.low},${c.close},${c.volume ?? 0}`;
    }).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shortSymbol}_${timeframe}_data.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setLayoutMenuOpen(false);
    toast.success(isEn ? 'Chart CSV downloaded' : 'Données CSV téléchargées');
  };

  // Capture d'écran (Take Snapshot) — intègre le logo LiveFX directement sur l'image téléchargée (PC & Mobile)
  const handleTakeSnapshot = async () => {
    try {
      const chart = chartRef?.current;
      const bgColor = chartColors?.bgColor || getStoredChartStyles()?.bgColor || '#ffffff';
      let baseUrl = null;
      if (chart && typeof chart.getConvertPictureUrl === 'function') {
        baseUrl = chart.getConvertPictureUrl(true, 'png', bgColor);
      } else if (containerRef?.current) {
        const canvas = containerRef.current.querySelector('canvas');
        if (canvas) baseUrl = canvas.toDataURL('image/png');
      }
      if (!baseUrl) {
        toast.info(isEn ? 'Snapshot ready' : 'Capture effectuée');
        return;
      }

      // Déterminer le logo adapté à la luminosité du fond (fond sombre vs fond clair)
      const hex = String(bgColor || '#ffffff').replace('#', '');
      let brightness = 255;
      if (/^[0-9a-f]{6}$/i.test(hex)) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        brightness = (r * 299 + g * 587 + b * 114) / 1000;
      }
      const primaryLogoSrc = brightness < 140 ? '/chart-logo-dark.png' : '/chart-logo.png';

      const loadImage = (src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });

      const fileName = `${shortSymbol}_${timeframe}_${new Date().toISOString().slice(0, 10)}.png`;
      let downloadHref = baseUrl;
      let revokeAfter = false;

      try {
        const chartImg = await loadImage(baseUrl);
        const offscreen = document.createElement('canvas');
        const w = chartImg.naturalWidth || chartImg.width || 1200;
        const h = chartImg.naturalHeight || chartImg.height || 600;
        offscreen.width = w;
        offscreen.height = h;
        const ctx = offscreen.getContext('2d');
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(chartImg, 0, 0, w, h);

        let logoImg = null;
        try {
          logoImg = await loadImage(primaryLogoSrc);
        } catch (_) {
          try {
            logoImg = await loadImage('/logo.png');
          } catch (_) {}
        }

        if (logoImg) {
          const dpr = Math.max(1, Math.min(3, w / Math.max(containerRef?.current?.clientWidth || w, 320)));
          const logoW = Math.round(Math.max(108 * dpr, Math.min(185 * dpr, w * 0.16)));
          const logoH = Math.round(logoW * (36 / 158));
          const padX = Math.round(14 * dpr);
          const timeAxisH = Math.round(34 * dpr);
          const posY = Math.max(8, h - timeAxisH - logoH);
          ctx.save();
          ctx.globalAlpha = 0.92;
          ctx.drawImage(logoImg, padX, posY, logoW, logoH);
          ctx.restore();
        }

        const blob = await new Promise((res) => {
          try { offscreen.toBlob((b) => res(b), 'image/png'); } catch (_) { res(null); }
        });
        if (blob) {
          downloadHref = URL.createObjectURL(blob);
          revokeAfter = true;
        } else {
          downloadHref = offscreen.toDataURL('image/png');
        }
      } catch (_) {
        downloadHref = baseUrl;
      }

      const a = document.createElement('a');
      a.href = downloadHref;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revokeAfter) {
        setTimeout(() => {
          try { URL.revokeObjectURL(downloadHref); } catch (_) {}
        }, 4000);
      }
      toast.success(isEn ? 'Snapshot downloaded with LiveFX logo!' : 'Capture du graphique téléchargée avec le logo LiveFX !');
    } catch (_) {
      toast.error(isEn ? 'Unable to capture snapshot' : 'Impossible de capturer le graphique');
    }
  };

  // Ouvrir les paramètres TradingView (bouton ou événement du menu contextuel clic droit)
  const openSettings = () => {
    setDraftTvSettings(tvSettings);
    setDraftColors(chartColors || getStoredChartStyles());
    setSettingsOpen(true);
  };

  useEffect(() => {
    const onOpenSettingsEvent = () => {
      setDraftTvSettings(tvSettings);
      setDraftColors(chartColors || getStoredChartStyles());
      setSettingsOpen(true);
    };
    window.addEventListener('lfx-open-chart-settings', onOpenSettingsEvent);
    return () => window.removeEventListener('lfx-open-chart-settings', onOpenSettingsEvent);
  }, [tvSettings, chartColors]);

  const applySettingsLive = (nextColors, nextTv) => {
    if (nextColors) {
      onApplyStyles?.(nextColors);
    }
    if (nextTv) {
      setTvSettings(nextTv);
      saveStoredTvSettings(nextTv);
      onUpdateTvSettings?.(nextTv);
      const chart = chartRef?.current;
      if (chart) {
        try {
          if (nextTv.timezone) chart.setTimezone?.(nextTv.timezone);
          if (nextTv.precision && nextTv.precision !== 'Default') {
            const p = Number(nextTv.precision);
            if (!isNaN(p)) chart.setPriceVolumePrecision?.(p, 0);
          }
          const base = buildKLineStyles(nextColors || chartColors || getStoredChartStyles());
          base.grid.vertical.show = nextTv.vertGridEnabled !== false;
          base.grid.horizontal.show = nextTv.horizGridEnabled !== false;
          if (nextTv.scalesTextSize) {
            base.xAxis.tickText = { ...(base.xAxis.tickText || {}), size: Number(nextTv.scalesTextSize) };
            base.yAxis.tickText = { ...(base.yAxis.tickText || {}), size: Number(nextTv.scalesTextSize) };
          }
          if (nextTv.scalesPlacement === 'Left') base.yAxis.position = 'left';
          else if (nextTv.scalesPlacement === 'Right' || nextTv.scalesPlacement === 'Auto') base.yAxis.position = 'right';
          chart.setStyles(base);
        } catch (_) {}
      }
    }
  };

  const handlePublishIdea = (e) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    const item = {
      id: Date.now(),
      symbol: shortSymbol,
      timeframe,
      title: ideaTitle.trim(),
      bias: ideaBias,
      notes: ideaText.trim(),
      price: currentPrice,
      createdAt: new Date().toLocaleString(),
    };
    const next = [item, ...communityIdeas].slice(0, 30);
    setCommunityIdeas(next);
    try { localStorage.setItem('lfx_community_ideas_v1', JSON.stringify(next)); } catch (_) {}
    setIdeaTitle('');
    setIdeaText('');
    setIdeaModalOpen(false);
    toast.success(isEn ? 'Idea shared with the community!' : 'Idée publiée dans la communauté !');
  };

  const normalizeCategory = (cat, sym = '') => {
    const c = String(cat || '').toUpperCase().trim();
    const s = String(sym || '').toUpperCase().replace(/[\/\s_-]/g, '');
    const base = s.replace(/^FRX/, '');
    if (/^(EUR|GBP|USD|JPY|CHF|CAD|AUD|NZD){2}$/.test(base)) return 'FOREX';
    if (s.includes('XAU') || s.includes('XAG') || s.includes('XPT') || s.includes('XPD') || c.includes('METAL')) return 'METAL';
    if (c.includes('INDICE') || c.includes('INDEX') || c.includes('OTC_') || /^(US500|US100|US30|UK100|DE40|FR40|JP225|SPX500|NAS100)$/.test(s)) return 'INDEX';
    if (c.includes('CRYPTO') || s.startsWith('CRY')) return 'CRYPTO';
    if (c.includes('SYNTH') || /^(R_|1HZ|BOOM|CRASH|STPRNG|JD|WLDAUD|WLDEUR|WLDGBP|WLDUSD)/.test(s)) return 'SYNTHETIC';
    return c || 'FOREX';
  };

  const FULL_MARKET_CATALOG = [
    // Forex Majors (7)
    { symbol: 'frxEURUSD', name: 'EUR / USD', category: 'FOREX' },
    { symbol: 'frxGBPUSD', name: 'GBP / USD', category: 'FOREX' },
    { symbol: 'frxUSDJPY', name: 'USD / JPY', category: 'FOREX' },
    { symbol: 'frxUSDCHF', name: 'USD / CHF', category: 'FOREX' },
    { symbol: 'frxUSDCAD', name: 'USD / CAD', category: 'FOREX' },
    { symbol: 'frxAUDUSD', name: 'AUD / USD', category: 'FOREX' },
    { symbol: 'frxNZDUSD', name: 'NZD / USD', category: 'FOREX' },
    // Forex Minors / Crosses (21 - All TradingView Major & Minor Pairs)
    { symbol: 'frxEURGBP', name: 'EUR / GBP', category: 'FOREX' },
    { symbol: 'frxEURJPY', name: 'EUR / JPY', category: 'FOREX' },
    { symbol: 'frxEURCHF', name: 'EUR / CHF', category: 'FOREX' },
    { symbol: 'frxEURCAD', name: 'EUR / CAD', category: 'FOREX' },
    { symbol: 'frxEURAUD', name: 'EUR / AUD', category: 'FOREX' },
    { symbol: 'frxEURNZD', name: 'EUR / NZD', category: 'FOREX' },
    { symbol: 'frxGBPJPY', name: 'GBP / JPY', category: 'FOREX' },
    { symbol: 'frxGBPCHF', name: 'GBP / CHF', category: 'FOREX' },
    { symbol: 'frxGBPCAD', name: 'GBP / CAD', category: 'FOREX' },
    { symbol: 'frxGBPAUD', name: 'GBP / AUD', category: 'FOREX' },
    { symbol: 'frxGBPNZD', name: 'GBP / NZD', category: 'FOREX' },
    { symbol: 'frxAUDJPY', name: 'AUD / JPY', category: 'FOREX' },
    { symbol: 'frxAUDCHF', name: 'AUD / CHF', category: 'FOREX' },
    { symbol: 'frxAUDCAD', name: 'AUD / CAD', category: 'FOREX' },
    { symbol: 'frxAUDNZD', name: 'AUD / NZD', category: 'FOREX' },
    { symbol: 'frxCADJPY', name: 'CAD / JPY', category: 'FOREX' },
    { symbol: 'frxCADCHF', name: 'CAD / CHF', category: 'FOREX' },
    { symbol: 'frxCHFJPY', name: 'CHF / JPY', category: 'FOREX' },
    { symbol: 'frxNZDJPY', name: 'NZD / JPY', category: 'FOREX' },
    { symbol: 'frxNZDCHF', name: 'NZD / CHF', category: 'FOREX' },
    { symbol: 'frxNZDCAD', name: 'NZD / CAD', category: 'FOREX' },
    // Metals
    { symbol: 'frxXAUUSD', name: 'XAU / USD (Gold)', category: 'METAL' },
    { symbol: 'frxXAGUSD', name: 'XAG / USD (Silver)', category: 'METAL' },
    { symbol: 'frxXPTUSD', name: 'XPT / USD (Platinum)', category: 'METAL' },
    { symbol: 'frxXPDUSD', name: 'XPD / USD (Palladium)', category: 'METAL' },
    // Indices
    { symbol: 'OTC_SPC', name: 'US 500 (S&P 500)', category: 'INDEX' },
    { symbol: 'OTC_NDX', name: 'US 100 (Nasdaq)', category: 'INDEX' },
    { symbol: 'OTC_DJI', name: 'US 30 (Wall Street)', category: 'INDEX' },
    { symbol: 'OTC_FTSE', name: 'UK 100 (FTSE)', category: 'INDEX' },
    { symbol: 'OTC_GDAXI', name: 'DE 40 (DAX)', category: 'INDEX' },
    { symbol: 'OTC_FCHI', name: 'FR 40 (CAC 40)', category: 'INDEX' },
    { symbol: 'OTC_N225', name: 'JP 225 (Nikkei)', category: 'INDEX' },
    // Crypto
    { symbol: 'cryBTCUSD', name: 'BTC / USD (Bitcoin)', category: 'CRYPTO' },
    { symbol: 'cryETHUSD', name: 'ETH / USD (Ethereum)', category: 'CRYPTO' },
    { symbol: 'crySOLUSD', name: 'SOL / USD (Solana)', category: 'CRYPTO' },
    { symbol: 'cryXRPUSD', name: 'XRP / USD (Ripple)', category: 'CRYPTO' },
    { symbol: 'cryLTCUSD', name: 'LTC / USD (Litecoin)', category: 'CRYPTO' },
    // Synthetics
    { symbol: 'R_10', name: 'Volatility 10 Index', category: 'SYNTHETIC' },
    { symbol: 'R_25', name: 'Volatility 25 Index', category: 'SYNTHETIC' },
    { symbol: 'R_50', name: 'Volatility 50 Index', category: 'SYNTHETIC' },
    { symbol: 'R_75', name: 'Volatility 75 Index', category: 'SYNTHETIC' },
    { symbol: 'R_100', name: 'Volatility 100 Index', category: 'SYNTHETIC' },
    { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index', category: 'SYNTHETIC' },
    { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index', category: 'SYNTHETIC' },
    { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index', category: 'SYNTHETIC' },
    { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index', category: 'SYNTHETIC' },
    { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index', category: 'SYNTHETIC' },
    { symbol: 'BOOM500', name: 'Boom 500 Index', category: 'SYNTHETIC' },
    { symbol: 'BOOM1000', name: 'Boom 1000 Index', category: 'SYNTHETIC' },
    { symbol: 'CRASH500', name: 'Crash 500 Index', category: 'SYNTHETIC' },
    { symbol: 'CRASH1000', name: 'Crash 1000 Index', category: 'SYNTHETIC' },
    { symbol: 'stpRNG', name: 'Step Index', category: 'SYNTHETIC' },
    { symbol: 'JD10', name: 'Jump 10 Index', category: 'SYNTHETIC' },
    { symbol: 'JD50', name: 'Jump 50 Index', category: 'SYNTHETIC' },
    { symbol: 'JD100', name: 'Jump 100 Index', category: 'SYNTHETIC' },
  ];

  const canonicalMarketKey = (sym) => {
    const clean = String(sym || '').replace(/[\/\s_-]/g, '').toUpperCase().replace(/^(FRX|CRY)/, '');
    if (clean === 'OTCSPC' || clean === 'SPX500' || clean === 'SPX') return 'US500';
    if (clean === 'OTCNDX' || clean === 'NAS100' || clean === 'NDQ') return 'US100';
    if (clean === 'OTCDJI' || clean === 'DJI') return 'US30';
    if (clean === 'BTCUSDT') return 'BTCUSD';
    if (clean === 'ETHUSDT') return 'ETHUSD';
    if (clean === 'SOLUSDT') return 'SOLUSD';
    if (clean === 'XRPUSDT') return 'XRPUSD';
    if (clean === 'LTCUSDT') return 'LTCUSD';
    return clean;
  };

  const normalizedSymbols = useMemo(() => {
    const map = new Map();
    const addItem = (s) => {
      if (!s?.symbol) return;
      const key = canonicalMarketKey(s.symbol);
      if (map.has(key)) return;
      map.set(key, {
        symbol: s.symbol,
        short: String(s.symbol).replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase().replace(/^OTCSPC$/, 'US500').replace(/^OTCNDX$/, 'US100').replace(/^OTCDJI$/, 'US30').replace(/USDT$/, 'USD'),
        name: s.name || s.symbol,
        category: normalizeCategory(s.category, s.symbol),
      });
    };
    if (Array.isArray(symbols)) {
      symbols.forEach(addItem);
    }
    FULL_MARKET_CATALOG.forEach(addItem);
    return Array.from(map.values());
  }, [symbols]);

  const techSummary = useMemo(() => computeTechnicalSummary(candles), [candles]);
  const activeAlertsCount = alertsManager?.activeCount || 0;
  const activeIndCount = Object.values(activeIndicators || {}).filter(Boolean).length;

  return (
    <>
      {/* ==================== BARRE DE NAVIGATION TRADINGVIEW EXACTE ==================== */}
      <div
        ref={navRef}
        data-chart-toolbar
        className={`relative z-30 flex items-center gap-0.5 sm:gap-1 border-b bg-card/95 backdrop-blur px-1.5 sm:px-2 py-1 min-h-[44px] overflow-x-auto no-scrollbar shrink-0 ${className}`}
      >
        {/* 1. Paire sélectionnée + icône Switch Data (style pilule TradingView) */}
        <div className="inline-flex items-center rounded-full bg-muted/70 border border-border/70 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setSymbolModalOpen(true)}
            className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 text-xs sm:text-[13px] font-bold text-foreground hover:text-primary rounded-l-full transition-colors cursor-pointer"
            title={isEn ? 'Search Symbol & Providers' : 'Changer de paire ou fournisseur'}
          >
            <span>{shortSymbol}</span>
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setSwitchMenuOpen((v) => !v); setTfMenuOpen(false); setCandleMenuOpen(false); setLayoutMenuOpen(false); setMoreMenuOpen(false); }}
            className="hidden sm:flex items-center justify-center h-6 w-6 rounded-full bg-background/80 hover:bg-background text-foreground border border-border/50 transition-colors cursor-pointer"
            title={isEn ? 'Switch Data / Analysis' : 'Analyse : Technicals, Seasonals, News, Community'}
          >
            <BarChart2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 2. Bouton + (Comparer / Ajouter un symbole) — visible directement hors Backtest compact */}
        <button
          type="button"
          onClick={() => setCompareModalOpen(true)}
          className={`${isBacktest ? 'hidden 2xl:flex' : 'hidden sm:flex'} items-center justify-center h-7 w-7 rounded-full border border-border/70 hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer`}
          title={isEn ? 'Compare or Add Symbol' : 'Comparer ou ajouter un symbole'}
        >
          <Plus className="h-4 w-4" />
        </button>

        {/* 3. Timeframes */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setTfMenuOpen((v) => !v); setSwitchMenuOpen(false); setCandleMenuOpen(false); setLayoutMenuOpen(false); setMoreMenuOpen(false); }}
          className="h-7 px-1.5 sm:px-2 rounded-md hover:bg-muted text-xs sm:text-[13px] font-bold text-foreground transition-colors shrink-0 cursor-pointer"
          title={isEn ? 'Timeframe' : 'Unité de temps'}
        >
          {timeframe}
        </button>

        {/* 4. Type de bougies (Candles) */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setCandleMenuOpen((v) => !v); setTfMenuOpen(false); setSwitchMenuOpen(false); setLayoutMenuOpen(false); setMoreMenuOpen(false); }}
          className={`${isBacktest ? 'hidden 2xl:flex' : 'hidden sm:flex'} items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer`}
          title={isEn ? 'Chart Style (Candles, Bars, Line...)' : 'Style de bougies / graphique'}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5v4" /><rect width="4" height="6" x="7" y="9" rx="1" /><path d="M9 15v4" />
            <path d="M17 3v2" /><rect width="4" height="8" x="15" y="5" rx="1" /><path d="M17 13v6" />
          </svg>
        </button>

        {/* 5. Indicators + Templates */}
        <button
          type="button"
          onClick={() => { setIndModalOpen(true); setOrderflowMenuOpen(false); }}
          className="hidden md:flex items-center gap-1 h-7 px-1.5 rounded-md hover:bg-muted text-xs font-medium text-foreground transition-colors shrink-0 cursor-pointer"
          title={isEn ? 'Indicators & Templates' : 'Indicateurs & Modèles'}
        >
          <TrendingUp className="h-4 w-4" />
          <span className={isBacktest ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Indicators</span>
          {activeIndCount > 0 && (
            <span className="px-1 rounded-full bg-primary/20 text-primary text-[10px] font-bold">{activeIndCount}</span>
          )}
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </button>

        {/* 5b. Outils PRO Orderflow & Liquidité (Orderbook, Volume, Liquidity Heatmap, Liquidity Footprint) */}
        {orderflowManager && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOrderflowMenuOpen((v) => !v);
              setTfMenuOpen(false);
              setSwitchMenuOpen(false);
              setCandleMenuOpen(false);
              setLayoutGridOpen(false);
              setLayoutMenuOpen(false);
              setMoreMenuOpen(false);
            }}
            className={`hidden sm:flex items-center gap-1 h-7 px-1.5 rounded-md text-xs font-semibold transition-colors shrink-0 cursor-pointer ${
              orderflowManager.activeCount > 0
                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/40'
                : 'hover:bg-muted text-foreground'
            }`}
            title={isEn ? 'PRO Orderflow & Liquidity Tools (Orderbook, Volume, Heatmap, Footprint)' : 'Outils PRO Orderflow & Liquidité (Orderbook, Volume, Heatmap, Footprint)'}
          >
            <Flame className={`h-3.5 w-3.5 ${orderflowManager.activeCount > 0 ? 'text-amber-500' : 'text-amber-500/90'}`} />
            <span className={isBacktest ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Orderflow</span>
            {orderflowManager.activeCount > 0 ? (
              <span className="px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">
                {orderflowManager.activeCount}
              </span>
            ) : !orderflowManager.isPaidUser ? (
              <span className="px-1 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-bold">PRO</span>
            ) : null}
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>
        )}

        {/* 6. Alert */}
        <button
          type="button"
          onClick={() => onOpenAlertModal?.()}
          className="hidden md:flex items-center gap-1 h-7 px-1.5 rounded-md hover:bg-muted text-xs font-medium text-foreground transition-colors shrink-0 cursor-pointer"
          title={isEn ? 'Create Price Alert' : 'Créer une alerte'}
        >
          <Bell className={`h-4 w-4 ${activeAlertsCount > 0 ? 'text-amber-500' : ''}`} />
          <span className={isBacktest ? 'hidden 2xl:inline' : 'hidden lg:inline'}>Alert</span>
          {activeAlertsCount > 0 && (
            <span className="px-1 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">{activeAlertsCount}</span>
          )}
        </button>

        {/* 7. Replay (UNIQUEMENT sur Backtesting desktop — sur mobile inclus dans le menu Backtest) */}
        {isBacktest && (
          <button
            type="button"
            onClick={() => onReplay?.()}
            className="hidden md:flex items-center gap-1 h-7 px-2 rounded-md hover:bg-muted text-xs font-semibold text-primary transition-colors shrink-0 cursor-pointer border-l border-border/60 ml-0.5 pl-2"
            title={isEn ? 'Bar Replay' : 'Lancer Replay'}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="19 20 9 12 19 4 19 20" />
              <polygon points="11 20 1 12 11 4 11 20" />
            </svg>
            <span>Replay</span>
          </button>
        )}

        {/* 8. Flèches Undo / Redo (UNIQUEMENT sur Backtesting) */}
        {isBacktest && (
          <div className="hidden lg:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => onUndo?.()}
              disabled={!canUndo}
              className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground disabled:opacity-35 transition-colors cursor-pointer"
              title={isEn ? 'Undo' : 'Annuler'}
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onRedo?.()}
              disabled={!canRedo}
              className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground disabled:opacity-35 transition-colors cursor-pointer"
              title={isEn ? 'Redo' : 'Rétablir'}
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Contrôles Replay intégrés sur la même ligne (Mobile = 1 seul menu Backtest, PC = contrôles complets + Dates) */}
        {replayControls && (
          <div className="flex items-center gap-1 shrink-0 md:border-l md:border-border/60 md:pl-1.5 md:ml-0.5">
            {replayControls}
          </div>
        )}

        {/* Espace flexible à droite */}
        <div className="flex-1 min-w-[2px]" />

        {/* 9. My Layout (Sélecteur de grille multi-graphiques + Flèche actions Save/Load — TOUJOURS visible sur PC et mobile) */}
        <div className="inline-flex items-center h-7 rounded-md border border-border/50 bg-background/75 shrink-0 overflow-hidden">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLayoutGridOpen((v) => !v);
              setLayoutMenuOpen(false);
              setSwitchMenuOpen(false);
              setTfMenuOpen(false);
              setCandleMenuOpen(false);
              setMoreMenuOpen(false);
            }}
            className={`flex items-center gap-1.5 h-full px-1.5 sm:px-2 hover:bg-muted text-xs font-semibold text-foreground transition-colors cursor-pointer ${
              layoutGridOpen ? 'bg-muted text-emerald-500' : ''
            }`}
            title={isEn ? 'Select multi-chart layout grid' : 'Afficher plusieurs graphiques (Grille My Layout)'}
          >
            <LayoutGridIcon template={currentTemplate} size={15} />
            <span className="max-w-[60px] sm:max-w-[92px] truncate">{activeLayoutName}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
          </button>
          <span className="h-4 w-px bg-border/60 shrink-0" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLayoutMenuOpen((v) => !v);
              setLayoutGridOpen(false);
              setSwitchMenuOpen(false);
              setTfMenuOpen(false);
              setCandleMenuOpen(false);
              setMoreMenuOpen(false);
            }}
            className={`flex items-center justify-center h-full px-1.5 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer ${
              layoutMenuOpen ? 'bg-muted text-foreground' : ''
            }`}
            title={isEn ? 'Save / Load chart layout' : 'Save layout, Save layout as, Load chart layout'}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Actions secondaires directes (visibles sur grand écran 2xl+ ou hors mode backtest sur md+) */}
        <div className={`${isBacktest ? 'hidden 2xl:flex' : 'hidden md:flex'} items-center gap-0.5 shrink-0 border-l border-border/60 pl-1 ml-0.5`}>
          <button
            type="button"
            onClick={() => setQuickSearchOpen(true)}
            className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer relative"
            title={isEn ? 'Quick Search' : 'Recherche rapide'}
          >
            <Search className="h-4 w-4" />
            <Zap className="h-2.5 w-2.5 text-amber-500 absolute top-0.5 right-0.5" />
          </button>

          <button
            type="button"
            onClick={openSettings}
            className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer"
            title={isEn ? 'Chart Settings' : 'Paramètres du graphique'}
          >
            <Settings className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleFullscreen?.()}
            className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer"
            title={isEn ? 'Fullscreen mode' : 'Plein écran'}
          >
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleTakeSnapshot}
            className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer"
            title={isEn ? 'Take a snapshot' : 'Prendre une capture du graphique'}
          >
            <Camera className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIdeaModalOpen(true)}
            className="flex items-center justify-center h-7 w-7 rounded-md hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer"
            title={isEn ? 'Share your idea with trade community' : 'Partager votre idée avec la communauté'}
          >
            <Lightbulb className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onOpenTrade?.()}
            className="h-7 px-2.5 rounded-full border border-border bg-background hover:bg-muted text-xs font-bold text-foreground transition-colors shrink-0 cursor-pointer ml-0.5"
            title={isEn ? 'Trade with your broker' : 'Trader avec votre courtier'}
          >
            Trade
          </button>
        </div>

        {/* Menu déroulant "Outils / Plus" regroupant toutes les options secondaires pour garder une seule navbar compacte */}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setMoreMenuOpen((v) => !v); setSwitchMenuOpen(false); setTfMenuOpen(false); setCandleMenuOpen(false); setLayoutMenuOpen(false); }}
          className={`${isBacktest ? '2xl:hidden flex' : 'md:hidden flex'} items-center justify-center h-7 w-7 rounded-md border border-border/50 bg-muted/50 hover:bg-muted text-foreground transition-colors shrink-0 cursor-pointer`}
          title={isEn ? 'More chart tools' : 'Plus d’outils graphique (Bougies, Paramètres, Capture, Trade...)'}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>

      {/* ==================== DROPDOWN 3: SWITCH DATA (Technicals, Seasonals, News, Community) ==================== */}
      {switchMenuOpen && (
        <div
          data-chart-dropdown
          className="fixed z-[120] mt-1 ml-2 sm:ml-12 w-52 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '44px', left: '16px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setSwitchMenuOpen(false)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-foreground text-background text-xs font-bold mb-1"
          >
            <BarChart2 className="h-4 w-4" />
            <span>Chart</span>
          </button>
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            ANALYSIS
          </div>
          {[
            { id: 'technicals', label: 'Technicals', Icon: Sliders },
            { id: 'seasonals', label: 'Seasonals', Icon: Calendar },
            { id: 'news', label: 'News', Icon: Newspaper },
            { id: 'community', label: 'Community', Icon: Users },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => { setAnalysisModal(id); setSwitchMenuOpen(false); }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted text-xs font-medium transition-colors"
            >
              <Icon className="h-4 w-4 text-muted-foreground" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {/* ==================== DROPDOWN 5: TIMEFRAMES ==================== */}
      {tfMenuOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed z-[9999] left-2 sm:left-[130px] w-64 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-2 animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '46px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-[10px] font-semibold uppercase text-muted-foreground px-1 mb-1">
            {isEn ? 'Timeframes' : 'Unités de temps'}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {timeframes.map((tf) => {
              const key = typeof tf === 'string' ? tf : tf.key;
              const isAct = key === timeframe;
              const displayLabel = key === 'W1' ? 'Weekly' : key === 'MN' ? 'Monthly' : key === '3M' ? '3 Mois' : key;
              const fullTitle = key === 'W1' ? 'Weekly (1 semaine)' : key === 'MN' ? 'Monthly (1 mois)' : key === '3M' ? '3 Mois (Trimestriel)' : key;
              return (
                <button
                  key={key}
                  type="button"
                  title={fullTitle}
                  onClick={() => { onSelectTimeframe?.(key); setTfMenuOpen(false); }}
                  className={`h-8 px-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    isAct ? 'bg-foreground text-background font-bold' : 'hover:bg-muted text-foreground'
                  }`}
                >
                  {displayLabel}
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}

      {/* ==================== DROPDOWN 6: CANDLE STYLES (EXACT TRADINGVIEW) ==================== */}
      {candleMenuOpen && (
        <div
          data-chart-dropdown
          className="fixed z-[120] left-2 sm:left-[170px] w-60 max-h-[75vh] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '46px' }}
          onClick={(e) => e.stopPropagation()}
        >
          {TV_CHART_TYPES.map((ct, idx) => {
            const isAct = chartTypeKey === ct.key;
            const showDivider = idx === 3 || idx === 6 || idx === 9 || idx === 11;
            return (
              <React.Fragment key={ct.key}>
                <button
                  type="button"
                  onClick={() => handleSelectChartType(ct)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    isAct ? 'bg-foreground text-background font-bold' : 'hover:bg-muted text-foreground'
                  }`}
                >
                  <span>{ct.label}</span>
                  {isAct && <Check className="h-3.5 w-3.5" />}
                </button>
                {showDivider && <div className="my-1 border-t border-border/60" />}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* ==================== DROPDOWN 6b: ORDERFLOW & LIQUIDITÉ (PRO) ==================== */}
      {orderflowMenuOpen && orderflowManager && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed z-[9999] left-2 sm:left-[210px] w-[320px] max-w-[calc(100vw-16px)] rounded-xl border bg-popover text-popover-foreground shadow-2xl p-2.5 animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '46px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-2 mb-2 border-b border-border/60">
            <div className="flex items-center gap-1.5 min-w-0">
              <Flame className="h-4 w-4 text-amber-500 shrink-0" />
              <span className="text-xs font-bold truncate">
                {isEn ? 'Orderflow & Liquidity' : 'Orderflow & Liquidité'}
              </span>
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-bold shrink-0">
                <Crown className="h-2.5 w-2.5" /> PRO
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => { orderflowManager.openGuide('orderbook'); setOrderflowMenuOpen(false); }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {isEn ? 'Guide' : 'Guide'}
              </button>
              <button
                type="button"
                onClick={() => setOrderflowMenuOpen(false)}
                aria-label={isEn ? 'Close' : 'Fermer'}
                title={isEn ? 'Close' : 'Fermer'}
                className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!orderflowManager.isPaidUser && (
            <div className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isEn
                  ? 'Paid plan required to activate. Click "?" to read the free guide.'
                  : 'Activation réservée au plan payant. Cliquez sur « ? » pour lire le guide.'}
              </span>
            </div>
          )}

          <div className="space-y-1.5">
            {PRO_ORDERFLOW_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const isActive = Boolean(orderflowManager.activeTools?.[tool.id]);
              return (
                <div
                  key={tool.id}
                  className={`flex items-center gap-2 rounded-lg border p-2 transition-colors ${
                    isActive
                      ? 'border-amber-500/50 bg-amber-500/10'
                      : 'border-border/60 hover:bg-muted/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => orderflowManager.toggleTool(tool.id)}
                    className="flex-1 flex items-start gap-2 text-left min-w-0 cursor-pointer"
                  >
                    <div
                      className="h-7 w-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                      style={{ backgroundColor: `${tool.accent}1a`, color: tool.accent }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold truncate">
                          {isEn ? tool.name : tool.nameFr}
                        </span>
                        {!orderflowManager.isPaidUser && (
                          <Lock className="h-3 w-3 text-amber-500 shrink-0" />
                        )}
                      </div>
                      <p className="text-[10px] text-muted-foreground line-clamp-2 leading-snug mt-0.5">
                        {isEn ? tool.subtitleEn : tool.subtitleFr}
                      </p>
                    </div>
                  </button>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => orderflowManager.toggleTool(tool.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : orderflowManager.isPaidUser
                            ? 'bg-muted hover:bg-primary hover:text-primary-foreground text-foreground'
                            : 'bg-amber-500/20 text-amber-600 dark:text-amber-400 hover:bg-amber-500/30'
                      }`}
                    >
                      {isActive ? 'ON' : orderflowManager.isPaidUser ? 'OFF' : 'PRO'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { orderflowManager.openGuide(tool.id); setOrderflowMenuOpen(false); }}
                      title={isEn ? `How to use ${tool.name}` : `Guide : ${tool.nameFr}`}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-muted text-[10px] text-muted-foreground hover:text-primary cursor-pointer"
                    >
                      <HelpCircle className="h-3 w-3" />
                      <span>{isEn ? 'Help' : 'Aide'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}

      {/* ==================== DROPDOWN 10: PLUS D'OUTILS TRADINGVIEW (COMPACT PC & MOBILE) ==================== */}
      {moreMenuOpen && (
        <div
          data-chart-dropdown
          className="fixed z-[120] right-2 w-64 max-h-[80vh] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '46px' }}
          onClick={(e) => e.stopPropagation()}
        >
          {accountInfo && (
            <div className="mb-1.5 rounded-lg border bg-muted/40 p-2 font-mono space-y-1">
              {accountInfo.dateText && (
                <div className="text-[11px] text-muted-foreground truncate">📅 {accountInfo.dateText}</div>
              )}
              <div className="flex items-center justify-between text-xs">
                <span>{isEn ? 'Balance:' : 'Solde :'} <b>{Number(accountInfo.balance).toFixed(2)} $</b></span>
                <span className={accountInfo.equity >= accountInfo.initialBalance ? 'text-green-500 font-bold' : 'text-red-500 font-bold'}>
                  {Number(accountInfo.equity).toFixed(2)} $
                </span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => { setIndModalOpen(true); setMoreMenuOpen(false); }}
            className="md:hidden w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-primary" /> {isEn ? 'Indicators & Templates' : 'Indicateurs & Modèles'}</span>
            {activeIndCount > 0 && <span className="px-1.5 rounded-full bg-primary/20 text-primary text-[10px] font-bold">{activeIndCount}</span>}
          </button>

          {orderflowManager && (
            <button
              type="button"
              onClick={() => { setOrderflowMenuOpen(true); setMoreMenuOpen(false); }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
            >
              <span className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-500" />
                <span>{isEn ? 'Orderflow & Liquidity' : 'Orderflow & Liquidité'}</span>
                <span className="px-1 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9px] font-bold">PRO</span>
              </span>
              {orderflowManager.activeCount > 0 ? (
                <span className="px-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">{orderflowManager.activeCount}</span>
              ) : !orderflowManager.isPaidUser ? (
                <Lock className="h-3.5 w-3.5 text-amber-500" />
              ) : null}
            </button>
          )}

          <button
            type="button"
            onClick={() => { onOpenAlertModal?.(); setMoreMenuOpen(false); }}
            className="md:hidden w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2"><Bell className="h-4 w-4 text-amber-500" /> {isEn ? 'Create Price Alert' : 'Créer une alerte'}</span>
            {activeAlertsCount > 0 && <span className="px-1.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">{activeAlertsCount}</span>}
          </button>

          <button
            type="button"
            onClick={() => { setCompareModalOpen(true); setMoreMenuOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Plus className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Compare or Add Symbol' : 'Comparer / Ajouter un symbole'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setMoreMenuOpen(false); setCandleMenuOpen(true); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <BarChart2 className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Chart Style (Candles, Bars...)' : 'Style de bougies / graphique'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setSwitchMenuOpen(true); setMoreMenuOpen(false); }}
            className="sm:hidden w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Sliders className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Analysis (Technicals, News...)' : 'Analyse (Technicals, News...)'}</span>
          </button>

          {isBacktest && (
            <div className="lg:hidden grid grid-cols-2 gap-1 px-1 py-1 my-1 border-y border-border/60">
              <button
                type="button"
                onClick={() => onUndo?.()}
                disabled={!canUndo}
                className="flex items-center justify-center gap-1.5 py-1.5 rounded-md border hover:bg-muted disabled:opacity-40 font-medium"
              >
                <Undo2 className="h-3.5 w-3.5" /> {isEn ? 'Undo' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={() => onRedo?.()}
                disabled={!canRedo}
                className="flex items-center justify-center gap-1.5 py-1.5 rounded-md border hover:bg-muted disabled:opacity-40 font-medium"
              >
                <Redo2 className="h-3.5 w-3.5" /> {isEn ? 'Redo' : 'Rétablir'}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => { setQuickSearchOpen(true); setMoreMenuOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Search className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Quick Search' : 'Recherche rapide'}</span>
          </button>

          <button
            type="button"
            onClick={() => { openSettings(); setMoreMenuOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Settings className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Chart Settings' : 'Paramètres du graphique'}</span>
          </button>

          <button
            type="button"
            onClick={() => { onToggleFullscreen?.(); setMoreMenuOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            {fullscreen ? <Minimize2 className="h-4 w-4 text-muted-foreground" /> : <Maximize2 className="h-4 w-4 text-muted-foreground" />}
            <span>{fullscreen ? (isEn ? 'Exit Fullscreen' : 'Quitter plein écran') : (isEn ? 'Fullscreen Mode' : 'Plein écran')}</span>
          </button>

          <button
            type="button"
            onClick={() => { handleTakeSnapshot(); setMoreMenuOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Camera className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Take a Snapshot' : 'Prendre une capture'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setIdeaModalOpen(true); setMoreMenuOpen(false); }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Lightbulb className="h-4 w-4 text-muted-foreground" />
            <span>{isEn ? 'Share Trade Idea' : 'Partager une idée'}</span>
          </button>

          <button
            type="button"
            onClick={() => { onOpenTrade?.(); setMoreMenuOpen(false); }}
            className="w-full flex items-center justify-center gap-2 mt-1 py-2 rounded-lg bg-foreground text-background font-bold hover:opacity-90"
          >
            <span>Trade</span>
          </button>
        </div>
      )}

      {/* ==================== DROPDOWN 9A: MY LAYOUT GRID PICKER (1 à 16 GRAPHIQUES + SYNC IN LAYOUT) ==================== */}
      {layoutGridOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed z-[9998] right-2 sm:right-12 w-[348px] sm:w-[392px] max-w-[calc(100vw-16px)] max-h-[82dvh] overflow-y-auto rounded-xl border border-border/80 bg-popover text-popover-foreground shadow-2xl text-xs animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '46px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="divide-y divide-border/40 px-2 py-1">
            {CHART_LAYOUT_GROUPS.map((group) => (
              <div key={group.count} className="flex items-center gap-2 py-1.5">
                <span className="w-5 text-[11px] font-mono text-muted-foreground text-right shrink-0">
                  {group.count}
                </span>
                <div className="flex flex-wrap items-center gap-1 flex-1">
                  {group.templates.map((tpl) => {
                    const isSelected = currentTemplate.id === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          layoutManager?.selectTemplate?.(tpl.id);
                          setLayoutGridOpen(false);
                          toast.success(`${activeLayoutName} · ${tpl.label}`);
                        }}
                        title={tpl.label}
                        className={`flex items-center justify-center h-7 w-7 rounded-md border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                            : 'border-transparent hover:border-border hover:bg-muted text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <LayoutGridIcon template={tpl} size={18} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Section SYNC IN LAYOUT (Symbol, Interval, Date range) */}
          <div className="border-t border-border/70 px-3 py-2.5 space-y-2 bg-muted/20">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              SYNC IN LAYOUT
            </div>
            {[
              { key: 'symbol', label: 'Symbol' },
              { key: 'interval', label: 'Interval' },
              { key: 'dateRange', label: 'Date range' },
            ].map((item) => {
              const checked = Boolean(activeLayoutObj.sync?.[item.key]);
              return (
                <div key={item.key} className="flex items-center justify-between py-0.5">
                  <span className="text-xs font-medium text-foreground">{item.label}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => layoutManager?.updateSync?.(item.key, !checked)}
                    className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer ${
                      checked ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        checked ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>,
        document.body
      )}

      {/* ==================== DROPDOWN 9B: MY LAYOUT ACTIONS (Save layout, Save layout as..., CHART LAYOUTS, Load chart layout...) ==================== */}
      {layoutMenuOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed z-[9998] right-2 sm:right-12 w-64 rounded-xl border border-border/80 bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in zoom-in-95 duration-100"
          style={{ top: '46px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleSaveLayout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium text-foreground cursor-pointer transition-colors"
          >
            <Save className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>Save layout</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSaveAsName(`${activeLayoutName} (${currentTemplate.count})`);
              setLayoutMenuOpen(false);
              setSaveAsModalOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium text-foreground cursor-pointer transition-colors"
          >
            <FilePlus className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>Save layout as...</span>
          </button>

          <div className="my-1.5 border-t border-border/60" />

          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            CHART LAYOUTS
          </div>

          {/* Carte verte du layout actif actuel (exactement comme la capture 2) */}
          <button
            type="button"
            onClick={() => {
              setLayoutMenuOpen(false);
              setLayoutGridOpen(true);
            }}
            className="w-full text-left rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2.5 my-1 transition-colors cursor-pointer shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[13px] truncate">{activeLayoutName}</span>
              <LayoutGridIcon template={currentTemplate} size={15} />
            </div>
            <div className="text-[11px] text-white/85 mt-0.5">
              {currentTemplate.label} · {formatLayoutRelativeTime(activeLayoutObj.updatedAt, isEn)}
            </div>
          </button>

          <div className="my-1.5 border-t border-border/60" />

          <button
            type="button"
            onClick={() => {
              setLayoutMenuOpen(false);
              setLoadLayoutModalOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted font-medium text-foreground cursor-pointer transition-colors"
          >
            <FolderOpen className="h-4 w-4 text-muted-foreground shrink-0" />
            <span>Load chart layout...</span>
          </button>
        </div>,
        document.body
      )}

      {/* ==================== MODAL: SAVE LAYOUT AS... ==================== */}
      {saveAsModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setSaveAsModalOpen(false)}
        >
          <form
            onSubmit={handleConfirmSaveAs}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border bg-card text-card-foreground shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">{isEn ? 'Save layout as...' : 'Enregistrer le layout sous...'}</h3>
              <button type="button" onClick={() => setSaveAsModalOpen(false)} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground font-medium">
                {isEn ? 'Layout name' : 'Nom du layout'}
              </label>
              <input
                type="text"
                autoFocus
                value={saveAsName}
                onChange={(e) => setSaveAsName(e.target.value)}
                placeholder="Ex: Scalp EURUSD + GBPJPY"
                className="w-full h-9 rounded-lg border bg-background px-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <p className="text-[11px] text-muted-foreground">
                {currentTemplate.label} ({(activeLayoutObj.panes || []).map((p) => String(p.symbol).replace(/^(frx|cry)/i, '')).join(', ')})
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button type="button" size="sm" variant="outline" onClick={() => setSaveAsModalOpen(false)}>
                {isEn ? 'Cancel' : 'Annuler'}
              </Button>
              <Button type="submit" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                {isEn ? 'Save' : 'Enregistrer'}
              </Button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* ==================== MODAL: LOAD CHART LAYOUT... ==================== */}
      {loadLayoutModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setLoadLayoutModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[80dvh] flex flex-col rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-emerald-500" />
                <h3 className="text-sm font-bold">{isEn ? 'Load chart layout' : 'Charger un layout graphique'}</h3>
              </div>
              <button type="button" onClick={() => setLoadLayoutModalOpen(false)} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {effectiveSavedLayouts.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  {isEn ? 'No saved layouts yet. Use "Save layout" or "Save layout as..." first.' : 'Aucun layout enregistré. Utilisez « Save layout » ou « Save layout as... ».'}
                </p>
              ) : (
                effectiveSavedLayouts.map((item) => {
                  const tpl = getLayoutTemplate(item.templateId || '1x1');
                  const isCurrent = item.id === activeLayoutObj.id;
                  const panesPreview = Array.isArray(item.panes) && item.panes.length > 0
                    ? item.panes.slice(0, 4).map((p) => `${String(p.symbol || '').replace(/^(frx|cry)/i, '')} ${p.timeframe || ''}`).join(' · ')
                    : `${item.symbol || shortSymbol} ${item.tf || timeframe}`;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${
                        isCurrent ? 'border-emerald-500/70 bg-emerald-500/10' : 'border-border/60 hover:bg-muted/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (layoutManager?.loadLayout) {
                            layoutManager.loadLayout(item);
                          } else {
                            setLayoutName(item.name);
                            if (item.tf) onSelectTimeframe?.(item.tf);
                          }
                          setLoadLayoutModalOpen(false);
                          toast.success(`${isEn ? 'Loaded layout:' : 'Layout chargé :'} ${item.name}`);
                        }}
                        className="flex-1 flex items-center gap-3 text-left min-w-0 cursor-pointer"
                      >
                        <div className={`p-1.5 rounded-lg border ${isCurrent ? 'border-emerald-500 text-emerald-500 bg-emerald-500/10' : 'border-border bg-muted/40 text-foreground'}`}>
                          <LayoutGridIcon template={tpl} size={18} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold truncate">{item.name}</span>
                            {isCurrent && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-emerald-500 text-white font-bold shrink-0">
                                {isEn ? 'Active' : 'Actif'}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-muted-foreground truncate">
                            {tpl.label} · {formatLayoutRelativeTime(item.updatedAt, isEn)}
                          </div>
                          <div className="text-[10px] text-muted-foreground/80 truncate mt-0.5">
                            {panesPreview}
                          </div>
                        </div>
                      </button>
                      {!isCurrent && layoutManager?.deleteLayout && (
                        <button
                          type="button"
                          onClick={() => layoutManager.deleteLayout(item.id)}
                          title={isEn ? 'Delete layout' : 'Supprimer ce layout'}
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ==================== MODAL 2: SYMBOL SEARCH & PROVIDERS ==================== */}
      {symbolModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setSymbolModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b shrink-0">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={symbolQuery}
                onChange={(e) => setSymbolQuery(e.target.value)}
                placeholder={isEn ? 'Search symbol (e.g. EURUSD, XAUUSD, BTCUSD...)' : 'Rechercher une paire (ex: EURUSD, XAUUSD, BTCUSD...)'}
                className="flex-1 bg-transparent text-sm font-semibold focus:outline-none"
              />
              {symbolQuery && (
                <button type="button" onClick={() => setSymbolQuery('')} className="text-xs text-muted-foreground hover:text-foreground">Clear</button>
              )}
              <button type="button" onClick={() => setSymbolModalOpen(false)} className="p-1 rounded-lg hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 px-4 py-2 border-b bg-muted/20 shrink-0">
              {['FAVORITES', 'ALL', 'FOREX', 'METAL', 'INDEX', 'CRYPTO', 'SYNTHETIC'].map((cat) => {
                const favCount = cat === 'FAVORITES'
                  ? normalizedSymbols.filter((s) => isFavoriteMarket(s.symbol, favoriteMarkets)).length
                  : 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSymbolCatFilter(cat)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      symbolCatFilter === cat
                        ? (cat === 'FAVORITES' ? 'bg-amber-500 text-white' : 'bg-foreground text-background')
                        : 'bg-muted hover:bg-muted/80 text-foreground'
                    }`}
                  >
                    {cat === 'FAVORITES' ? (
                      <>
                        <Star className={`h-3 w-3 ${symbolCatFilter === cat ? 'fill-white text-white' : 'fill-amber-400 text-amber-400'}`} />
                        <span>{isEn ? 'Favorites' : 'Favoris'}</span>
                        <span className="text-[10px] opacity-80">({favCount})</span>
                      </>
                    ) : cat === 'ALL' ? (isEn ? 'All' : 'Tous') : cat}
                  </button>
                );
              })}
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="ml-auto h-7 rounded-full border bg-background px-2.5 text-xs font-medium"
              >
                <option value="All sources">All sources</option>
                {SYMBOL_PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/40">
              {/* Tous les marchés disponibles en premier pour ouverture immédiate */}
              <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/30">
                {symbolCatFilter === 'FAVORITES'
                  ? (isEn ? 'Favorite Markets' : 'Marchés préférés')
                  : (isEn ? 'All Markets' : 'Tous les marchés')}
              </div>
              {(() => {
                const filteredList = normalizedSymbols.filter((s) => {
                  if (symbolCatFilter === 'FAVORITES') {
                    if (!isFavoriteMarket(s.symbol, favoriteMarkets)) return false;
                  } else if (symbolCatFilter !== 'ALL' && s.category !== symbolCatFilter) {
                    return false;
                  }
                  if (!symbolQuery.trim()) return true;
                  const q = symbolQuery.toLowerCase();
                  return s.short.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.symbol.toLowerCase().includes(q);
                });
                if (filteredList.length === 0) {
                  return (
                    <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                      {symbolCatFilter === 'FAVORITES'
                        ? (isEn
                          ? 'No favorite markets yet. Click the star icon next to any market in any category to add it here.'
                          : 'Aucun marché préféré pour le moment. Cliquez sur l’étoile ★ devant une paire dans n’importe quelle catégorie pour l’ajouter ici.')
                        : (isEn ? 'No matching markets.' : 'Aucun marché trouvé.')}
                    </div>
                  );
                }
                return filteredList.map((s) => {
                  const isActive = canonicalMarketKey(s.symbol) === canonicalMarketKey(symbol);
                  const isFav = isFavoriteMarket(s.symbol, favoriteMarkets);
                  return (
                    <div
                      key={s.symbol}
                      className={`w-full flex items-center justify-between px-3 py-2 hover:bg-muted/60 transition-colors ${
                        isActive ? 'bg-primary/10' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => handleToggleFavoriteMarket(s.symbol, e)}
                        title={isFav ? (isEn ? 'Remove from favorites' : 'Retirer des favoris') : (isEn ? 'Add to favorites' : 'Ajouter aux favoris')}
                        className="p-1.5 mr-1 rounded-md hover:bg-muted cursor-pointer shrink-0"
                      >
                        <Star className={`h-4 w-4 transition-colors ${isFav ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground hover:text-amber-400'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSymbol?.(s.symbol);
                          setSymbolModalOpen(false);
                        }}
                        className="flex-1 flex items-center justify-between text-left py-0.5 cursor-pointer min-w-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-bold text-foreground shrink-0">{s.short}</span>
                          <span className="text-[11px] text-muted-foreground truncate">{s.name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-semibold shrink-0">{s.category}</span>
                        </div>
                        {selectedSource && <span className="text-xs text-muted-foreground ml-2 shrink-0">{selectedSource}</span>}
                      </button>
                    </div>
                  );
                });
              })()}

              {/* Fournisseurs pour la paire courante */}
              {(symbolCatFilter === 'ALL' && (symbolQuery.trim() === '' || shortSymbol.includes(symbolQuery.toUpperCase()))) && (
                <>
                  <div className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/30">
                    {shortSymbol} — {isEn ? 'Available Providers' : 'Fournisseurs disponibles'}
                  </div>
                  {SYMBOL_PROVIDERS.filter((p) => sourceFilter === 'All sources' || sourceFilter === p.id).map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => {
                        setSelectedSource(prov.label);
                        setSymbolModalOpen(false);
                        toast.success(`${shortSymbol} (${prov.label})`);
                      }}
                      className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/60 text-left transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-primary">{shortSymbol}</div>
                        <div className="text-[11px] text-muted-foreground">{symbolName || shortSymbol} · {prov.desc}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-muted-foreground">{prov.label}</span>
                        <span className="h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white" style={{ backgroundColor: prov.badgeColor }}>
                          {prov.label.slice(0, 2)}
                        </span>
                      </div>
                    </button>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ==================== MODAL 4: COMPARE OR ADD SYMBOL (+) ==================== */}
      {compareModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          data-chart-dropdown
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setCompareModalOpen(false)}
        >
          <div className="w-full max-w-xl max-h-[85dvh] flex flex-col rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 border-b shrink-0">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                value={compareQuery}
                onChange={(e) => setCompareQuery(e.target.value)}
                placeholder="Symbol, ISIN, or CUSIP"
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button type="button" onClick={() => setCompareModalOpen(false)} className="p-1 rounded-lg hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground shrink-0">
              RECENT SYMBOLS
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-border/40">
              {RECENT_COMPARE_SYMBOLS.concat(normalizedSymbols)
                .filter((item, idx, arr) => arr.findIndex((x) => x.short === item.short) === idx)
                .filter((item) => !compareQuery.trim() || item.short.toLowerCase().includes(compareQuery.toLowerCase()) || item.name.toLowerCase().includes(compareQuery.toLowerCase()))
                .map((item) => (
                  <button
                    key={item.short}
                    type="button"
                    onClick={() => {
                      const match = normalizedSymbols.find((n) => n.short === item.short || canonicalMarketKey(n.symbol) === canonicalMarketKey(item.symbol));
                      if (match) {
                        onSelectSymbol?.(match.symbol);
                        toast.success(`${isEn ? 'Switched to' : 'Symbole sélectionné :'} ${match.short}`);
                      } else if (item.symbol) {
                        onSelectSymbol?.(item.symbol);
                        toast.success(`${isEn ? 'Switched to' : 'Symbole sélectionné :'} ${item.short}`);
                      } else {
                        toast.info(`${item.short} (${item.source || 'Market'})`);
                      }
                      setCompareModalOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/60 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="h-7 w-7 rounded-full bg-primary/15 text-primary font-bold text-[10px] flex items-center justify-center">
                        {item.short.slice(0, 3)}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-foreground">{item.short}</div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                          <span>{item.name}</span>
                          <span className="text-[9px] px-1 rounded bg-muted font-semibold">{item.category}</span>
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-muted-foreground">{item.source && item.source !== 'Deriv' ? item.source : item.category}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ==================== MODAL 7: INDICATORS & TEMPLATES ==================== */}
      {indModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3" onClick={() => setIndModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <div className="flex bg-muted p-1 rounded-lg flex-1 mr-3">
                <button
                  type="button"
                  onClick={() => setIndTab('indicators')}
                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-colors ${indTab === 'indicators' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground'}`}
                >
                  Indicators
                </button>
                <button
                  type="button"
                  onClick={() => setIndTab('templates')}
                  className={`flex-1 py-1 rounded-md text-xs font-bold transition-colors ${indTab === 'templates' ? 'bg-background shadow-xs text-foreground' : 'text-muted-foreground'}`}
                >
                  Templates
                </button>
              </div>
              <button type="button" onClick={() => setIndModalOpen(false)} className="p-1 rounded-lg hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>

            {indTab === 'indicators' ? (
              <div className="p-3 space-y-3 max-h-[65vh] overflow-y-auto">
                <div className="flex items-center gap-2 rounded-lg border bg-background px-2.5 py-1.5">
                  <Search className="h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={indSearch}
                    onChange={(e) => setIndSearch(e.target.value)}
                    placeholder={isEn ? 'Search indicator...' : 'Rechercher un indicateur...'}
                    className="flex-1 bg-transparent text-xs focus:outline-none"
                  />
                </div>
                {orderflowManager && (
                  <div className="space-y-1.5 pb-2 border-b">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400 flex items-center gap-1">
                        <Crown className="h-3 w-3" /> {isEn ? 'ORDERFLOW & LIQUIDITY (PRO)' : 'ORDERFLOW & LIQUIDITÉ (PRO)'}
                      </span>
                      <button
                        type="button"
                        onClick={() => { setIndModalOpen(false); orderflowManager.openGuide('orderbook'); }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        <HelpCircle className="h-3 w-3" /> {isEn ? 'How to use?' : 'Guide complet'}
                      </button>
                    </div>
                    {PRO_ORDERFLOW_TOOLS
                      .filter((t) => !indSearch.trim() || `${t.name} ${t.nameFr} ${t.subtitleFr}`.toLowerCase().includes(indSearch.toLowerCase()))
                      .map((tool) => {
                        const Icon = tool.icon;
                        const isActive = Boolean(orderflowManager.activeTools?.[tool.id]);
                        return (
                          <div
                            key={tool.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors ${
                              isActive ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold' : 'hover:bg-muted'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => orderflowManager.toggleTool(tool.id)}
                              className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer"
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: tool.accent }} />
                              <span className="truncate">{isEn ? tool.name : tool.nameFr}</span>
                              {!orderflowManager.isPaidUser && <Lock className="h-3 w-3 text-amber-500 shrink-0" />}
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => { setIndModalOpen(false); orderflowManager.openGuide(tool.id); }}
                                title={isEn ? `Guide: ${tool.name}` : `Guide : ${tool.nameFr}`}
                                className="p-1 rounded hover:bg-background text-muted-foreground hover:text-primary cursor-pointer"
                              >
                                <HelpCircle className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => orderflowManager.toggleTool(tool.id)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                  isActive
                                    ? 'bg-emerald-600 text-white'
                                    : orderflowManager.isPaidUser
                                      ? 'bg-muted text-foreground'
                                      : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {isActive ? <Check className="h-3 w-3" /> : 'PRO'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
                <div className="text-[10px] font-bold uppercase text-muted-foreground">FAVORITE INDICATORS</div>
                <div className="space-y-1">
                  {[
                    { key: 'RSI', label: 'Relative strength index (RSI)' },
                    { key: 'ICT_KZ', label: 'ICT Kill Zones (Sessions)' },
                    { key: 'EMA', label: 'Exponential Moving Average (EMA)' },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleToggleIndicator(item.key)}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        activeIndicators[item.key] ? 'bg-primary/15 text-primary font-bold' : 'hover:bg-muted'
                      }`}
                    >
                      <span className="flex items-center gap-2"><Star className="h-3.5 w-3.5 text-amber-500" /> {item.label}</span>
                      {activeIndicators[item.key] && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
                <div className="text-[10px] font-bold uppercase text-muted-foreground pt-1 border-t">ALL INDICATORS</div>
                <div className="space-y-1">
                  {[...MAIN_INDICATORS, ...SUB_INDICATORS]
                    .filter((k) => !indSearch.trim() || (INDICATOR_LABELS[k] || k).toLowerCase().includes(indSearch.toLowerCase()))
                    .map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleToggleIndicator(k)}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors ${
                          activeIndicators[k] ? 'bg-primary/15 text-primary font-bold' : 'hover:bg-muted'
                        }`}
                      >
                        <span>{INDICATOR_LABELS[k] || k}</span>
                        {activeIndicators[k] && <Check className="h-3.5 w-3.5" />}
                      </button>
                    ))}
                </div>
              </div>
            ) : (
              <div className="p-3 space-y-2.5 max-h-[65vh] overflow-y-auto">
                <Button size="sm" onClick={handleSaveIndicatorTemplate} className="w-full h-8 text-xs font-bold gap-1.5">
                  <Plus className="h-3.5 w-3.5" /> {isEn ? 'Save Indicator Template' : 'Enregistrer le modèle actuel'}
                </Button>
                <div className="space-y-1">
                  {savedIndTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleApplyIndicatorTemplate(tpl)}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-lg border hover:bg-muted text-left text-xs"
                    >
                      <div>
                        <div className="font-bold">{tpl.name}</div>
                        <div className="text-[10px] text-muted-foreground">{tpl.list.join(', ')}</div>
                      </div>
                      <Layers className="h-3.5 w-3.5 text-primary" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL: QUICK SEARCH ==================== */}
      {quickSearchOpen && (
        <div className="fixed inset-0 z-[120] flex items-start justify-center pt-16 bg-black/55 backdrop-blur-xs p-3" onClick={() => setQuickSearchOpen(false)}>
          <div className="w-full max-w-lg rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 py-3 border-b">
              <Zap className="h-4 w-4 text-amber-500" />
              <input
                type="text"
                autoFocus
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder={isEn ? 'Quick search: symbol, indicator, settings, alert...' : 'Recherche rapide : paire, indicateur, paramètres, alerte...'}
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button type="button" onClick={() => setQuickSearchOpen(false)} className="p-1 rounded-lg hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="max-h-72 overflow-y-auto p-2 space-y-1 text-xs">
              {[
                { label: isEn ? 'Open Chart Settings' : 'Ouvrir les paramètres', action: () => { setQuickSearchOpen(false); openSettings(); } },
                { label: isEn ? 'Create Price Alert' : 'Créer une alerte de prix', action: () => { setQuickSearchOpen(false); onOpenAlertModal?.(); } },
                { label: isEn ? 'Take Snapshot (PNG)' : 'Prendre une capture (PNG)', action: () => { setQuickSearchOpen(false); handleTakeSnapshot(); } },
                { label: isEn ? 'Toggle Fullscreen' : 'Basculer plein écran', action: () => { setQuickSearchOpen(false); onToggleFullscreen?.(); } },
                ...normalizedSymbols.slice(0, 6).map((s) => ({
                  label: `${isEn ? 'Switch Symbol:' : 'Paire :'} ${s.short} (${s.name})`,
                  action: () => { onSelectSymbol?.(s.symbol); setQuickSearchOpen(false); },
                })),
                ...[...MAIN_INDICATORS, ...SUB_INDICATORS].map((k) => ({
                  label: `${isEn ? 'Toggle Indicator:' : 'Indicateur :'} ${INDICATOR_LABELS[k] || k}`,
                  action: () => { handleToggleIndicator(k); setQuickSearchOpen(false); },
                })),
              ]
                .filter((x) => !quickQuery.trim() || x.label.toLowerCase().includes(quickQuery.toLowerCase()))
                .map((x, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={x.action}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
                  >
                    {x.label}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: ANALYSIS (Technicals, Seasonals, News, Community) ==================== */}
      {analysisModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3" onClick={() => setAnalysisModal(null)}>
          <div className="w-full max-w-lg rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h3 className="text-sm font-bold flex items-center gap-2">
                {analysisModal === 'technicals' && <><Sliders className="h-4 w-4 text-primary" /> Technicals — {shortSymbol} ({timeframe})</>}
                {analysisModal === 'seasonals' && <><Calendar className="h-4 w-4 text-primary" /> Seasonals — {shortSymbol}</>}
                {analysisModal === 'news' && <><Newspaper className="h-4 w-4 text-primary" /> Market News — {shortSymbol}</>}
                {analysisModal === 'community' && <><Users className="h-4 w-4 text-primary" /> Community Ideas — {shortSymbol}</>}
              </h3>
              <button type="button" onClick={() => setAnalysisModal(null)} className="p-1 rounded-lg hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-4 space-y-3 text-xs max-h-[65vh] overflow-y-auto">
              {analysisModal === 'technicals' && (
                <>
                  <div className="rounded-xl border p-3 text-center bg-muted/20">
                    <div className="text-[11px] text-muted-foreground uppercase font-semibold">Technical Summary</div>
                    <div className={`text-lg font-extrabold mt-1 ${
                      techSummary.verdict.includes('Buy') ? 'text-emerald-500' : techSummary.verdict.includes('Sell') ? 'text-red-500' : 'text-amber-500'
                    }`}>
                      {techSummary.verdict}
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-3 text-[11px]">
                      <div className="rounded bg-red-500/10 text-red-500 p-1.5 font-bold">Sell: {techSummary.sellCount}</div>
                      <div className="rounded bg-muted p-1.5 font-bold">Neutral: {techSummary.neutralCount}</div>
                      <div className="rounded bg-emerald-500/10 text-emerald-500 p-1.5 font-bold">Buy: {techSummary.buyCount}</div>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between p-2 rounded border"><span>RSI (14)</span><span className="font-mono font-bold">{techSummary.rsi.toFixed(2)}</span></div>
                    <div className="flex justify-between p-2 rounded border"><span>SMA (20)</span><span className="font-mono font-bold">{techSummary.ma20 ? techSummary.ma20.toFixed(5) : '—'}</span></div>
                    <div className="flex justify-between p-2 rounded border"><span>SMA (50)</span><span className="font-mono font-bold">{techSummary.ma50 ? techSummary.ma50.toFixed(5) : '—'}</span></div>
                  </div>
                </>
              )}
              {analysisModal === 'seasonals' && (
                <div className="space-y-2">
                  <p className="text-muted-foreground">
                    {isEn ? `Monthly seasonal tendency for ${shortSymbol}:` : `Tendance saisonnière mensuelle pour ${shortSymbol} :`}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, idx) => {
                      const val = (((shortSymbol.charCodeAt(0) + idx * 7) % 9) - 4) * 0.45;
                      return (
                        <div key={m} className={`rounded-lg border p-2 text-center ${val >= 0 ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
                          <div className="font-bold">{m}</div>
                          <div className={`font-mono text-[11px] font-bold ${val >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                            {val >= 0 ? '+' : ''}{val.toFixed(2)}%
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {analysisModal === 'news' && (
                <div className="space-y-2">
                  {[
                    { time: '14:30 UTC', title: 'US Non-Farm Payrolls / CPI Volatility Watch', impact: 'HIGH' },
                    { time: '16:00 UTC', title: 'Central Bank Policy Rate Outlook & Liquidity', impact: 'MEDIUM' },
                    { time: '19:00 UTC', title: `${shortSymbol} Session Close Positioning`, impact: 'LOW' },
                  ].map((n, i) => (
                    <div key={i} className="rounded-lg border p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">{n.title}</div>
                        <div className="text-[11px] text-muted-foreground">{n.time}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        n.impact === 'HIGH' ? 'bg-red-500/15 text-red-500' : n.impact === 'MEDIUM' ? 'bg-amber-500/15 text-amber-500' : 'bg-muted text-muted-foreground'
                      }`}>{n.impact}</span>
                    </div>
                  ))}
                </div>
              )}
              {analysisModal === 'community' && (
                <div className="space-y-2.5">
                  <Button size="sm" onClick={() => { setAnalysisModal(null); setIdeaModalOpen(true); }} className="w-full h-8 text-xs font-bold gap-1.5">
                    <Lightbulb className="h-3.5 w-3.5" /> {isEn ? 'Publish a New Idea' : 'Publier une nouvelle idée'}
                  </Button>
                  {communityIdeas.length === 0 ? (
                    <p className="text-center text-muted-foreground py-4">{isEn ? 'No ideas yet. Share your first analysis!' : 'Aucune idée publiée pour le moment.'}</p>
                  ) : (
                    communityIdeas.map((idea) => (
                      <div key={idea.id} className="rounded-lg border p-2.5 space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold">{idea.symbol} · {idea.timeframe} — {idea.title}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${idea.bias === 'Long' ? 'bg-emerald-500/15 text-emerald-500' : 'bg-red-500/15 text-red-500'}`}>
                            {idea.bias}
                          </span>
                        </div>
                        {idea.notes && <p className="text-muted-foreground">{idea.notes}</p>}
                        <div className="text-[10px] text-muted-foreground">{idea.createdAt}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL 14: SHARE IDEA ==================== */}
      {ideaModalOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3" onClick={() => setIdeaModalOpen(false)}>
          <form onSubmit={handlePublishIdea} className="w-full max-w-md rounded-2xl border bg-card text-card-foreground shadow-2xl p-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-bold flex items-center gap-2"><Lightbulb className="h-4 w-4 text-amber-500" /> Share your idea ({shortSymbol} {timeframe})</h3>
              <button type="button" onClick={() => setIdeaModalOpen(false)} className="p-1 rounded-lg hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">{isEn ? 'Idea Title' : 'Titre de l’idée'}</label>
              <input
                type="text"
                required
                value={ideaTitle}
                onChange={(e) => setIdeaTitle(e.target.value)}
                placeholder="ex: BOS + Order Block Short Setup"
                className="w-full h-9 rounded-lg border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">{isEn ? 'Bias' : 'Direction'}</label>
              <div className="grid grid-cols-3 gap-1.5">
                {['Long', 'Short', 'Neutral'].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setIdeaBias(b)}
                    className={`h-8 rounded-lg border text-xs font-bold ${ideaBias === b ? 'bg-foreground text-background' : 'bg-background'}`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">{isEn ? 'Analysis Description' : 'Description de l’analyse'}</label>
              <textarea
                rows={3}
                value={ideaText}
                onChange={(e) => setIdeaText(e.target.value)}
                placeholder={isEn ? 'Explain your entry, SL, TP...' : 'Expliquez votre point d’entrée, SL, TP...'}
                className="w-full rounded-lg border bg-background p-2.5 text-xs resize-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button type="button" size="sm" variant="outline" onClick={() => setIdeaModalOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm">Publish Idea</Button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== MODAL 11: SETTINGS TRADINGVIEW COMPLET (7 ONGLETS) ==================== */}
      {settingsOpen && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 backdrop-blur-xs p-2 sm:p-4" onClick={() => setSettingsOpen(false)}>
          <div
            className="w-full max-w-[660px] rounded-2xl border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold">Settings</h3>
              <button type="button" onClick={() => setSettingsOpen(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body: Sidebar Left + Content Right */}
            <div className="flex flex-1 min-h-0 flex-col sm:flex-row">
              {/* Left Sidebar */}
              <div className="sm:w-48 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 p-2 flex sm:flex-col gap-1 overflow-x-auto shrink-0">
                {[
                  { id: 'symbol', label: 'Symbol', Icon: BarChart2 },
                  { id: 'status', label: 'Status line', Icon: Sliders },
                  { id: 'scales', label: 'Scales and lines', Icon: TrendingUp },
                  { id: 'canvas', label: 'Canvas', Icon: Edit3 },
                  { id: 'trading', label: 'Trading', Icon: ArrowUpCircle },
                  { id: 'alerts', label: 'Alerts', Icon: Bell },
                  { id: 'events', label: 'Events', Icon: Calendar },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSettingsTab(id)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs sm:text-sm whitespace-nowrap transition-colors ${
                      settingsTab === id
                        ? 'bg-slate-100 dark:bg-slate-800 font-bold text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {/* Right Panel */}
              <div className="flex-1 p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
                {settingsTab === 'symbol' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">CANDLES</div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.colorBarsPrevClose} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, colorBarsPrevClose: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Color bars based on previous close</span>
                    </label>
                    <div className="flex items-center justify-between max-w-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.showBody} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, showBody: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Body</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={draftColors.upColor} onChange={(e) => setDraftColors({ ...draftColors, upColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                        <input type="color" value={draftColors.downColor} onChange={(e) => setDraftColors({ ...draftColors, downColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between max-w-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.showBorders} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, showBorders: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Borders</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={draftColors.upBorderColor} onChange={(e) => setDraftColors({ ...draftColors, upBorderColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                        <input type="color" value={draftColors.downBorderColor} onChange={(e) => setDraftColors({ ...draftColors, downBorderColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between max-w-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.showWick} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, showWick: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Wick</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input type="color" value={draftColors.upWickColor} onChange={(e) => setDraftColors({ ...draftColors, upWickColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                        <input type="color" value={draftColors.downWickColor} onChange={(e) => setDraftColors({ ...draftColors, downWickColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between max-w-xs">
                      <span>{isEn ? 'Price line' : 'Ligne des prix'}</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={/^#[0-9a-f]{6}$/i.test(draftColors.priceLineColor || '') ? draftColors.priceLineColor : '#2962ff'}
                          onChange={(e) => setDraftColors({ ...draftColors, priceLineColor: e.target.value })}
                          className="h-7 w-7 rounded border cursor-pointer"
                          title={isEn ? 'Price line color' : 'Couleur de la ligne des prix'}
                        />
                        <button
                          type="button"
                          onClick={() => setDraftColors({ ...draftColors, priceLineColor: '' })}
                          className={`px-2 h-7 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                            !draftColors.priceLineColor ? 'bg-foreground text-background border-foreground' : 'hover:bg-muted text-muted-foreground'
                          }`}
                          title={isEn ? 'Follow candle colors (auto contrast)' : 'Suivre les bougies (contraste auto)'}
                        >
                          Auto
                        </button>
                      </div>
                    </div>

                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-2">DATA MODIFICATION</div>
                    <div className="flex items-center justify-between max-w-xs">
                      <span>Precision</span>
                      <select value={draftTvSettings.precision} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, precision: e.target.value })} className="h-8 w-40 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Default">Default</option>
                        <option value="2">1/100</option>
                        <option value="3">1/1000</option>
                        <option value="4">1/10000</option>
                        <option value="5">1/100000</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between max-w-xs">
                      <span>Timezone</span>
                      <select value={draftTvSettings.timezone} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, timezone: e.target.value })} className="h-8 w-40 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="America/New_York">(UTC-5) New York</option>
                        <option value="Europe/London">(UTC+0) London</option>
                        <option value="Europe/Paris">(UTC+1) Paris</option>
                        <option value="Europe/Berlin">(UTC+2) Berlin</option>
                        <option value="Asia/Tokyo">(UTC+9) Tokyo</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>
                  </>
                )}

                {settingsTab === 'status' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">INSTRUMENT</div>
                    {[
                      { key: 'statusLogo', label: 'Logo' },
                      { key: 'statusOpenMarket', label: 'Open market status' },
                      { key: 'statusChartValues', label: 'Chart values' },
                      { key: 'statusBarChange', label: 'Bar change values' },
                      { key: 'statusVolume', label: 'Volume' },
                      { key: 'statusLastDayChange', label: 'Last day change values' },
                      { key: 'statusBuySellButtons', label: 'Buy/sell buttons' },
                    ].map((item) => (
                      <label key={item.key} className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={Boolean(draftTvSettings[item.key])} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, [item.key]: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>{item.label}</span>
                      </label>
                    ))}
                    <div className="flex items-center justify-between max-w-xs">
                      <span>Title</span>
                      <select value={draftTvSettings.statusTitle} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, statusTitle: e.target.value })} className="h-8 w-36 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Name">Name</option>
                        <option value="Description">Description</option>
                        <option value="Ticker">Ticker</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between max-w-xs">
                      <span>Background opacity</span>
                      <input type="range" min="0" max="100" value={draftTvSettings.statusBgOpacity} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, statusBgOpacity: Number(e.target.value) })} className="w-36 accent-blue-600" />
                    </div>
                  </>
                )}

                {settingsTab === 'scales' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">PRICE SCALE</div>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Currency and Unit</span>
                      <select value={draftTvSettings.currencyAndUnit} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, currencyAndUnit: e.target.value })} className="h-8 w-44 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Always visible">Always visible</option>
                        <option value="Visible on mouse over">Visible on mouse over</option>
                        <option value="Always invisible">Always invisible</option>
                      </select>
                    </div>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Scale modes (A and L)</span>
                      <select value={draftTvSettings.scaleModes} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, scaleModes: e.target.value })} className="h-8 w-44 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Visible on mouse over">Visible on mouse over</option>
                        <option value="Always visible">Always visible</option>
                        <option value="Always invisible">Always invisible</option>
                      </select>
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.lockPriceToBar} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, lockPriceToBar: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Lock price to bar ratio</span>
                    </label>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Scales placement</span>
                      <select value={draftTvSettings.scalesPlacement} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, scalesPlacement: e.target.value })} className="h-8 w-44 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Auto">Auto</option>
                        <option value="Right">Right</option>
                        <option value="Left">Left</option>
                      </select>
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-2">PRICE LABELS & LINES</div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.noOverlappingLabels} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, noOverlappingLabels: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>No overlapping labels</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.plusButton} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, plusButton: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Plus button</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.countdownToBarClose} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, countdownToBarClose: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Countdown to bar close</span>
                    </label>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Symbol</span>
                      <select value={draftTvSettings.symbolLabelMode} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, symbolLabelMode: e.target.value })} className="h-8 w-44 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Name, value, line">Name, value, line</option>
                        <option value="Value, line">Value, line</option>
                        <option value="Name, value">Name, value</option>
                      </select>
                    </div>
                  </>
                )}

                {settingsTab === 'canvas' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">CHART BASIC STYLES</div>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Background</span>
                      <div className="flex items-center gap-2">
                        <select value={draftTvSettings.bgMode} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, bgMode: e.target.value })} className="h-8 w-32 rounded-lg border bg-transparent px-2 text-xs">
                          <option value="Solid">Solid</option>
                          <option value="Gradient">Gradient</option>
                        </select>
                        <input type="color" value={draftColors.bgColor} onChange={(e) => setDraftColors({ ...draftColors, bgColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                      </div>
                    </div>
                    <div className="flex items-center justify-between max-w-sm">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.vertGridEnabled} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, vertGridEnabled: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Vertical grid lines</span>
                      </label>
                      <input type="color" value={draftColors.gridColor?.startsWith('#') ? draftColors.gridColor : '#334155'} onChange={(e) => setDraftColors({ ...draftColors, gridColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                    </div>
                    <div className="flex items-center justify-between max-w-sm">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.horizGridEnabled} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, horizGridEnabled: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Horizontal grid lines</span>
                      </label>
                      <input type="color" value={draftColors.gridColor?.startsWith('#') ? draftColors.gridColor : '#334155'} onChange={(e) => setDraftColors({ ...draftColors, gridColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                    </div>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Crosshair</span>
                      <input type="color" value={draftColors.crosshairColor?.startsWith('#') ? draftColors.crosshairColor : '#6b7280'} onChange={(e) => setDraftColors({ ...draftColors, crosshairColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                    </div>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Watermark</span>
                      <select value={draftTvSettings.watermarkMode} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, watermarkMode: e.target.value })} className="h-8 w-40 rounded-lg border bg-transparent px-2 text-xs">
                        <option value="Symbol">Symbol</option>
                        <option value="Replay mode">Replay mode</option>
                        <option value="None">None</option>
                      </select>
                    </div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-2">SCALES</div>
                    <div className="flex items-center justify-between max-w-sm">
                      <span>Text</span>
                      <div className="flex items-center gap-2">
                        <input type="color" value={draftColors.textColor?.startsWith('#') ? draftColors.textColor : '#9ca3af'} onChange={(e) => setDraftColors({ ...draftColors, textColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                        <select value={draftTvSettings.scalesTextSize} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, scalesTextSize: Number(e.target.value) })} className="h-8 w-20 rounded-lg border bg-transparent px-2 text-xs">
                          {[10, 11, 12, 13, 14, 16].map((sz) => <option key={sz} value={sz}>{sz}</option>)}
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {settingsTab === 'trading' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">GENERAL</div>
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.statusBuySellButtons} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, statusBuySellButtons: e.target.checked })} className="h-4 w-4 mt-0.5 accent-slate-900 dark:accent-white" />
                      <div>
                        <div>Buy/sell buttons</div>
                        <div className="text-[11px] text-slate-500">Displays buy and sell buttons directly on the chart</div>
                      </div>
                    </label>
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.oneClickTrading} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, oneClickTrading: e.target.checked })} className="h-4 w-4 mt-0.5 accent-slate-900 dark:accent-white" />
                      <div>
                        <div>One-click trading</div>
                        <div className="text-[11px] text-slate-500">Instantly place, edit, cancel orders, or close positions without confirmation</div>
                      </div>
                    </label>
                    <div className="flex items-center justify-between max-w-sm">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.executionSound} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, executionSound: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Execution sound</span>
                      </label>
                      <input type="range" min="0" max="100" value={draftTvSettings.executionSoundVol} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, executionSoundVol: Number(e.target.value) })} className="w-32" />
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.onlyRejectionNotifs} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, onlyRejectionNotifs: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Show only rejection notifications</span>
                    </label>

                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-2">APPEARANCE</div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.showPositionsAndOrders} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, showPositionsAndOrders: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Positions and orders</span>
                    </label>
                    <label className="flex items-start gap-2.5 cursor-pointer pl-5">
                      <input type="checkbox" checked={draftTvSettings.reversePositionBtn} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, reversePositionBtn: e.target.checked })} className="h-4 w-4 mt-0.5 accent-slate-900 dark:accent-white" />
                      <div>
                        <div>Reverse position button</div>
                        <div className="text-[11px] text-slate-500">Adds the reverse button next to the open position on the chart</div>
                      </div>
                    </label>
                  </>
                )}

                {settingsTab === 'alerts' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">CHART LINE VISIBILITY</div>
                    <div className="flex items-center justify-between max-w-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.alertLines} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, alertLines: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Alert lines</span>
                      </label>
                      <input type="color" value={draftTvSettings.alertLineColor} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, alertLineColor: e.target.value })} className="h-7 w-7 rounded border cursor-pointer" />
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.onlyActiveAlerts} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, onlyActiveAlerts: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Only active alerts</span>
                    </label>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 pt-2">NOTIFICATIONS</div>
                    <div className="flex items-center justify-between max-w-sm">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input type="checkbox" checked={draftTvSettings.alertVolumeEnabled} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, alertVolumeEnabled: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                        <span>Alert volume</span>
                      </label>
                      <input type="range" min="0" max="100" value={draftTvSettings.alertVolume} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, alertVolume: Number(e.target.value) })} className="w-36 accent-slate-900 dark:accent-white" />
                    </div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.autoHideToasts} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, autoHideToasts: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Automatically hide toasts</span>
                    </label>
                  </>
                )}

                {settingsTab === 'events' && (
                  <>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">EVENTS</div>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.showIdeas} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, showIdeas: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Ideas</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.showEconomicEvents} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, showEconomicEvents: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Economic events</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer pl-5">
                      <input type="checkbox" checked={draftTvSettings.onlyFutureEvents} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, onlyFutureEvents: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Only future events</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer pl-5">
                      <input type="checkbox" checked={draftTvSettings.eventsBreaks} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, eventsBreaks: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Events breaks</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.latestNews} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, latestNews: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>Latest news</span>
                    </label>
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input type="checkbox" checked={draftTvSettings.newsNotification} onChange={(e) => setDraftTvSettings({ ...draftTvSettings, newsNotification: e.target.checked })} className="h-4 w-4 accent-slate-900 dark:accent-white" />
                      <span>News notification</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            {/* Footer: Template v | Cancel | Ok */}
            <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-2">
                <select
                  onChange={(e) => {
                    const key = e.target.value;
                    if (!key) return;
                    if (key === 'reset') {
                      setDraftTvSettings(DEFAULT_TV_SETTINGS);
                      setDraftColors({ ...DEFAULT_CHART_PRESETS.tradingview_dark });
                      onResetStyles?.();
                    } else if (DEFAULT_CHART_PRESETS[key]) {
                      setDraftColors({ ...DEFAULT_CHART_PRESETS[key] });
                      onApplyPreset?.(key);
                    }
                    e.target.value = '';
                  }}
                  defaultValue=""
                  className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold"
                >
                  <option value="" disabled>Template</option>
                  <option value="tradingview_dark">TradingView Dark</option>
                  <option value="tradingview_light">TradingView Light</option>
                  <option value="mt5_classic">MetaTrader Classic</option>
                  <option value="reset">Apply Defaults</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSettingsOpen(false)}
                  className="h-9 px-4"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    applySettingsLive(draftColors, draftTvSettings);
                    setSettingsOpen(false);
                    toast.success(isEn ? 'Settings applied' : 'Paramètres appliqués');
                  }}
                  className="h-9 px-5 bg-slate-900 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 font-bold"
                >
                  Ok
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
