import React, { useState, useEffect, useRef } from 'react';
import {
  GripVertical, LayoutGrid, Plus, Pencil, Settings, AlarmClockPlus,
  Lock, Unlock, Trash2, MoreHorizontal, Layers, Copy, EyeOff,
  ChevronRight, ChevronDown, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguageStore } from '../../store/languageStore';

const TV_COLOR_PALETTE = [
  ['#ffffff', '#e0e3eb', '#b2b5be', '#9598a1', '#787b86', '#5d606b', '#434651', '#2a2e39', '#131722', '#000000'],
  ['#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#673ab7', '#9c27b0', '#e91e63'],
  ['#fccbcd', '#ffe0b2', '#fff9c4', '#c8e6c9', '#ace5dc', '#b2ebf2', '#bbd9fb', '#d1c4e9', '#e1bee7', '#f8bbd0'],
  ['#faa1a4', '#ffcc80', '#fff59d', '#a5d6a7', '#70ccbd', '#80deea', '#90bff9', '#b39ddb', '#ce93d8', '#f48fb1'],
  ['#f77c80', '#ffb74d', '#fff176', '#81c784', '#42bda8', '#4dd0e1', '#5b9cf6', '#9575cd', '#ba68c8', '#f06292'],
  ['#f7525f', '#ffa726', '#ffee58', '#66bb6a', '#22ab94', '#26c6da', '#3179f5', '#7e57c2', '#ab47bc', '#ec407a'],
  ['#b22833', '#f57c00', '#fbc02d', '#388e3c', '#056656', '#0097a7', '#1848cc', '#512da8', '#7b1fa2', '#c2185b'],
  ['#801922', '#e65100', '#f57f17', '#1b5e20', '#00332a', '#006064', '#0c3299', '#311b92', '#4a148c', '#880e4f'],
];

const FIB_TEMPLATE_STORAGE_KEY = 'lfx_fib_templates_v1';

const DEFAULT_FIB_LEVELS_FULL = [
  { level: 1, enabled: true, color: '#787b86' },
  { level: 0.236, enabled: false, color: '#f77c80' },
  { level: 0.382, enabled: false, color: '#ffb74d' },
  { level: 0.5, enabled: true, color: '#22ab94' },
  { level: 0.62, enabled: true, color: '#00897b' },
  { level: 0.705, enabled: true, color: '#2962ff' },
  { level: 0.79, enabled: true, color: '#00bcd4' },
  { level: 0, enabled: true, color: '#f23645' },
  { level: 1.272, enabled: false, color: '#ffb74d' },
  { level: 1.414, enabled: false, color: '#f77c80' },
  { level: 1.618, enabled: false, color: '#2962ff' },
  { level: 2, enabled: false, color: '#42bda8' },
  { level: 2.272, enabled: false, color: '#ffb74d' },
  { level: 2.414, enabled: false, color: '#81c784' },
  { level: 2.618, enabled: false, color: '#22ab94' },
  { level: 3, enabled: false, color: '#4dd0e1' },
  { level: 3.272, enabled: false, color: '#b2b5be' },
  { level: 3.414, enabled: false, color: '#5b9cf6' },
  { level: 3.618, enabled: false, color: '#ba68c8' },
  { level: 4, enabled: false, color: '#f77c80' },
  { level: 4.236, enabled: false, color: '#f06292' },
  { level: 4.272, enabled: false, color: '#ba68c8' },
  { level: 4.414, enabled: false, color: '#f06292' },
  { level: 4.618, enabled: false, color: '#ffb74d' },
  { level: 4.764, enabled: false, color: '#42bda8' },
];

const DEFAULT_VISIBILITY = {
  ticks: true,
  seconds: { enabled: true, min: 1, max: 59 },
  minutes: { enabled: true, min: 1, max: 59 },
  hours: { enabled: true, min: 1, max: 24 },
  days: { enabled: true, min: 1, max: 366 },
  weeks: { enabled: true, min: 1, max: 52 },
  months: { enabled: true, min: 1, max: 12 },
  ranges: true,
};

export default function FibToolbar({
  overlay,
  chartRef,
  onDelete,
  onDeselect,
  onAddAlert,
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const ext = overlay?.extendData || {};

  const [openMenu, setOpenMenu] = useState(null); // 'templates' | 'color' | 'width' | 'more' | null
  const [moreSubMenu, setMoreSubMenu] = useState(null); // 'visualOrder' | 'visibilityIntervals' | null
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('style'); // 'style' | 'coordinates' | 'visibility'
  const [alertModalOpen, setAlertModalOpen] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const barRef = useRef(null);
  const customColorRef = useRef(null);

  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      const raw = localStorage.getItem(FIB_TEMPLATE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  });
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [templateSaveName, setTemplateSaveName] = useState('');

  // États Style
  const [lineWidth, setLineWidth] = useState(Number(ext.lineWidth) || 2);
  const [useOneColor, setUseOneColor] = useState(Boolean(ext.useOneColor));
  const [lineColor, setLineColor] = useState(ext.lineColor || '#2962ff');
  const [showTrendLine, setShowTrendLine] = useState(ext.showTrendLine !== false);
  const [trendLineColor, setTrendLineColor] = useState(ext.trendLineColor || '#787b86');
  const [trendLineStyle, setTrendLineStyle] = useState(ext.trendLineStyle || 'dashed');
  const [levelsLineStyle, setLevelsLineStyle] = useState(ext.levelsLineStyle || 'solid');
  const [extendMode, setExtendMode] = useState(ext.extendMode || 'none');
  const [levels, setLevels] = useState(() =>
    Array.isArray(ext.levels) && ext.levels.length > 0 ? ext.levels : DEFAULT_FIB_LEVELS_FULL
  );
  const [showBackground, setShowBackground] = useState(Boolean(ext.showBackground));
  const [bgOpacity, setBgOpacity] = useState(ext.bgOpacity !== undefined ? Number(ext.bgOpacity) : 0.14);
  const [reverse, setReverse] = useState(Boolean(ext.reverse));
  const [showPrices, setShowPrices] = useState(Boolean(ext.showPrices));
  const [showLevels, setShowLevels] = useState(ext.showLevels !== false);
  const [levelsFormat, setLevelsFormat] = useState(ext.levelsFormat || 'Values');
  const [labelsAlignH, setLabelsAlignH] = useState(ext.labelsAlignH || 'Right');
  const [labelsAlignV, setLabelsAlignV] = useState(ext.labelsAlignV || 'Middle');
  const [fontSize, setFontSize] = useState(Number(ext.fontSize) || 12);
  const [logScale, setLogScale] = useState(Boolean(ext.logScale));

  // États Coordinates
  const [p1Price, setP1Price] = useState(overlay?.points?.[0]?.value ?? 0);
  const [p2Price, setP2Price] = useState(overlay?.points?.[1]?.value ?? 0);
  const [p1Bar, setP1Bar] = useState(overlay?.points?.[0]?.dataIndex ?? 0);
  const [p2Bar, setP2Bar] = useState(overlay?.points?.[1]?.dataIndex ?? 0);

  // États Visibility & Lock
  const [visibility, setVisibility] = useState(ext.visibility || DEFAULT_VISIBILITY);
  const [isLocked, setIsLocked] = useState(Boolean(overlay?.lock));
  const [alertLevelIdx, setAlertLevelIdx] = useState(0);

  useEffect(() => {
    if (!overlay) return;
    const e = overlay.extendData || {};
    setLineWidth(Number(e.lineWidth) || 2);
    setUseOneColor(Boolean(e.useOneColor));
    setLineColor(e.lineColor || '#2962ff');
    setShowTrendLine(e.showTrendLine !== false);
    setTrendLineColor(e.trendLineColor || '#787b86');
    setTrendLineStyle(e.trendLineStyle || 'dashed');
    setLevelsLineStyle(e.levelsLineStyle || 'solid');
    setExtendMode(e.extendMode || 'none');
    setLevels(Array.isArray(e.levels) && e.levels.length > 0 ? e.levels : DEFAULT_FIB_LEVELS_FULL);
    setShowBackground(Boolean(e.showBackground));
    setBgOpacity(e.bgOpacity !== undefined ? Number(e.bgOpacity) : 0.14);
    setReverse(Boolean(e.reverse));
    setShowPrices(Boolean(e.showPrices));
    setShowLevels(e.showLevels !== false);
    setLevelsFormat(e.levelsFormat || 'Values');
    setLabelsAlignH(e.labelsAlignH || 'Right');
    setLabelsAlignV(e.labelsAlignV || 'Middle');
    setFontSize(Number(e.fontSize) || 12);
    setLogScale(Boolean(e.logScale));
    setP1Price(overlay.points?.[0]?.value ?? 0);
    setP2Price(overlay.points?.[1]?.value ?? 0);
    setP1Bar(overlay.points?.[0]?.dataIndex ?? 0);
    setP2Bar(overlay.points?.[1]?.dataIndex ?? 0);
    setVisibility(e.visibility || DEFAULT_VISIBILITY);
    setIsLocked(Boolean(overlay.lock));
  }, [overlay?.id]);

  useEffect(() => {
    const onDocDown = (e) => {
      if (barRef.current && !barRef.current.contains(e.target)) {
        setOpenMenu(null);
        setMoreSubMenu(null);
      }
    };
    document.addEventListener('pointerdown', onDocDown);
    return () => document.removeEventListener('pointerdown', onDocDown);
  }, []);

  if (!overlay) return null;

  const patchOverlay = (extPatch = {}, pointsPatch = null, lockOverride = undefined) => {
    const chart = chartRef?.current;
    if (!chart || !overlay?.id) return;
    const nextExt = { ...(overlay.extendData || {}), ...extPatch };
    const payload = { id: overlay.id, extendData: nextExt };
    if (pointsPatch) payload.points = pointsPatch;
    if (lockOverride !== undefined) payload.lock = lockOverride;
    try {
      chart.overrideOverlay(payload);
      overlay.extendData = nextExt;
      if (pointsPatch) overlay.points = pointsPatch;
      if (lockOverride !== undefined) overlay.lock = lockOverride;
      chart.adjustPaneViewport?.(false, true, true, true, true);
      chart._lfxSaveDrawings?.();
    } catch (_) {}
  };

  const handleToggleLock = () => {
    const next = !isLocked;
    setIsLocked(next);
    patchOverlay({}, null, next);
    toast.info(next ? (isEn ? 'Fib retracement locked' : 'Fibonacci verrouillé') : (isEn ? 'Fib retracement unlocked' : 'Fibonacci déverrouillé'));
  };

  const handleApplyDefaultTemplate = () => {
    setLineWidth(2);
    setUseOneColor(false);
    setShowTrendLine(true);
    setTrendLineColor('#787b86');
    setTrendLineStyle('dashed');
    setLevelsLineStyle('solid');
    setExtendMode('none');
    setLevels(DEFAULT_FIB_LEVELS_FULL);
    setShowBackground(false);
    setReverse(false);
    setShowPrices(false);
    setShowLevels(true);
    setLevelsFormat('Values');
    setLabelsAlignH('Right');
    setLabelsAlignV('Middle');
    setFontSize(12);
    patchOverlay({
      lineWidth: 2,
      useOneColor: false,
      lineColor: undefined,
      showTrendLine: true,
      trendLineColor: '#787b86',
      trendLineStyle: 'dashed',
      levelsLineStyle: 'solid',
      extendMode: 'none',
      levels: DEFAULT_FIB_LEVELS_FULL,
      showBackground: false,
      reverse: false,
      showPrices: false,
      showLevels: true,
      levelsFormat: 'Values',
      labelsAlignH: 'Right',
      labelsAlignV: 'Middle',
      fontSize: 12,
    });
    setOpenMenu(null);
    toast.success(isEn ? 'Default template applied' : 'Modèle par défaut appliqué');
  };

  const handleSaveTemplate = () => {
    const name = templateSaveName.trim() || `Fib Template ${savedTemplates.length + 1}`;
    const tpl = {
      id: Date.now(),
      name,
      style: {
        lineWidth, useOneColor, lineColor, showTrendLine, trendLineColor, trendLineStyle,
        levelsLineStyle, extendMode, levels, showBackground, bgOpacity, reverse, showPrices,
        showLevels, levelsFormat, labelsAlignH, labelsAlignV, fontSize,
      },
    };
    const next = [tpl, ...savedTemplates].slice(0, 12);
    setSavedTemplates(next);
    try { localStorage.setItem(FIB_TEMPLATE_STORAGE_KEY, JSON.stringify(next)); } catch (_) {}
    setTemplateSaveName('');
    setShowSavePrompt(false);
    setOpenMenu(null);
    toast.success(`${isEn ? 'Template saved:' : 'Modèle enregistré :'} ${name}`);
  };

  const handleClone = () => {
    const chart = chartRef?.current;
    if (!chart || !overlay?.points?.length) return;
    try {
      const dataList = chart.getDataList?.() || [];
      const barMs = dataList.length > 1 ? Math.abs(dataList[1].timestamp - dataList[0].timestamp) : 3600000;
      const shiftedPoints = overlay.points.map((pt) => ({
        ...pt,
        timestamp: (pt.timestamp || Date.now()) + barMs * 4,
      }));
      chart.createOverlay({
        name: 'fibonacciLine',
        points: shiftedPoints,
        extendData: { ...(overlay.extendData || {}) },
      });
      chart._lfxSaveDrawings?.();
      setOpenMenu(null);
      toast.success(isEn ? 'Fib retracement cloned' : 'Fibonacci cloné');
    } catch (_) {}
  };

  const handleCopy = () => {
    try {
      const payload = JSON.stringify({ name: 'fibonacciLine', points: overlay.points, extendData: overlay.extendData });
      localStorage.setItem('lfx_clipboard_overlay_v1', payload);
      navigator.clipboard?.writeText?.(payload).catch(() => {});
      setOpenMenu(null);
      toast.success(isEn ? 'Copied to clipboard' : 'Copié dans le presse-papier');
    } catch (_) {}
  };

  const handleVisualOrder = (mode) => {
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      if (mode === 'front' || mode === 'forward') {
        const pts = [...(overlay.points || [])];
        const extCopy = { ...(overlay.extendData || {}) };
        chart.removeOverlay({ id: overlay.id });
        chart.createOverlay({ name: 'fibonacciLine', points: pts, extendData: extCopy });
        chart._lfxSaveDrawings?.();
      }
      setOpenMenu(null);
      setMoreSubMenu(null);
      toast.success(mode);
    } catch (_) {}
  };

  const handleHide = () => {
    patchOverlay({ hidden: true });
    setOpenMenu(null);
    onDeselect?.();
    toast.info(isEn ? 'Fib retracement hidden' : 'Fibonacci masqué');
  };

  const startDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX - dragOffset.x;
    const startY = e.clientY - dragOffset.y;
    try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch (_) {}
    const onMove = (ev) => {
      ev.preventDefault();
      setDragOffset({ x: ev.clientX - startX, y: ev.clientY - startY });
    };
    const onUp = (ev) => {
      try { ev?.currentTarget?.releasePointerCapture?.(ev.pointerId); } catch (_) {}
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const applySettingsModal = () => {
    const dataList = chartRef?.current?.getDataList?.() || [];
    const pt0Bar = dataList[Number(p1Bar)];
    const pt1Bar = dataList[Number(p2Bar)];
    const nextPoints = [
      { ...(overlay.points?.[0] || {}), value: Number(p1Price), ...(pt0Bar ? { timestamp: pt0Bar.timestamp, dataIndex: Number(p1Bar) } : {}) },
      { ...(overlay.points?.[1] || {}), value: Number(p2Price), ...(pt1Bar ? { timestamp: pt1Bar.timestamp, dataIndex: Number(p2Bar) } : {}) },
    ];
    patchOverlay(
      {
        lineWidth, useOneColor, lineColor, showTrendLine, trendLineColor, trendLineStyle,
        levelsLineStyle, extendMode, levels, showBackground, bgOpacity, reverse, showPrices,
        showLevels, levelsFormat, labelsAlignH, labelsAlignV, fontSize, logScale, visibility,
      },
      nextPoints
    );
    setSettingsOpen(false);
    toast.success(isEn ? 'Fib retracement updated' : 'Fibonacci mis à jour');
  };

  const enabledLevels = levels.filter((l) => l.enabled !== false);
  const p1Val = Number(overlay?.points?.[0]?.value ?? p1Price ?? 0);
  const p2Val = Number(overlay?.points?.[1]?.value ?? p2Price ?? 0);
  const alertOptions = enabledLevels.map((l) => {
    const ratio = reverse ? (1 - Number(l.level)) : Number(l.level);
    const price = p2Val + (p1Val - p2Val) * ratio;
    return { level: l.level, price };
  });

  return (
    <>
      {/* ==================== BARRE FLOTTANTE FIB RETRACEMENT TRADINGVIEW ==================== */}
      <div
        ref={barRef}
        style={{ transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)` }}
        className="pointer-events-auto absolute top-2 left-1/2 z-40 select-none"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center bg-card/95 text-card-foreground border border-border rounded-xl shadow-2xl px-1.5 py-1 gap-0.5 backdrop-blur-md">
          {/* Handle */}
          <button
            type="button"
            data-drag-handle
            onPointerDown={startDrag}
            style={{ touchAction: 'none' }}
            className="flex items-center justify-center h-8 w-7 text-muted-foreground/75 hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
            title={isEn ? 'Move toolbar' : 'Déplacer la barre'}
          >
            <GripVertical className="h-4 w-4" />
          </button>

          {/* 1. Template */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'templates' ? null : 'templates')}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'templates' ? 'bg-muted' : ''}`}
            title="Templates"
          >
            <LayoutGrid className="h-[18px] w-[18px]" />
          </button>

          {/* 2. Line tool colors */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'color' ? null : 'color')}
            className={`flex flex-col items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'color' ? 'bg-muted' : ''}`}
            title="Line tool colors"
          >
            <Pencil className="h-4 w-4" />
            <span
              className="w-4 h-1 rounded-full mt-0.5"
              style={{
                background: useOneColor ? lineColor : 'linear-gradient(90deg,#ef4444,#eab308,#22c55e,#3b82f6,#a855f7)',
              }}
            />
          </button>

          {/* 3. Line tool width */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'width' ? null : 'width')}
            className={`flex items-center gap-1.5 h-8 px-2.5 rounded-lg hover:bg-muted text-xs font-medium transition-colors cursor-pointer ${openMenu === 'width' ? 'bg-muted' : ''}`}
            title="Line tool width"
          >
            <span className="w-4 inline-block bg-current rounded-full" style={{ height: `${Math.min(4, lineWidth)}px` }} />
            <span>{lineWidth}px</span>
          </button>

          {/* 4. Settings */}
          <button
            type="button"
            onClick={() => { setOpenMenu(null); setSettingsTab('style'); setSettingsOpen(true); }}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer"
            title="Settings"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          {/* 5. Add Alert */}
          <button
            type="button"
            onClick={() => { setOpenMenu(null); setAlertModalOpen(true); }}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer"
            title="Add Alert"
          >
            <AlarmClockPlus className="h-[18px] w-[18px]" />
          </button>

          {/* 6. Lock */}
          <button
            type="button"
            onClick={handleToggleLock}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${isLocked ? 'text-amber-500 bg-amber-500/10' : ''}`}
            title={isLocked ? 'Unlock' : 'Lock'}
          >
            {isLocked ? <Lock className="h-[18px] w-[18px]" /> : <Unlock className="h-[18px] w-[18px]" />}
          </button>

          {/* 7. Remove */}
          <button
            type="button"
            onClick={() => onDelete?.()}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-destructive/15 hover:text-destructive transition-colors cursor-pointer"
            title="Remove"
          >
            <Trash2 className="h-[18px] w-[18px]" />
          </button>

          {/* 8. More */}
          <button
            type="button"
            onClick={() => { setOpenMenu(openMenu === 'more' ? null : 'more'); setMoreSubMenu(null); }}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'more' ? 'bg-muted' : ''}`}
            title="More"
          >
            <MoreHorizontal className="h-[18px] w-[18px]" />
          </button>
        </div>

        {/* ==================== POPOVERS ==================== */}
        {openMenu === 'templates' && (
          <div className="absolute left-4 top-full mt-1.5 w-64 rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-1.5 text-xs z-[130]">
            {showSavePrompt ? (
              <div className="p-2 space-y-2">
                <input
                  type="text"
                  autoFocus
                  value={templateSaveName}
                  onChange={(e) => setTemplateSaveName(e.target.value)}
                  placeholder={isEn ? 'Template name...' : 'Nom du modèle...'}
                  className="w-full h-8 px-2.5 rounded-lg border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setShowSavePrompt(false)} className="px-2.5 py-1 rounded border hover:bg-muted">Cancel</button>
                  <button type="button" onClick={handleSaveTemplate} className="px-2.5 py-1 rounded bg-foreground text-background font-semibold">Save</button>
                </div>
              </div>
            ) : (
              <>
                <button type="button" onClick={() => setShowSavePrompt(true)} className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium cursor-pointer">
                  Save Drawing Template As...
                </button>
                <button type="button" onClick={handleApplyDefaultTemplate} className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium cursor-pointer">
                  Apply Default Drawing Template
                </button>
                {savedTemplates.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-border/60 space-y-0.5">
                    {savedTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          patchOverlay(tpl.style);
                          setOpenMenu(null);
                          toast.success(tpl.name);
                        }}
                        className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted cursor-pointer"
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Line tool colors */}
        {openMenu === 'color' && (
          <div className="absolute left-12 top-full mt-1.5 w-[244px] rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-3 space-y-2.5 z-[130]">
            <div className="grid grid-cols-10 gap-1">
              {TV_COLOR_PALETTE.flat().map((hex, i) => (
                <button
                  key={`${hex}-${i}`}
                  type="button"
                  onClick={() => {
                    setUseOneColor(true);
                    setLineColor(hex);
                    patchOverlay({ useOneColor: true, lineColor: hex });
                  }}
                  className={`h-5 w-5 rounded-[4px] border transition-transform hover:scale-110 cursor-pointer ${
                    useOneColor && lineColor.toLowerCase() === hex.toLowerCase() ? 'ring-2 ring-foreground ring-offset-1' : 'border-border/50'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <div className="border-t border-border/60 pt-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => customColorRef.current?.click()}
                className="flex items-center justify-center h-6 w-6 rounded hover:bg-muted cursor-pointer"
                title="Custom color"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setUseOneColor(false);
                  patchOverlay({ useOneColor: false });
                  setOpenMenu(null);
                }}
                className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {isEn ? 'Multi-color' : 'Multi-couleurs'}
              </button>
              <input
                ref={customColorRef}
                type="color"
                value={lineColor}
                onChange={(e) => {
                  setUseOneColor(true);
                  setLineColor(e.target.value);
                  patchOverlay({ useOneColor: true, lineColor: e.target.value });
                }}
                className="sr-only"
              />
            </div>
          </div>
        )}

        {/* Line tool width */}
        {openMenu === 'width' && (
          <div className="absolute left-20 top-full mt-1.5 w-28 rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-1 text-xs z-[130]">
            {[1, 2, 3, 4].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => {
                  setLineWidth(w);
                  patchOverlay({ lineWidth: w });
                  setOpenMenu(null);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer ${
                  lineWidth === w ? 'bg-foreground text-background font-semibold' : 'hover:bg-muted'
                }`}
              >
                <span className="w-5 inline-block bg-current rounded-full" style={{ height: `${w}px` }} />
                <span>{w}px</span>
              </button>
            ))}
          </div>
        )}

        {/* More Menu */}
        {openMenu === 'more' && (
          <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-1.5 text-xs z-[130]">
            {/* Visual order */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreSubMenu(moreSubMenu === 'visualOrder' ? null : 'visualOrder')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
              >
                <span className="flex items-center gap-2.5"><Layers className="h-4 w-4 opacity-75" /><span>Visual order</span></span>
                <ChevronRight className="h-3.5 w-3.5 opacity-60" />
              </button>
              {moreSubMenu === 'visualOrder' && (
                <div className="absolute right-full top-0 mr-1 w-44 rounded-xl border border-border bg-card shadow-xl p-1">
                  <button type="button" onClick={() => handleVisualOrder('front')} className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted">Bring to front</button>
                  <button type="button" onClick={() => handleVisualOrder('back')} className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted">Send to back</button>
                  <button type="button" onClick={() => handleVisualOrder('forward')} className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted">Bring forward</button>
                  <button type="button" onClick={() => handleVisualOrder('backward')} className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted">Send backward</button>
                </div>
              )}
            </div>

            {/* Visibility on intervals */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreSubMenu(moreSubMenu === 'visibilityIntervals' ? null : 'visibilityIntervals')}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
              >
                <span className="pl-6">Visibility on intervals</span>
                <ChevronRight className="h-3.5 w-3.5 opacity-60" />
              </button>
              {moreSubMenu === 'visibilityIntervals' && (
                <div className="absolute right-full top-0 mr-1 w-52 rounded-xl border border-border bg-card shadow-xl p-1">
                  {['Current interval and above', 'Current interval and below', 'Current interval only', 'All intervals'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        patchOverlay({ visibilityIntervalRule: opt });
                        setOpenMenu(null);
                        setMoreSubMenu(null);
                        toast.success(opt);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-muted"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="my-1 border-t border-border/60" />

            <button type="button" onClick={handleClone} className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer">
              <span className="flex items-center gap-2.5"><Copy className="h-4 w-4 opacity-75" /><span>Clone</span></span>
              <span className="text-[11px] text-muted-foreground">Ctrl + Drag</span>
            </button>
            <button type="button" onClick={handleCopy} className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer">
              <span className="pl-6">Copy</span>
              <span className="text-[11px] text-muted-foreground">Ctrl + C</span>
            </button>

            <div className="my-1 border-t border-border/60" />

            <button type="button" onClick={handleHide} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted cursor-pointer">
              <EyeOff className="h-4 w-4 opacity-75" />
              <span>Hide</span>
            </button>
          </div>
        )}
      </div>

      {/* ==================== MODALE SETTINGS (Style / Coordinates / Visibility) ==================== */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">Fib retracement</h3>
                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-5 px-5 border-b border-border text-xs font-semibold">
              {[
                { id: 'style', label: 'Style' },
                { id: 'coordinates', label: 'Coordinates' },
                { id: 'visibility', label: 'Visibility' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsTab(t.id)}
                  className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
                    settingsTab === t.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 text-xs">
              {settingsTab === 'style' && (
                <>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={showTrendLine} onChange={(e) => setShowTrendLine(e.target.checked)} className="h-4 w-4 accent-foreground" />
                      <span>Trend line</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input type="color" value={trendLineColor} onChange={(e) => setTrendLineColor(e.target.value)} className="h-7 w-9 rounded border border-border bg-background p-0.5 cursor-pointer" />
                      <select value={trendLineStyle} onChange={(e) => setTrendLineStyle(e.target.value)} className="h-7 px-2 rounded-lg border border-border bg-background">
                        <option value="dashed">----</option>
                        <option value="solid">——</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Levels line</span>
                    <div className="flex items-center gap-2">
                      <select value={levelsLineStyle} onChange={(e) => setLevelsLineStyle(e.target.value)} className="h-7 px-2 rounded-lg border border-border bg-background">
                        <option value="solid">——</option>
                        <option value="dashed">----</option>
                      </select>
                      <select value={lineWidth} onChange={(e) => setLineWidth(Number(e.target.value))} className="h-7 px-2 rounded-lg border border-border bg-background">
                        {[1, 2, 3, 4].map((w) => <option key={w} value={w}>{w}px</option>)}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Extend</span>
                    <select value={extendMode} onChange={(e) => setExtendMode(e.target.value)} className="h-8 px-2.5 rounded-lg border border-border bg-background">
                      <option value="none">Don't extend</option>
                      <option value="left">Extend left</option>
                      <option value="right">Extend right</option>
                      <option value="both">Extend both</option>
                    </select>
                  </div>

                  {/* Grille des niveaux Fibonacci (2 colonnes comme TradingView) */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1">
                    {levels.map((lvl, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={lvl.enabled !== false}
                          onChange={(e) => {
                            const next = levels.map((item, i) => i === idx ? { ...item, enabled: e.target.checked } : item);
                            setLevels(next);
                          }}
                          className="h-4 w-4 accent-foreground shrink-0"
                        />
                        <input
                          type="number"
                          step="any"
                          value={lvl.level}
                          onChange={(e) => {
                            const next = levels.map((item, i) => i === idx ? { ...item, level: e.target.value } : item);
                            setLevels(next);
                          }}
                          className="w-full h-7 px-2 rounded-md border border-border bg-background font-mono text-xs"
                        />
                        <input
                          type="color"
                          value={lvl.color}
                          onChange={(e) => {
                            const next = levels.map((item, i) => i === idx ? { ...item, color: e.target.value } : item);
                            setLevels(next);
                          }}
                          className="h-7 w-7 rounded border border-border bg-background p-0.5 shrink-0 cursor-pointer"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 border-t border-border/60 space-y-2.5">
                    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={useOneColor} onChange={(e) => setUseOneColor(e.target.checked)} className="h-4 w-4 accent-foreground" />
                        <span>Use one color</span>
                      </label>
                      <input type="color" value={lineColor} onChange={(e) => { setUseOneColor(true); setLineColor(e.target.value); }} className="h-7 w-9 rounded border border-border bg-background p-0.5 cursor-pointer" />
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={showBackground} onChange={(e) => setShowBackground(e.target.checked)} className="h-4 w-4 accent-foreground" />
                        <span>Background</span>
                      </label>
                      <input type="range" min={5} max={60} value={Math.round(bgOpacity * 100)} onChange={(e) => setBgOpacity(Number(e.target.value) / 100)} className="accent-primary" />
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} className="h-4 w-4 accent-foreground" />
                      <span>Reverse</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={showPrices} onChange={(e) => setShowPrices(e.target.checked)} className="h-4 w-4 accent-foreground" />
                      <span>Prices</span>
                    </label>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={showLevels} onChange={(e) => setShowLevels(e.target.checked)} className="h-4 w-4 accent-foreground" />
                        <span>Levels</span>
                      </label>
                      <select value={levelsFormat} onChange={(e) => setLevelsFormat(e.target.value)} className="h-8 px-2.5 rounded-lg border border-border bg-background">
                        <option value="Values">Values</option>
                        <option value="Percent">Percent</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                      <span className="text-muted-foreground">Labels</span>
                      <div className="grid grid-cols-2 gap-2">
                        <select value={labelsAlignH} onChange={(e) => setLabelsAlignH(e.target.value)} className="h-8 px-2 rounded-lg border border-border bg-background">
                          <option value="Left">Left</option>
                          <option value="Center">Center</option>
                          <option value="Right">Right</option>
                        </select>
                        <select value={labelsAlignV} onChange={(e) => setLabelsAlignV(e.target.value)} className="h-8 px-2 rounded-lg border border-border bg-background">
                          <option value="Top">Top</option>
                          <option value="Middle">Middle</option>
                          <option value="Bottom">Bottom</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                      <span className="text-muted-foreground">Font size</span>
                      <select value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="h-8 px-2.5 rounded-lg border border-border bg-background w-24">
                        {[10, 11, 12, 14, 16, 18].map((sz) => <option key={sz} value={sz}>{sz}</option>)}
                      </select>
                    </div>

                    <label className="flex items-center gap-2 cursor-pointer text-muted-foreground">
                      <input type="checkbox" checked={logScale} onChange={(e) => setLogScale(e.target.checked)} className="h-4 w-4 accent-foreground" />
                      <span>Fib levels based on log scale</span>
                    </label>
                  </div>
                </>
              )}

              {settingsTab === 'coordinates' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-[120px_1fr_90px] items-center gap-2">
                    <span className="text-muted-foreground">#1 (price, bar)</span>
                    <input type="number" step="any" value={p1Price} onChange={(e) => setP1Price(e.target.value)} className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono" />
                    <input type="number" value={p1Bar} onChange={(e) => setP1Bar(e.target.value)} className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono" />
                  </div>
                  <div className="grid grid-cols-[120px_1fr_90px] items-center gap-2">
                    <span className="text-muted-foreground">#2 (price, bar)</span>
                    <input type="number" step="any" value={p2Price} onChange={(e) => setP2Price(e.target.value)} className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono" />
                    <input type="number" value={p2Bar} onChange={(e) => setP2Bar(e.target.value)} className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono" />
                  </div>
                </div>
              )}

              {settingsTab === 'visibility' && (
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={visibility.ticks} onChange={(e) => setVisibility({ ...visibility, ticks: e.target.checked })} className="h-4 w-4 accent-foreground" />
                    <span>Ticks</span>
                  </label>
                  {[
                    { key: 'seconds', label: 'Seconds', max: 59 },
                    { key: 'minutes', label: 'Minutes', max: 59 },
                    { key: 'hours', label: 'Hours', max: 24 },
                    { key: 'days', label: 'Days', max: 366 },
                    { key: 'weeks', label: 'Weeks', max: 52 },
                    { key: 'months', label: 'Months', max: 12 },
                  ].map((row) => {
                    const item = visibility[row.key] || { enabled: true, min: 1, max: row.max };
                    return (
                      <div key={row.key} className="grid grid-cols-[100px_54px_1fr_54px] items-center gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="checkbox" checked={item.enabled} onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, enabled: e.target.checked } })} className="h-4 w-4 accent-foreground" />
                          <span>{row.label}</span>
                        </label>
                        <input type="number" min={1} max={row.max} value={item.min} onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, min: Number(e.target.value) } })} className="h-7 px-2 rounded border border-border bg-background text-center font-mono" />
                        <input type="range" min={1} max={row.max} value={item.max} onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, max: Number(e.target.value) } })} className="accent-foreground" />
                        <input type="number" min={1} max={row.max} value={item.max} onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, max: Number(e.target.value) } })} className="h-7 px-2 rounded border border-border bg-background text-center font-mono" />
                      </div>
                    );
                  })}
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={visibility.ranges} onChange={(e) => setVisibility({ ...visibility, ranges: e.target.checked })} className="h-4 w-4 accent-foreground" />
                    <span>Ranges</span>
                  </label>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-t border-border bg-muted/20 text-xs">
              <button
                type="button"
                onClick={handleApplyDefaultTemplate}
                className="h-8 px-3 rounded-lg border border-border bg-background hover:bg-muted flex items-center gap-1.5 cursor-pointer"
              >
                <span>Template</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setSettingsOpen(false)} className="h-8 px-4 rounded-lg border border-border bg-background hover:bg-muted font-medium cursor-pointer">
                  Cancel
                </button>
                <button type="button" onClick={applySettingsModal} className="h-8 px-5 rounded-lg bg-foreground text-background hover:opacity-90 font-semibold cursor-pointer">
                  Ok
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODALE ADD ALERT ON FIB LEVEL ==================== */}
      {alertModalOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setAlertModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
              <h3 className="text-sm font-bold">Create alert on Fib retracement</h3>
              <button type="button" onClick={() => setAlertModalOpen(false)} className="p-1 rounded-lg hover:bg-muted">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="text-muted-foreground block mb-1">Condition: Crossing Fib level</label>
                <select
                  value={alertLevelIdx}
                  onChange={(e) => setAlertLevelIdx(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-border bg-background font-mono"
                >
                  {alertOptions.map((opt, idx) => (
                    <option key={idx} value={idx}>
                      {opt.level} ({Number(opt.price).toFixed(5)})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-border bg-muted/20 text-xs">
              <button type="button" onClick={() => setAlertModalOpen(false)} className="h-8 px-4 rounded-lg border border-border bg-background hover:bg-muted">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = alertOptions[alertLevelIdx] || alertOptions[0];
                  if (chosen) {
                    onAddAlert?.(chosen.price);
                  }
                  setAlertModalOpen(false);
                }}
                className="h-8 px-5 rounded-lg bg-foreground text-background font-semibold"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
