import React, { useState, useEffect, useRef } from 'react';
import {
  GripVertical, LayoutGrid, Plus, PaintBucket, Settings, AlarmClockPlus,
  Lock, Unlock, Trash2, MoreHorizontal, Layers, Copy, ClipboardCopy,
  ArrowUpDown, EyeOff, ChevronRight, ChevronDown, X, Check, Pencil,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguageStore } from '../../store/languageStore';

// Palette 10x8 exacte TradingView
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

const POS_TEMPLATE_STORAGE_KEY = 'lfx_position_templates_v1';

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

function TvColorPickerPopover({ color, opacity = 0.2, onChangeColor, onChangeOpacity }) {
  const customInputRef = useRef(null);
  const pct = Math.round((opacity ?? 0.2) * 100);
  return (
    <div
      className="w-[244px] rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-3 space-y-2.5 z-[130]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="grid grid-cols-10 gap-1">
        {TV_COLOR_PALETTE.flat().map((hex, i) => {
          const active = String(color || '').toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={`${hex}-${i}`}
              type="button"
              onClick={() => onChangeColor(hex)}
              className={`h-5 w-5 rounded-[4px] border transition-transform hover:scale-110 cursor-pointer ${
                active ? 'ring-2 ring-foreground ring-offset-1 ring-offset-background border-background' : 'border-border/50'
              }`}
              style={{ backgroundColor: hex }}
              title={hex}
            />
          );
        })}
      </div>

      <div className="border-t border-border/60 pt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => customInputRef.current?.click()}
          className="flex items-center justify-center h-6 w-6 rounded hover:bg-muted text-foreground cursor-pointer"
          title="Custom color"
        >
          <Plus className="h-4 w-4" />
        </button>
        <input
          ref={customInputRef}
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(color || '') ? color : '#089981'}
          onChange={(e) => onChangeColor(e.target.value)}
          className="sr-only"
        />
      </div>

      <div className="space-y-1.5">
        <div className="text-xs text-muted-foreground">Opacity</div>
        <div className="flex items-center gap-2.5">
          <input
            type="range"
            min={0}
            max={100}
            value={pct}
            onChange={(e) => onChangeOpacity(Number(e.target.value) / 100)}
            className="flex-1 h-2 rounded-lg appearance-none cursor-pointer accent-foreground bg-muted"
          />
          <div className="w-14 h-7 rounded-md border border-border bg-background flex items-center justify-center text-xs font-mono">
            {pct}%
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PositionToolbar({
  overlay,
  chartRef,
  onDelete,
  onDeselect,
  onCreateLimitOrder,
  onAddAlert,
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const isLong = overlay?.name === 'positionLong';
  const ext = overlay?.extendData || {};

  const [openMenu, setOpenMenu] = useState(null); // 'templates' | 'textColor' | 'profitColor' | 'stopColor' | 'more' | null
  const [moreSubMenu, setMoreSubMenu] = useState(null); // 'visualOrder' | null
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('inputs'); // 'inputs' | 'style' | 'visibility'
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const barRef = useRef(null);

  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      const raw = localStorage.getItem(POS_TEMPLATE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  });
  const [templateSaveName, setTemplateSaveName] = useState('');
  const [showSavePrompt, setShowSavePrompt] = useState(false);

  // États locaux synchronisés avec overlay.extendData & overlay.points
  const [profitColor, setProfitColor] = useState(ext.profitColor || '#089981');
  const [profitOpacity, setProfitOpacity] = useState(ext.profitOpacity !== undefined ? Number(ext.profitOpacity) : 0.2);
  const [stopColor, setStopColor] = useState(ext.stopColor || '#f23645');
  const [stopOpacity, setStopOpacity] = useState(ext.stopOpacity !== undefined ? Number(ext.stopOpacity) : 0.2);
  const [textColor, setTextColor] = useState(ext.textColor || '#ffffff');
  const [textOpacity, setTextOpacity] = useState(ext.textOpacity !== undefined ? Number(ext.textOpacity) : 1);
  const [fontSize, setFontSize] = useState(Number(ext.fontSize) || 12);
  const [lineColor, setLineColor] = useState(ext.lineColor || '#787b86');
  const [lineSize, setLineSize] = useState(Number(ext.lineSize) || 1.5);
  const [showPriceLabels, setShowPriceLabels] = useState(ext.showPriceLabels !== false);
  const [compactStats, setCompactStats] = useState(Boolean(ext.compactStats));
  const [alwaysShowStats, setAlwaysShowStats] = useState(Boolean(ext.alwaysShowStats));

  // Inputs
  const [accountSize, setAccountSize] = useState(Number(ext.accountSize) || 1000);
  const [lotSize, setLotSize] = useState(Number(ext.lotSize) || 1);
  const [riskValue, setRiskValue] = useState(Number(ext.riskValue) || 25);
  const [riskUnit, setRiskUnit] = useState(ext.riskUnit || '%');
  const [leverage, setLeverage] = useState(Number(ext.leverage) || 10000);
  const [entryPrice, setEntryPrice] = useState(overlay?.points?.[0]?.value ?? 0);
  const [tpPrice, setTpPrice] = useState(overlay?.points?.[1]?.value ?? 0);
  const [slPrice, setSlPrice] = useState(overlay?.points?.[2]?.value ?? 0);
  const [visibility, setVisibility] = useState(ext.visibility || DEFAULT_VISIBILITY);
  const [isLocked, setIsLocked] = useState(Boolean(overlay?.lock));

  useEffect(() => {
    if (!overlay) return;
    const e = overlay.extendData || {};
    setProfitColor(e.profitColor || '#089981');
    setProfitOpacity(e.profitOpacity !== undefined ? Number(e.profitOpacity) : 0.2);
    setStopColor(e.stopColor || '#f23645');
    setStopOpacity(e.stopOpacity !== undefined ? Number(e.stopOpacity) : 0.2);
    setTextColor(e.textColor || '#ffffff');
    setTextOpacity(e.textOpacity !== undefined ? Number(e.textOpacity) : 1);
    setFontSize(Number(e.fontSize) || 12);
    setLineColor(e.lineColor || '#787b86');
    setLineSize(Number(e.lineSize) || 1.5);
    setShowPriceLabels(e.showPriceLabels !== false);
    setCompactStats(Boolean(e.compactStats));
    setAlwaysShowStats(Boolean(e.alwaysShowStats));
    setAccountSize(Number(e.accountSize) || 1000);
    setLotSize(Number(e.lotSize) || 1);
    setRiskValue(Number(e.riskValue) || 25);
    setRiskUnit(e.riskUnit || '%');
    setLeverage(Number(e.leverage) || 10000);
    setEntryPrice(overlay.points?.[0]?.value ?? 0);
    setTpPrice(overlay.points?.[1]?.value ?? 0);
    setSlPrice(overlay.points?.[2]?.value ?? 0);
    setVisibility(e.visibility || DEFAULT_VISIBILITY);
    setIsLocked(Boolean(overlay.lock));
  }, [overlay?.id]);

  // Fermer les popovers au clic extérieur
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
    toast.info(next ? (isEn ? 'Position locked' : 'Position verrouillée') : (isEn ? 'Position unlocked' : 'Position déverrouillée'));
  };

  const handleApplyDefaultTemplate = () => {
    setProfitColor('#089981');
    setProfitOpacity(0.2);
    setStopColor('#f23645');
    setStopOpacity(0.2);
    setTextColor('#ffffff');
    setTextOpacity(1);
    setFontSize(12);
    setLineColor('#787b86');
    setLineSize(1.5);
    setShowPriceLabels(true);
    setCompactStats(false);
    setAlwaysShowStats(false);
    patchOverlay({
      profitColor: '#089981',
      profitOpacity: 0.2,
      stopColor: '#f23645',
      stopOpacity: 0.2,
      textColor: undefined,
      textOpacity: 1,
      fontSize: 12,
      lineColor: '#787b86',
      lineSize: 1.5,
      showPriceLabels: true,
      compactStats: false,
      alwaysShowStats: false,
    });
    setOpenMenu(null);
    toast.success(isEn ? 'Default template applied' : 'Modèle par défaut appliqué');
  };

  const handleSaveTemplate = () => {
    const name = templateSaveName.trim() || `Template ${savedTemplates.length + 1}`;
    const tpl = {
      id: Date.now(),
      name,
      style: {
        profitColor, profitOpacity, stopColor, stopOpacity,
        textColor, textOpacity, fontSize, lineColor, lineSize,
        showPriceLabels, compactStats, alwaysShowStats,
      },
    };
    const next = [tpl, ...savedTemplates].slice(0, 12);
    setSavedTemplates(next);
    try { localStorage.setItem(POS_TEMPLATE_STORAGE_KEY, JSON.stringify(next)); } catch (_) {}
    setTemplateSaveName('');
    setShowSavePrompt(false);
    setOpenMenu(null);
    toast.success(`${isEn ? 'Template saved:' : 'Modèle enregistré :'} ${name}`);
  };

  const handleCreateLimitOrder = () => {
    const p0 = Number(overlay.points?.[0]?.value ?? entryPrice);
    const p1 = Number(overlay.points?.[1]?.value ?? tpPrice);
    const p2 = Number(overlay.points?.[2]?.value ?? slPrice);
    if (onCreateLimitOrder) {
      onCreateLimitOrder({
        side: isLong ? 'buy_limit' : 'sell_limit',
        entryPrice: p0,
        tpPrice: p1,
        slPrice: p2,
        lot: lotSize,
      });
    } else {
      toast.success(
        `${isLong ? 'Buy Limit' : 'Sell Limit'} @ ${p0.toFixed(5)} | SL ${p2.toFixed(5)} | TP ${p1.toFixed(5)}`
      );
    }
  };

  const handleAddAlert = () => {
    const p0 = Number(overlay.points?.[0]?.value ?? entryPrice);
    if (onAddAlert) {
      onAddAlert(p0);
    } else {
      toast.success(`${isEn ? 'Alert set at' : 'Alerte placée à'} ${p0.toFixed(5)}`);
    }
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
        name: overlay.name,
        points: shiftedPoints,
        extendData: { ...(overlay.extendData || {}) },
      });
      chart._lfxSaveDrawings?.();
      setOpenMenu(null);
      toast.success(isEn ? 'Position cloned' : 'Position clonée');
    } catch (_) {}
  };

  const handleCopy = () => {
    try {
      const payload = JSON.stringify({ name: overlay.name, points: overlay.points, extendData: overlay.extendData });
      localStorage.setItem('lfx_clipboard_overlay_v1', payload);
      navigator.clipboard?.writeText?.(payload).catch(() => {});
      setOpenMenu(null);
      toast.success(isEn ? 'Copied to clipboard' : 'Copié dans le presse-papier');
    } catch (_) {}
  };

  const handleReverse = () => {
    const chart = chartRef?.current;
    if (!chart || !overlay?.points?.length) return;
    try {
      const p0 = overlay.points[0];
      const p1 = overlay.points[1];
      const p2 = overlay.points[2];
      const eVal = Number(p0?.value || 0);
      const tpDist = Math.abs(Number(p1?.value || 0) - eVal);
      const slDist = Math.abs(Number(p2?.value || 0) - eVal);
      const nextName = isLong ? 'positionShort' : 'positionLong';
      const nextPoints = [
        p0,
        { ...p1, value: isLong ? eVal - tpDist : eVal + tpDist },
        { ...p2, value: isLong ? eVal + slDist : eVal - slDist },
      ];
      chart.removeOverlay({ id: overlay.id });
      chart.createOverlay({
        name: nextName,
        points: nextPoints,
        extendData: { ...(overlay.extendData || {}) },
      });
      chart._lfxSaveDrawings?.();
      setOpenMenu(null);
      onDeselect?.();
      toast.success(isLong ? 'Converted to Short Position' : 'Converti en Position Long');
    } catch (_) {}
  };

  const handleVisualOrder = (mode) => {
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      if (mode === 'front') {
        const pts = [...(overlay.points || [])];
        const extCopy = { ...(overlay.extendData || {}) };
        const nm = overlay.name;
        chart.removeOverlay({ id: overlay.id });
        chart.createOverlay({ name: nm, points: pts, extendData: extCopy });
        chart._lfxSaveDrawings?.();
      }
      setOpenMenu(null);
      setMoreSubMenu(null);
      toast.success(mode === 'front' ? (isEn ? 'Brought to front' : 'Mis au premier plan') : (isEn ? 'Sent to back' : 'Mis à l’arrière-plan'));
    } catch (_) {}
  };

  const handleHide = () => {
    patchOverlay({ hidden: true });
    setOpenMenu(null);
    onDeselect?.();
    toast.info(isEn ? 'Position hidden' : 'Position masquée');
  };

  // Calcul des ticks à partir du prix
  const pipSize = entryPrice > 500 ? (entryPrice > 5000 ? 1 : 0.1) : (entryPrice > 20 ? 0.01 : 0.0001);
  const tickStep = pipSize * 0.1;
  const tpTicks = tickStep > 0 ? Math.round(Math.abs(tpPrice - entryPrice) / tickStep) : 0;
  const slTicks = tickStep > 0 ? Math.round(Math.abs(slPrice - entryPrice) / tickStep) : 0;

  // Drag de la barre flottante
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
    const nextPoints = [
      { ...(overlay.points?.[0] || {}), value: Number(entryPrice) },
      { ...(overlay.points?.[1] || {}), value: Number(tpPrice) },
      { ...(overlay.points?.[2] || {}), value: Number(slPrice) },
    ];
    patchOverlay(
      {
        profitColor, profitOpacity, stopColor, stopOpacity,
        textColor, textOpacity, fontSize, lineColor, lineSize,
        showPriceLabels, compactStats, alwaysShowStats,
        accountSize, lotSize, riskValue, riskUnit, leverage, visibility,
      },
      nextPoints
    );
    setSettingsOpen(false);
    toast.success(isEn ? 'Position settings updated' : 'Paramètres de position mis à jour');
  };

  return (
    <>
      {/* ==================== BARRE FLOTTANTE TRADINGVIEW POSITION LONG / SHORT ==================== */}
      <div
        ref={barRef}
        style={{ transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)` }}
        className="pointer-events-auto absolute top-2 left-1/2 z-40 select-none"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center bg-card/95 text-card-foreground border border-border rounded-xl shadow-2xl px-1.5 py-1 gap-0.5 backdrop-blur-md">
          {/* Handle de déplacement */}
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

          {/* 1. Templates */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'templates' ? null : 'templates')}
            className={`relative flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'templates' ? 'bg-muted' : ''}`}
            title="Templates"
          >
            <LayoutGrid className="h-[18px] w-[18px]" />
          </button>

          {/* 2. Text color */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'textColor' ? null : 'textColor')}
            className={`relative flex flex-col items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'textColor' ? 'bg-muted' : ''}`}
            title="Text color"
          >
            <span className="text-[15px] font-serif leading-none">T</span>
            <span className="w-4 h-1 rounded-full border border-border/60 mt-0.5" style={{ backgroundColor: textColor }} />
          </button>

          {/* 3. Profit background color */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'profitColor' ? null : 'profitColor')}
            className={`relative flex flex-col items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'profitColor' ? 'bg-muted' : ''}`}
            title="Profit background color"
          >
            <PaintBucket className="h-4 w-4" />
            <span className="w-4 h-1 rounded-full border border-border/60 mt-0.5" style={{ backgroundColor: profitColor, opacity: Math.max(0.35, profitOpacity) }} />
          </button>

          {/* 4. Stop background color */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'stopColor' ? null : 'stopColor')}
            className={`relative flex flex-col items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'stopColor' ? 'bg-muted' : ''}`}
            title="Stop background color"
          >
            <PaintBucket className="h-4 w-4" />
            <span className="w-4 h-1 rounded-full border border-border/60 mt-0.5" style={{ backgroundColor: stopColor, opacity: Math.max(0.35, stopOpacity) }} />
          </button>

          {/* 5. Create limit order */}
          <button
            type="button"
            onClick={handleCreateLimitOrder}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer"
            title={isEn ? 'Create limit order' : 'Créer un ordre limite'}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="15" height="12" rx="2" />
              <polyline points="6,12 9,9 12,11 15,8" />
              <path d="M19 15v6M16 18h6" />
            </svg>
          </button>

          {/* 6. Settings */}
          <button
            type="button"
            onClick={() => { setOpenMenu(null); setSettingsTab('inputs'); setSettingsOpen(true); }}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer"
            title="Settings"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          {/* 7. Add Alert */}
          <button
            type="button"
            onClick={handleAddAlert}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer"
            title="Add Alert"
          >
            <AlarmClockPlus className="h-[18px] w-[18px]" />
          </button>

          {/* 8. Lock */}
          <button
            type="button"
            onClick={handleToggleLock}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${isLocked ? 'text-amber-500 bg-amber-500/10' : ''}`}
            title={isLocked ? 'Unlock' : 'Lock'}
          >
            {isLocked ? <Lock className="h-[18px] w-[18px]" /> : <Unlock className="h-[18px] w-[18px]" />}
          </button>

          {/* 9. Remove */}
          <button
            type="button"
            onClick={() => onDelete?.()}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-destructive/15 hover:text-destructive transition-colors cursor-pointer"
            title="Remove"
          >
            <Trash2 className="h-[18px] w-[18px]" />
          </button>

          {/* 10. More */}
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
        {/* Templates Popover */}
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
                <button
                  type="button"
                  onClick={() => setShowSavePrompt(true)}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium cursor-pointer"
                >
                  Save Drawing Template As...
                </button>
                <button
                  type="button"
                  onClick={handleApplyDefaultTemplate}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium cursor-pointer"
                >
                  Apply Default Drawing Template
                </button>
                {savedTemplates.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-border/60 space-y-0.5">
                    {savedTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          const s = tpl.style;
                          setProfitColor(s.profitColor); setProfitOpacity(s.profitOpacity);
                          setStopColor(s.stopColor); setStopOpacity(s.stopOpacity);
                          setTextColor(s.textColor); setTextOpacity(s.textOpacity);
                          setFontSize(s.fontSize); setLineColor(s.lineColor); setLineSize(s.lineSize);
                          setShowPriceLabels(s.showPriceLabels); setCompactStats(s.compactStats); setAlwaysShowStats(s.alwaysShowStats);
                          patchOverlay(s);
                          setOpenMenu(null);
                          toast.success(tpl.name);
                        }}
                        className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg hover:bg-muted text-left cursor-pointer"
                      >
                        <span>{tpl.name}</span>
                        <span className="flex items-center gap-1">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tpl.style.profitColor }} />
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tpl.style.stopColor }} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Text Color Picker */}
        {openMenu === 'textColor' && (
          <div className="absolute left-12 top-full mt-1.5 z-[130]">
            <TvColorPickerPopover
              color={textColor}
              opacity={textOpacity}
              onChangeColor={(c) => { setTextColor(c); patchOverlay({ textColor: c }); }}
              onChangeOpacity={(o) => { setTextOpacity(o); patchOverlay({ textOpacity: o }); }}
            />
          </div>
        )}

        {/* Profit Color Picker */}
        {openMenu === 'profitColor' && (
          <div className="absolute left-20 top-full mt-1.5 z-[130]">
            <TvColorPickerPopover
              color={profitColor}
              opacity={profitOpacity}
              onChangeColor={(c) => { setProfitColor(c); patchOverlay({ profitColor: c }); }}
              onChangeOpacity={(o) => { setProfitOpacity(o); patchOverlay({ profitOpacity: o }); }}
            />
          </div>
        )}

        {/* Stop Color Picker */}
        {openMenu === 'stopColor' && (
          <div className="absolute left-28 top-full mt-1.5 z-[130]">
            <TvColorPickerPopover
              color={stopColor}
              opacity={stopOpacity}
              onChangeColor={(c) => { setStopColor(c); patchOverlay({ stopColor: c }); }}
              onChangeOpacity={(o) => { setStopOpacity(o); patchOverlay({ stopOpacity: o }); }}
            />
          </div>
        )}

        {/* More Menu */}
        {openMenu === 'more' && (
          <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-1.5 text-xs z-[130]">
            <div
              className="relative"
              onMouseEnter={() => setMoreSubMenu('visualOrder')}
              onMouseLeave={() => setMoreSubMenu(null)}
            >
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
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => { setOpenMenu(null); setSettingsTab('visibility'); setSettingsOpen(true); }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
            >
              <span className="pl-6">Visibility on intervals</span>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" />
            </button>

            <div className="my-1 border-t border-border/60" />

            <button
              type="button"
              onClick={handleClone}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
            >
              <span className="flex items-center gap-2.5"><Copy className="h-4 w-4 opacity-75" /><span>Clone</span></span>
              <span className="text-[11px] text-muted-foreground">Ctrl + Drag</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
            >
              <span className="pl-6">Copy</span>
              <span className="text-[11px] text-muted-foreground">Ctrl + C</span>
            </button>

            <div className="my-1 border-t border-border/60" />

            <button
              type="button"
              onClick={handleReverse}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
            >
              <ArrowUpDown className="h-4 w-4 opacity-75" />
              <span>Reverse</span>
            </button>

            <div className="my-1 border-t border-border/60" />

            <button
              type="button"
              onClick={handleHide}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-muted cursor-pointer"
            >
              <EyeOff className="h-4 w-4 opacity-75" />
              <span>Hide</span>
            </button>
          </div>
        )}
      </div>

      {/* ==================== MODALE SETTINGS (Inputs / Style / Visibility) ==================== */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">
                  {isLong ? 'Long position' : 'Short position'}
                </h3>
                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-5 px-5 border-b border-border text-xs font-semibold">
              {[
                { id: 'inputs', label: 'Inputs' },
                { id: 'style', label: 'Style' },
                { id: 'visibility', label: 'Visibility' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsTab(t.id)}
                  className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
                    settingsTab === t.id
                      ? 'border-foreground text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 text-xs">
              {settingsTab === 'inputs' && (
                <>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Account size</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={accountSize}
                        onChange={(e) => setAccountSize(Number(e.target.value))}
                        className="w-full h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                      />
                      <span className="h-8 px-2.5 rounded-lg border border-border bg-muted/40 flex items-center text-muted-foreground">Default</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Lot size</span>
                    <input
                      type="number"
                      step="0.01"
                      value={lotSize}
                      onChange={(e) => setLotSize(Number(e.target.value))}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Risk</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.1"
                        value={riskValue}
                        onChange={(e) => setRiskValue(Number(e.target.value))}
                        className="w-full h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                      />
                      <select
                        value={riskUnit}
                        onChange={(e) => setRiskUnit(e.target.value)}
                        className="h-8 px-2 rounded-lg border border-border bg-background"
                      >
                        <option value="%">%</option>
                        <option value="$">$</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Entry price</span>
                    <input
                      type="number"
                      step="any"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Leverage</span>
                    <input
                      type="number"
                      step="any"
                      value={leverage}
                      onChange={(e) => setLeverage(Number(e.target.value))}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>

                  <div className="pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">PROFIT LEVEL</div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Ticks</span>
                    <input
                      type="number"
                      value={tpTicks}
                      onChange={(e) => {
                        const t = Number(e.target.value) || 0;
                        setTpPrice(Number((Number(entryPrice) + (isLong ? 1 : -1) * t * tickStep).toFixed(5)));
                      }}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Price</span>
                    <input
                      type="number"
                      step="any"
                      value={tpPrice}
                      onChange={(e) => setTpPrice(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>

                  <div className="pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">STOP LEVEL</div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Ticks</span>
                    <input
                      type="number"
                      value={slTicks}
                      onChange={(e) => {
                        const t = Number(e.target.value) || 0;
                        setSlPrice(Number((Number(entryPrice) + (isLong ? -1 : 1) * t * tickStep).toFixed(5)));
                      }}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Price</span>
                    <input
                      type="number"
                      step="any"
                      value={slPrice}
                      onChange={(e) => setSlPrice(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-border bg-background font-mono"
                    />
                  </div>
                </>
              )}

              {settingsTab === 'style' && (
                <>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Lines</span>
                    <div className="flex items-center gap-2">
                      <input type="color" value={lineColor} onChange={(e) => setLineColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                      <select value={lineSize} onChange={(e) => setLineSize(Number(e.target.value))} className="h-8 px-2 rounded-lg border border-border bg-background">
                        <option value={1}>1px</option>
                        <option value={1.5}>1.5px</option>
                        <option value={2}>2px</option>
                        <option value={3}>3px</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Stop color</span>
                    <div className="flex items-center gap-2">
                      <input type="color" value={stopColor} onChange={(e) => setStopColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                      <input type="range" min={5} max={85} value={Math.round(stopOpacity * 100)} onChange={(e) => setStopOpacity(Number(e.target.value) / 100)} className="flex-1" />
                      <span className="w-9 text-right font-mono">{Math.round(stopOpacity * 100)}%</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Target color</span>
                    <div className="flex items-center gap-2">
                      <input type="color" value={profitColor} onChange={(e) => setProfitColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                      <input type="range" min={5} max={85} value={Math.round(profitOpacity * 100)} onChange={(e) => setProfitOpacity(Number(e.target.value) / 100)} className="flex-1" />
                      <span className="w-9 text-right font-mono">{Math.round(profitOpacity * 100)}%</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Text</span>
                    <div className="flex items-center gap-2">
                      <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                      <select value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="h-8 px-2.5 rounded-lg border border-border bg-background">
                        {[10, 11, 12, 14, 16, 18].map((sz) => (
                          <option key={sz} value={sz}>{sz}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                    <input type="checkbox" checked={showPriceLabels} onChange={(e) => setShowPriceLabels(e.target.checked)} className="h-4 w-4 rounded accent-foreground" />
                    <span>Price labels</span>
                  </label>

                  <div className="pt-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">INFO</div>
                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <span className="text-muted-foreground">Stats</span>
                    <div className="h-8 px-2.5 rounded-lg border border-border bg-background flex items-center justify-between text-muted-foreground">
                      <span className="truncate">TP price offset, TP p...</span>
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={compactStats} onChange={(e) => setCompactStats(e.target.checked)} className="h-4 w-4 rounded accent-foreground" />
                    <span>Compact stats mode</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={alwaysShowStats} onChange={(e) => setAlwaysShowStats(e.target.checked)} className="h-4 w-4 rounded accent-foreground" />
                    <span>Always show stats</span>
                  </label>
                </>
              )}

              {settingsTab === 'visibility' && (
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={visibility.ticks} onChange={(e) => setVisibility({ ...visibility, ticks: e.target.checked })} className="h-4 w-4 rounded accent-foreground" />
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
                          <input
                            type="checkbox"
                            checked={item.enabled}
                            onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, enabled: e.target.checked } })}
                            className="h-4 w-4 rounded accent-foreground"
                          />
                          <span>{row.label}</span>
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={row.max}
                          value={item.min}
                          onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, min: Number(e.target.value) } })}
                          className="h-7 px-2 rounded border border-border bg-background text-center font-mono"
                        />
                        <input
                          type="range"
                          min={1}
                          max={row.max}
                          value={item.max}
                          onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, max: Number(e.target.value) } })}
                          className="accent-foreground"
                        />
                        <input
                          type="number"
                          min={1}
                          max={row.max}
                          value={item.max}
                          onChange={(e) => setVisibility({ ...visibility, [row.key]: { ...item, max: Number(e.target.value) } })}
                          className="h-7 px-2 rounded border border-border bg-background text-center font-mono"
                        />
                      </div>
                    );
                  })}
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={visibility.ranges} onChange={(e) => setVisibility({ ...visibility, ranges: e.target.checked })} className="h-4 w-4 rounded accent-foreground" />
                    <span>Ranges</span>
                  </label>
                </div>
              )}
            </div>

            {/* Footer */}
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
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="h-8 px-4 rounded-lg border border-border bg-background hover:bg-muted font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applySettingsModal}
                  className="h-8 px-5 rounded-lg bg-foreground text-background hover:opacity-90 font-semibold cursor-pointer"
                >
                  Ok
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
