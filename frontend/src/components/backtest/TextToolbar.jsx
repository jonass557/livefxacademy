import React, { useState, useEffect, useRef } from 'react';
import {
  GripVertical, LayoutGrid, Plus, Settings, Lock, Unlock, Anchor,
  Trash2, MoreHorizontal, Layers, Copy, EyeOff,
  ChevronRight, ChevronDown, X, Pencil,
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

const TEXT_TEMPLATE_STORAGE_KEY = 'lfx_text_templates_v1';
const FONT_SIZES = [8, 10, 11, 12, 14, 16, 18, 20, 22, 24, 28, 32, 40];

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

function TvColorOpacityPicker({ color, opacity = 1, onChangeColor, onChangeOpacity }) {
  const customInputRef = useRef(null);
  const pct = Math.round((opacity ?? 1) * 100);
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
          value={/^#[0-9a-f]{6}$/i.test(color || '') ? color : '#131722'}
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

export default function TextToolbar({
  overlay,
  chartRef,
  onDelete,
  onDeselect,
  inlineEditorNode = null,
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const ext = typeof overlay?.extendData === 'string' ? { text: overlay.extendData } : (overlay?.extendData || {});

  const [openMenu, setOpenMenu] = useState(null); // 'templates' | 'textColor' | 'fontSize' | 'more' | null
  const [moreSubMenu, setMoreSubMenu] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('text'); // 'text' | 'visibility'
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const barRef = useRef(null);

  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      const raw = localStorage.getItem(TEXT_TEMPLATE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  });
  const [showSavePrompt, setShowSavePrompt] = useState(false);
  const [templateSaveName, setTemplateSaveName] = useState('');

  // Text states
  const [text, setText] = useState(ext.text || '');
  const [textColor, setTextColor] = useState(ext.textColor || ext.color || '#131722');
  const [textOpacity, setTextOpacity] = useState(ext.textOpacity !== undefined ? Number(ext.textOpacity) : 1);
  const [fontSize, setFontSize] = useState(Number(ext.fontSize) || 14);
  const [bold, setBold] = useState(ext.bold !== false);
  const [italic, setItalic] = useState(Boolean(ext.italic));
  const [showBackground, setShowBackground] = useState(Boolean(ext.showBackground));
  const [bgColor, setBgColor] = useState(ext.bgColor || '#2962ff');
  const [bgOpacity, setBgOpacity] = useState(ext.bgOpacity !== undefined ? Number(ext.bgOpacity) : 0.25);
  const [showBorder, setShowBorder] = useState(Boolean(ext.showBorder));
  const [borderColor, setBorderColor] = useState(ext.borderColor || '#787b86');
  const [textWrap, setTextWrap] = useState(Boolean(ext.textWrap));
  const [visibility, setVisibility] = useState(ext.visibility || DEFAULT_VISIBILITY);
  const [isLocked, setIsLocked] = useState(Boolean(overlay?.lock));
  const [isAnchored, setIsAnchored] = useState(Boolean(ext.anchored));

  useEffect(() => {
    if (!overlay) return;
    const e = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
    setText(e.text || '');
    setTextColor(e.textColor || e.color || '#131722');
    setTextOpacity(e.textOpacity !== undefined ? Number(e.textOpacity) : 1);
    setFontSize(Number(e.fontSize) || 14);
    setBold(e.bold !== false);
    setItalic(Boolean(e.italic));
    setShowBackground(Boolean(e.showBackground));
    setBgColor(e.bgColor || '#2962ff');
    setBgOpacity(e.bgOpacity !== undefined ? Number(e.bgOpacity) : 0.25);
    setShowBorder(Boolean(e.showBorder));
    setBorderColor(e.borderColor || '#787b86');
    setTextWrap(Boolean(e.textWrap));
    setVisibility(e.visibility || DEFAULT_VISIBILITY);
    setIsLocked(Boolean(overlay.lock));
    setIsAnchored(Boolean(e.anchored));
  }, [overlay?.id, overlay?.extendData?.text, overlay?.extendData?.fontSize]);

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

  const patchOverlay = (extPatch = {}, lockOverride = undefined) => {
    const chart = chartRef?.current;
    if (!chart || !overlay?.id) return;
    const prevExt = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
    const nextExt = { ...prevExt, ...extPatch, isNew: false };
    const payload = { id: overlay.id, extendData: nextExt };
    if (lockOverride !== undefined) payload.lock = lockOverride;
    try {
      chart.overrideOverlay(payload);
      overlay.extendData = nextExt;
      if (lockOverride !== undefined) overlay.lock = lockOverride;
      chart.adjustPaneViewport?.(false, true, true, true, true);
      chart._lfxSaveDrawings?.();
    } catch (_) {}
  };

  const handleToggleLock = () => {
    const next = !isLocked;
    setIsLocked(next);
    patchOverlay({}, next);
    toast.info(next ? (isEn ? 'Text locked' : 'Texte verrouillé') : (isEn ? 'Text unlocked' : 'Texte déverrouillé'));
  };

  const handleToggleAnchor = () => {
    const next = !isAnchored;
    setIsAnchored(next);
    patchOverlay({ anchored: next });
    toast.info(next ? (isEn ? 'Drawing anchored' : 'Dessin ancré') : (isEn ? 'Drawing unanchored' : 'Ancrage désactivé'));
  };

  const handleApplyDefaultTemplate = () => {
    setTextColor('#131722');
    setTextOpacity(1);
    setFontSize(14);
    setBold(true);
    setItalic(false);
    setShowBackground(false);
    setShowBorder(false);
    setTextWrap(false);
    patchOverlay({
      textColor: '#131722',
      color: '#131722',
      textOpacity: 1,
      fontSize: 14,
      bold: true,
      italic: false,
      showBackground: false,
      showBorder: false,
      textWrap: false,
    });
    setOpenMenu(null);
    toast.success(isEn ? 'Default template applied' : 'Modèle par défaut appliqué');
  };

  const handleSaveTemplate = () => {
    const name = templateSaveName.trim() || `Text Template ${savedTemplates.length + 1}`;
    const tpl = {
      id: Date.now(),
      name,
      style: {
        textColor, color: textColor, textOpacity, fontSize, bold, italic,
        showBackground, bgColor, bgOpacity, showBorder, borderColor, textWrap,
      },
    };
    const next = [tpl, ...savedTemplates].slice(0, 12);
    setSavedTemplates(next);
    try { localStorage.setItem(TEXT_TEMPLATE_STORAGE_KEY, JSON.stringify(next)); } catch (_) {}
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
        name: overlay.name,
        points: shiftedPoints,
        extendData: { ...(typeof overlay.extendData === 'object' ? overlay.extendData : {}), isNew: false },
      });
      chart._lfxSaveDrawings?.();
      setOpenMenu(null);
      toast.success(isEn ? 'Text cloned' : 'Texte cloné');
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

  const handleVisualOrder = (mode) => {
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      if (mode === 'front' || mode === 'forward') {
        const pts = [...(overlay.points || [])];
        const extCopy = { ...(typeof overlay.extendData === 'object' ? overlay.extendData : {}) };
        const nm = overlay.name;
        chart.removeOverlay({ id: overlay.id });
        chart.createOverlay({ name: nm, points: pts, extendData: extCopy });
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
    toast.info(isEn ? 'Text hidden' : 'Texte masqué');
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
    patchOverlay({
      text,
      textColor,
      color: textColor,
      textOpacity,
      fontSize,
      bold,
      italic,
      showBackground,
      bgColor,
      bgOpacity,
      showBorder,
      borderColor,
      textWrap,
      visibility,
    });
    setSettingsOpen(false);
    toast.success(isEn ? 'Text updated' : 'Texte mis à jour');
  };

  return (
    <>
      {/* ==================== BARRE FLOTTANTE TEXT TRADINGVIEW ==================== */}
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

          {/* 1. Templates */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'templates' ? null : 'templates')}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'templates' ? 'bg-muted' : ''}`}
            title="Templates"
          >
            <LayoutGrid className="h-[18px] w-[18px]" />
          </button>

          {/* 2. Text color */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'textColor' ? null : 'textColor')}
            className={`flex flex-col items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${openMenu === 'textColor' ? 'bg-muted' : ''}`}
            title="Text color"
          >
            <span className="text-[15px] font-serif leading-none">T</span>
            <span className="w-4 h-1 rounded-full mt-0.5" style={{ backgroundColor: textColor, opacity: Math.max(0.35, textOpacity) }} />
          </button>

          {/* 3. Font size */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'fontSize' ? null : 'fontSize')}
            className={`flex items-center justify-center h-8 px-2.5 rounded-lg hover:bg-muted text-xs font-semibold transition-colors cursor-pointer ${openMenu === 'fontSize' ? 'bg-muted' : ''}`}
            title="Font size"
          >
            {fontSize}
          </button>

          {/* 4. Settings */}
          <button
            type="button"
            onClick={() => { setOpenMenu(null); setSettingsTab('text'); setSettingsOpen(true); }}
            className="flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer"
            title="Settings"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          {/* 5. Lock */}
          <button
            type="button"
            onClick={handleToggleLock}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${isLocked ? 'text-amber-500 bg-amber-500/10' : ''}`}
            title={isLocked ? 'Unlock' : 'Lock'}
          >
            {isLocked ? <Lock className="h-[18px] w-[18px]" /> : <Unlock className="h-[18px] w-[18px]" />}
          </button>

          {/* 6. Anchor drawing */}
          <button
            type="button"
            onClick={handleToggleAnchor}
            className={`flex items-center justify-center h-8 w-8 rounded-lg hover:bg-muted transition-colors cursor-pointer ${isAnchored ? 'text-primary bg-primary/10' : ''}`}
            title="Anchor drawing"
          >
            <Anchor className="h-[18px] w-[18px]" />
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

        {openMenu === 'textColor' && (
          <div className="absolute left-10 top-full mt-1.5 z-[130]">
            <TvColorOpacityPicker
              color={textColor}
              opacity={textOpacity}
              onChangeColor={(c) => { setTextColor(c); patchOverlay({ textColor: c, color: c }); }}
              onChangeOpacity={(o) => { setTextOpacity(o); patchOverlay({ textOpacity: o }); }}
            />
          </div>
        )}

        {openMenu === 'fontSize' && (
          <div className="absolute left-20 top-full mt-1.5 w-20 max-h-72 overflow-y-auto rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-1 text-xs z-[130]">
            {FONT_SIZES.map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  setFontSize(sz);
                  patchOverlay({ fontSize: sz });
                  setOpenMenu(null);
                }}
                className={`w-full text-left px-3 py-1.5 rounded-lg cursor-pointer ${
                  fontSize === sz ? 'bg-foreground text-background font-semibold' : 'hover:bg-muted'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        )}

        {openMenu === 'more' && (
          <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-border bg-card text-card-foreground shadow-2xl p-1.5 text-xs z-[130]">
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

      {/* Éditeur texte inline directement à l'endroit cliqué sur le graphique */}
      {inlineEditorNode}

      {/* ==================== MODALE SETTINGS TEXT (Text / Visibility) ==================== */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
          onClick={() => setSettingsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold">Text</h3>
                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-5 px-5 border-b border-border text-xs font-semibold">
              {[
                { id: 'text', label: 'Text' },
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

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 text-xs">
              {settingsTab === 'text' && (
                <>
                  <div className="flex items-center gap-2">
                    <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                    <select value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="h-8 px-2.5 rounded-lg border border-border bg-background w-24">
                      {FONT_SIZES.map((sz) => <option key={sz} value={sz}>{sz}</option>)}
                    </select>
                    <button
                      type="button"
                      onClick={() => setBold((b) => !b)}
                      className={`h-8 w-8 rounded-lg border font-bold cursor-pointer ${bold ? 'bg-foreground text-background' : 'bg-background hover:bg-muted'}`}
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() => setItalic((it) => !it)}
                      className={`h-8 w-8 rounded-lg border italic cursor-pointer ${italic ? 'bg-foreground text-background' : 'bg-background hover:bg-muted'}`}
                    >
                      I
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Add text"
                    className="w-full rounded-xl border border-border bg-background p-3 text-xs focus:outline-none focus:ring-2 focus:ring-primary"
                  />

                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={showBackground} onChange={(e) => setShowBackground(e.target.checked)} className="h-4 w-4 accent-foreground" />
                      <span>Background</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                      <input type="range" min={5} max={100} value={Math.round(bgOpacity * 100)} onChange={(e) => setBgOpacity(Number(e.target.value) / 100)} className="flex-1" />
                    </div>
                  </div>

                  <div className="grid grid-cols-[120px_1fr] items-center gap-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={showBorder} onChange={(e) => setShowBorder(e.target.checked)} className="h-4 w-4 accent-foreground" />
                      <span>Border</span>
                    </label>
                    <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} className="h-8 w-10 rounded border border-border bg-background p-0.5 cursor-pointer" />
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={textWrap} onChange={(e) => setTextWrap(e.target.checked)} className="h-4 w-4 accent-foreground" />
                    <span>Text wrap</span>
                  </label>
                </>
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
    </>
  );
}
