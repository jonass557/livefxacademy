import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import api, { API_URL } from '../../lib/api';
import { demoApi } from '../../lib/demoApi';
import { useLanguageStore } from '../../store/languageStore';
import { useAuthStore } from '../../store/authStore';

// Jeton d'authentification réel (stocké par le store persistant, pas sous la clé 'token').
// Protégé : un accès au stockage bloqué (Safari iOS) ne doit jamais faire planter le graphique.
const getAuthToken = () => {
  try { return useAuthStore.getState().token || null; } catch (_) { return null; }
};
import { registerOverlay, registerIndicator, IndicatorSeries } from 'klinecharts';

const assetUrl = (url) => url ? (url.startsWith('http') ? url : `${API_URL}${url}`) : '';
import { Button } from '../ui/button';
import PositionToolbar from './PositionToolbar';
import FibToolbar from './FibToolbar';
import RectToolbar from './RectToolbar';
import LineToolbar from './LineToolbar';
import TextToolbar from './TextToolbar';
import { useDraggableToolbar } from './useDraggableToolbar';
import {
  AlignLeft, AlignCenter, AlignRight, Bold,
  Slash, PenLine, MoveUpRight, Minus, SeparatorVertical, Tag,
  Equal, AlignJustify, Square, Type, Eraser, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pencil, FunctionSquare,
  ArrowRight, ArrowUpRight, MapPin, ArrowUp, ArrowDown, TrendingUp, TrendingDown,
  Paintbrush, Waves, GitCommit, Grid, Palette, RotateCcw, Settings, X, Check,
  Trash2, Clock, Route, Bell, BellRing, Volume2, Plus, Mail, Layers, Clipboard, Table2, GripVertical,
} from 'lucide-react';

// ---- Store réactif du dernier prix et des bougies pour l'évolution dynamique des trades (Positions Long/Short TradingView) ----
const latestPriceMap = new Map();
const chartCandlesMap = new Map();
let activeSelectedOverlayId = null;

export const setActiveSelectedOverlayId = (id) => {
  activeSelectedOverlayId = id || null;
};

export const isOverlayCurrentlySelected = (overlay) => {
  if (!overlay) return false;
  if (overlay.id && activeSelectedOverlayId && overlay.id === activeSelectedOverlayId) return true;
  if (overlay.extendData?.isSelected) return true;
  return false;
};

export const setChartCandlesData = (symbol, candles) => {
  if (!Array.isArray(candles)) return;
  if (symbol) {
    const key = String(symbol).toUpperCase().replace(/[\/\s_-]/g, '');
    chartCandlesMap.set(key, candles);
  }
  chartCandlesMap.set('__LAST__', candles);
};

export const getChartCandlesData = (symbol) => {
  if (symbol) {
    const key = String(symbol).toUpperCase().replace(/[\/\s_-]/g, '');
    if (chartCandlesMap.has(key)) return chartCandlesMap.get(key);
  }
  return chartCandlesMap.get('__LAST__') ?? [];
};

export const setChartLatestPrice = (symbol, price) => {
  const p = Number(price);
  if (Number.isFinite(p) && p > 0) {
    if (symbol) {
      const key = String(symbol).toUpperCase().replace(/[\/\s_-]/g, '');
      latestPriceMap.set(key, p);
    }
    latestPriceMap.set('__LAST__', p);
  }
};

export const getChartLatestPrice = (symbol) => {
  if (symbol) {
    const key = String(symbol).toUpperCase().replace(/[\/\s_-]/g, '');
    if (latestPriceMap.has(key)) return latestPriceMap.get(key);
  }
  return latestPriceMap.get('__LAST__') ?? null;
};

// ---- Constantes et Thèmes (façon MT4 / MT5 & TradingView) ----

export const CHART_STYLE_STORAGE_KEY = 'livefx_chart_custom_styles_v3';

export const DEFAULT_CHART_PRESETS = {
  tradingview_dark: {
    id: 'tradingview_dark',
    name: 'TradingView Sombre (Défaut)',
    upColor: '#22c55e',
    downColor: '#ef4444',
    upBorderColor: '#22c55e',
    downBorderColor: '#ef4444',
    upWickColor: '#22c55e',
    downWickColor: '#ef4444',
    bgColor: '#111827',
    gridColor: 'rgba(148,163,184,0.1)',
    crosshairColor: '#6b7280',
    textColor: '#9ca3af',
    priceLineColor: '',
  },
  tradingview_light: {
    id: 'tradingview_light',
    name: 'TradingView Clair',
    upColor: '#089981',
    downColor: '#f23645',
    upBorderColor: '#089981',
    downBorderColor: '#f23645',
    upWickColor: '#089981',
    downWickColor: '#f23645',
    bgColor: '#ffffff',
    gridColor: 'rgba(0,0,0,0.08)',
    crosshairColor: '#9ca3af',
    textColor: '#374151',
    priceLineColor: '',
  },
  black_on_white: {
    id: 'black_on_white',
    name: 'Noir sur Blanc (Classique)',
    upColor: '#ffffff',
    downColor: '#000000',
    upBorderColor: '#000000',
    downBorderColor: '#000000',
    upWickColor: '#000000',
    downWickColor: '#000000',
    bgColor: '#ffffff',
    gridColor: 'rgba(0,0,0,0.08)',
    crosshairColor: '#6b7280',
    textColor: '#111827',
    priceLineColor: '#2962ff',
  },
  mt5_classic: {
    id: 'mt5_classic',
    name: 'MetaTrader 5 / 4 (Vert sur Noir)',
    upColor: '#00ff00',
    downColor: '#000000',
    upBorderColor: '#00ff00',
    downBorderColor: '#00ff00',
    upWickColor: '#00ff00',
    downWickColor: '#00ff00',
    bgColor: '#000000',
    gridColor: 'rgba(0,180,0,0.2)',
    crosshairColor: '#00ff00',
    textColor: '#00ff00',
    priceLineColor: '#00ff00',
  },
  mt5_color: {
    id: 'mt5_color',
    name: 'MetaTrader Vert & Rouge (Fond Noir)',
    upColor: '#00ff00',
    downColor: '#ff0000',
    upBorderColor: '#00ff00',
    downBorderColor: '#ff0000',
    upWickColor: '#00ff00',
    downWickColor: '#ff0000',
    bgColor: '#000000',
    gridColor: 'rgba(255,255,255,0.1)',
    crosshairColor: '#ffffff',
    textColor: '#cccccc',
    priceLineColor: '',
  },
  monochrome: {
    id: 'monochrome',
    name: 'Noir & Blanc / Monochrome',
    upColor: '#ffffff',
    downColor: '#000000',
    upBorderColor: '#ffffff',
    downBorderColor: '#ffffff',
    upWickColor: '#ffffff',
    downWickColor: '#ffffff',
    bgColor: '#18181b',
    gridColor: 'rgba(255,255,255,0.08)',
    crosshairColor: '#a1a1aa',
    textColor: '#a1a1aa',
    priceLineColor: '#3b82f6',
  },
  blue_orange: {
    id: 'blue_orange',
    name: 'Bleu & Orange (Moderne)',
    upColor: '#3b82f6',
    downColor: '#f97316',
    upBorderColor: '#3b82f6',
    downBorderColor: '#f97316',
    upWickColor: '#3b82f6',
    downWickColor: '#f97316',
    bgColor: '#0b0f19',
    gridColor: 'rgba(59,130,246,0.12)',
    crosshairColor: '#60a5fa',
    textColor: '#93c5fd',
    priceLineColor: '',
  },
};

function parseHexRgb(hex) {
  if (typeof hex !== 'string') return null;
  const h = hex.trim().replace('#', '');
  if (/^[0-9a-f]{3}$/i.test(h)) {
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  if (/^[0-9a-f]{6}$/i.test(h)) {
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  return null;
}

function colorBrightness(hex, fallback = 255) {
  const rgb = parseHexRgb(hex);
  if (!rgb) return fallback;
  return (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
}

function isColorTooCloseToBg(fgHex, bgHex) {
  const fg = parseHexRgb(fgHex);
  const bg = parseHexRgb(bgHex);
  if (!fg || !bg) return false;
  const dist = Math.hypot(fg[0] - bg[0], fg[1] - bg[1], fg[2] - bg[2]);
  return dist < 48;
}

function resolveVisiblePriceColor(preferredHex, bgHex) {
  const bgIsLight = colorBrightness(bgHex, 255) > 140;
  const fallbackContrast = bgIsLight ? '#2962ff' : '#38bdf8';
  if (!preferredHex) return fallbackContrast;
  if (isColorTooCloseToBg(preferredHex, bgHex)) {
    return bgIsLight ? '#111827' : '#f8fafc';
  }
  return preferredHex;
}

function getContrastTextColor(bgHex) {
  return colorBrightness(bgHex, 0) > 165 ? '#111827' : '#ffffff';
}

export function getStoredChartStyles() {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(CHART_STYLE_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_CHART_PRESETS.tradingview_light, ...parsed };
    }
  } catch (_) {}
  return { ...DEFAULT_CHART_PRESETS.tradingview_light };
}

export function saveStoredChartStyles(styles) {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(CHART_STYLE_STORAGE_KEY, JSON.stringify(styles));
    }
  } catch (_) {}
}

export function hexToRgba(color, alpha = 0.2) {
  if (!color) return `rgba(59, 130, 246, ${alpha})`;
  if (color.startsWith('rgba')) {
    return color.replace(/[\d.]+\)$/, `${alpha})`);
  }
  if (color.startsWith('rgb(')) {
    return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
  }
  let hex = color.replace('#', '');
  if (hex.length === 3) {
    hex = hex.split('').map((c) => c + c).join('');
  }
  if (hex.length === 6) {
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return color;
}

export function buildKLineStyles(settings = {}) {
  const s = { ...DEFAULT_CHART_PRESETS.tradingview_light, ...settings };
  return {
    grid: {
      horizontal: { color: s.gridColor || 'rgba(148,163,184,0.1)' },
      vertical: { color: s.gridColor || 'rgba(148,163,184,0.1)' },
    },
    candle: {
      type: 'candle_solid',
      bar: {
        upColor: s.upColor,
        downColor: s.downColor,
        noChangeColor: s.upColor,
        upBorderColor: s.upBorderColor,
        downBorderColor: s.downBorderColor,
        noChangeBorderColor: s.upBorderColor,
        upWickColor: s.upWickColor,
        downWickColor: s.downWickColor,
        noChangeWickColor: s.upWickColor,
      },
      priceMark: (() => {
        const customLine = s.priceLineColor && /^#[0-9a-f]{3,8}$/i.test(String(s.priceLineColor).trim())
          ? resolveVisiblePriceColor(s.priceLineColor, s.bgColor)
          : null;
        const upPrice = customLine || resolveVisiblePriceColor(s.upColor, s.bgColor);
        const downPrice = customLine || resolveVisiblePriceColor(s.downColor, s.bgColor);
        const noChangePrice = customLine || upPrice;
        return {
          show: true,
          last: {
            show: true,
            upColor: upPrice,
            downColor: downPrice,
            noChangeColor: noChangePrice,
            line: {
              show: true,
              style: 'solid',
              size: 1,
              upColor: upPrice,
              downColor: downPrice,
              noChangeColor: noChangePrice,
            },
            text: {
              show: true,
              style: 'fill',
              size: 11,
              paddingLeft: 4,
              paddingTop: 3,
              paddingRight: 4,
              paddingBottom: 3,
              borderColor: 'transparent',
              borderRadius: 2,
              upColor: getContrastTextColor(upPrice),
              downColor: getContrastTextColor(downPrice),
              noChangeColor: getContrastTextColor(noChangePrice),
              upBackgroundColor: upPrice,
              downBackgroundColor: downPrice,
              noChangeBackgroundColor: noChangePrice,
            },
          },
          high: { show: false },
          low: { show: false },
        };
      })(),
      tooltip: { showRule: 'none' },
    },
    xAxis: {
      axisLine: { color: s.gridColor || 'rgba(148,163,184,0.3)' },
      tickText: { color: s.textColor || '#9ca3af' },
    },
    yAxis: {
      size: 72,
      inside: false,
      axisLine: { color: s.gridColor || 'rgba(148,163,184,0.3)' },
      tickText: { color: s.textColor || '#9ca3af' },
    },
    crosshair: {
      horizontal: { line: { color: s.crosshairColor || '#6b7280' }, text: { backgroundColor: '#374151', color: '#ffffff' } },
      vertical: { line: { color: s.crosshairColor || '#6b7280' }, text: { backgroundColor: '#374151', color: '#ffffff' } },
    },
    overlay: {
      point: {
        color: '#2563eb',
        borderColor: '#ffffff',
        borderSize: 1.5,
        radius: 4,
        activeColor: '#ef4444',
        activeBorderColor: '#ffffff',
        activeBorderSize: 2,
        activeRadius: 5.5,
      },
      line: {
        style: 'solid',
        smooth: false,
        color: '#3b82f6',
        size: 2.5,
        dashedValue: [2, 2],
      },
      rect: {
        style: 'stroke_fill',
        color: 'rgba(59, 130, 246, 0.18)',
        borderColor: '#3b82f6',
        borderSize: 2,
        borderRadius: 0,
      },
      polygon: {
        style: 'stroke_fill',
        color: 'rgba(59, 130, 246, 0.18)',
        borderColor: '#3b82f6',
        borderSize: 2,
      },
      circle: {
        style: 'stroke_fill',
        color: 'rgba(59, 130, 246, 0.18)',
        borderColor: '#3b82f6',
        borderSize: 2,
      },
      arc: {
        style: 'stroke',
        color: '#3b82f6',
        size: 2.5,
      },
      text: {
        color: '#ffffff',
        size: 13,
        family: 'sans-serif',
        weight: 'bold',
        paddingLeft: 6,
        paddingRight: 6,
        paddingTop: 4,
        paddingBottom: 4,
        borderStyle: 'solid',
        borderSize: 1.5,
        borderColor: '#3b82f6',
        borderRadius: 4,
        backgroundColor: 'rgba(17, 24, 39, 0.92)',
      },
    },
  };
}

export const CHART_STYLES = buildKLineStyles(getStoredChartStyles());

// Outils de dessin natifs & personnalisés KLineCharts (façon TradingView & MT5)
export const DRAW_TOOLS = [
  // Lignes & Canaux
  { name: 'segment', label: 'Ligne de tendance', Icon: Slash, group: 'Lignes' },
  { name: 'path', label: 'Trajectoire / Path (TradingView)', Icon: Route, group: 'Lignes' },
  { name: 'horizontalRayLine', label: 'Demi-droite horizontale', Icon: ArrowRight, group: 'Lignes' },
  { name: 'rayLine', label: 'Demi-droite orientée', Icon: MoveUpRight, group: 'Lignes' },
  { name: 'horizontalStraightLine', label: 'Ligne horizontale', Icon: Minus, group: 'Lignes' },
  { name: 'verticalStraightLine', label: 'Ligne verticale', Icon: SeparatorVertical, group: 'Lignes' },
  { name: 'priceLine', label: 'Ligne de prix', Icon: Tag, group: 'Lignes' },
  { name: 'priceAlertLine', label: 'Alerte de prix (TradingView)', Icon: Bell, group: 'Lignes' },
  { name: 'parallelStraightLine', label: 'Canal parallèle', Icon: Equal, group: 'Lignes' },
  // Formes & Gann
  { name: 'rect', label: 'Rectangle / Zone', Icon: Square, group: 'Formes' },
  { name: 'fibonacciLine', label: 'Retracement Fibonacci', Icon: AlignJustify, group: 'Formes' },
  { name: 'gannBox', label: 'Boîte de Gann', Icon: Grid, group: 'Formes' },
  // Positions & Risk-Reward
  { name: 'positionLong', label: 'Position Long (Achat / R:R)', Icon: TrendingUp, group: 'Positions' },
  { name: 'positionShort', label: 'Position Short (Vente / R:R)', Icon: TrendingDown, group: 'Positions' },
  // Flèches & Signaux
  { name: 'arrow', label: 'Flèche', Icon: ArrowUpRight, group: 'Flèches' },
  { name: 'arrowMarker', label: 'Marqueur flèche', Icon: MapPin, group: 'Flèches' },
  { name: 'arrowUp', label: 'Flèche signal haut (▲)', Icon: ArrowUp, group: 'Flèches' },
  { name: 'arrowDown', label: 'Flèche signal bas (▼)', Icon: ArrowDown, group: 'Flèches' },
  // Elliott & Tracés
  { name: 'elliottImpulse', label: "Vague d'Elliott (1-2-3-4-5)", Icon: Waves, group: 'Elliott & Dessin' },
  { name: 'elliottCorrection', label: "Vague d'Elliott (A-B-C)", Icon: GitCommit, group: 'Elliott & Dessin' },
  { name: 'brush', label: 'Pinceau (main levée)', Icon: Paintbrush, group: 'Elliott & Dessin' },
  { name: 'text', label: 'Texte / Annotation', Icon: Type, group: 'Elliott & Dessin' },
];

// Indicateurs intégrés et personnalisés
export const MAIN_INDICATORS = ['MA', 'EMA', 'BOLL', 'ICT_KZ'];
export const SUB_INDICATORS = ['RSI', 'MACD', 'KDJ'];

export const INDICATOR_LABELS = {
  MA: 'Moyenne Mobile (MA)',
  EMA: 'Moyenne Exponentielle (EMA)',
  BOLL: 'Bandes de Bollinger (BOLL)',
  ICT_KZ: 'ICT Kill Zones (Sessions)',
  RSI: 'RSI (Relative Strength)',
  MACD: 'MACD',
  KDJ: 'Oscillateur KDJ',
};

// Mesure précise de la largeur en pixels d'un texte sur le canvas 2D pour découper proprement la ligne (façon TradingView)
let _lfxTextMeasureCtx = null;
function measureOverlayTextWidth(text, fontSize = 14, weightStr = 'normal', family = 'sans-serif') {
  try {
    if (typeof document !== 'undefined') {
      if (!_lfxTextMeasureCtx) {
        const c = document.createElement('canvas');
        _lfxTextMeasureCtx = c.getContext('2d');
      }
      if (_lfxTextMeasureCtx) {
        _lfxTextMeasureCtx.font = `${weightStr} ${fontSize}px ${family}`;
        const lines = String(text || '').split('\n');
        let maxW = 0;
        for (const l of lines) {
          const w = _lfxTextMeasureCtx.measureText(l).width;
          if (w > maxW) maxW = w;
        }
        return Math.ceil(maxW);
      }
    }
  } catch (_) {}
  const maxLen = Math.max(...String(text || '').split('\n').map((s) => s.length), 1);
  return Math.ceil(maxLen * fontSize * 0.58);
}

// Générateur de figures TradingView pour une ligne [p1, p2] avec texte positionné :
// - Vertical (vAlign) : 'top' (au-dessus), 'middle' (au milieu avec coupure nette de la ligne autour du texte), 'bottom' (en-dessous)
// - Horizontal (align) : 'left' (gauche), 'center' (centre), 'right' (droite)
function buildLineWithTextFigures({
  p1,
  p2,
  lineColor = '#3b82f6',
  lineSize = 2,
  lineStyle = 'solid',
  dashedValue,
  extendData,
  includeTouchHitbox = true,
  endpointCircles = [p1, p2],
}) {
  const figures = [];
  if (!p1 || !p2) return figures;

  const ext = typeof extendData === 'string' ? { text: extendData } : (extendData || {});
  const rawText = ext.text != null ? String(ext.text) : '';
  const hasText = rawText.trim().length > 0;

  const vAlign = String(ext.vAlign || ext.verticalAlign || 'middle').toLowerCase(); // 'top' | 'middle' | 'bottom'
  const hAlign = String(ext.align || ext.hAlign || 'center').toLowerCase(); // 'left' | 'center' | 'right'
  const fontSize = Number(ext.fontSize) || 16;
  const isBold = ext.bold !== false;
  const isItalic = Boolean(ext.italic);
  const weightStr = isItalic && isBold ? 'italic bold' : isItalic ? 'italic' : isBold ? 'bold' : 'normal';
  const textColor = ext.textColor || ext.color || lineColor || '#ffffff';

  // Ordonner de gauche à droite pour que Left = côté gauche et Right = côté droit
  const [pL, pR] = (p1.x < p2.x || (p1.x === p2.x && p1.y <= p2.y)) ? [p1, p2] : [p2, p1];
  const dx = pR.x - pL.x;
  const dy = pR.y - pL.y;
  const segLen = Math.hypot(dx, dy);

  const lineStyles = {
    color: lineColor,
    size: lineSize,
    style: lineStyle,
    dashedValue: dashedValue || (lineStyle === 'dashed' ? [6, 4] : undefined),
  };

  if (!hasText || segLen < 4) {
    figures.push({
      type: 'line',
      attrs: { coordinates: [p1, p2] },
      styles: lineStyles,
    });
  } else {
    const ux = dx / segLen;
    const uy = dy / segLen;
    const textW = measureOverlayTextWidth(rawText, fontSize, weightStr);
    const gapPad = 8;
    const halfGap = textW / 2 + gapPad;

    // Calcul de la position le long du segment [pL, pR]
    let dCenter = segLen / 2;
    const edgeMargin = Math.min(28, segLen * 0.16);
    if (hAlign === 'left') {
      dCenter = Math.min(segLen / 2, edgeMargin + halfGap);
    } else if (hAlign === 'right') {
      dCenter = Math.max(segLen / 2, segLen - edgeMargin - halfGap);
    }

    const cx = pL.x + ux * dCenter;
    const cy = pL.y + uy * dCenter;

    if (vAlign === 'middle') {
      // Comme sur TradingView : couper la ligne de part et d'autre du texte pour qu'elle ne barre pas le texte
      const d1 = Math.max(0, dCenter - halfGap);
      const d2 = Math.min(segLen, dCenter + halfGap);

      if (d1 > 2) {
        figures.push({
          type: 'line',
          attrs: {
            coordinates: [
              pL,
              { x: pL.x + ux * d1, y: pL.y + uy * d1 },
            ],
          },
          styles: lineStyles,
        });
      }
      if (segLen - d2 > 2) {
        figures.push({
          type: 'line',
          attrs: {
            coordinates: [
              { x: pL.x + ux * d2, y: pL.y + uy * d2 },
              pR,
            ],
          },
          styles: lineStyles,
        });
      }

      figures.push({
        type: 'text',
        attrs: { x: cx, y: cy, text: rawText, align: 'center', baseline: 'middle' },
        styles: {
          color: textColor,
          size: fontSize,
          weight: weightStr,
          family: 'sans-serif',
          paddingLeft: 2,
          paddingRight: 2,
          paddingTop: 0,
          paddingBottom: 0,
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderSize: 0,
        },
      });
    } else {
      // Top ou Bottom : ligne continue + texte au-dessus ou en-dessous de la ligne
      figures.push({
        type: 'line',
        attrs: { coordinates: [p1, p2] },
        styles: lineStyles,
      });

      const verticalOffset = lineSize / 2 + 6;
      const ty = vAlign === 'top' ? cy - verticalOffset : cy + verticalOffset;
      const baseline = vAlign === 'top' ? 'bottom' : 'top';

      figures.push({
        type: 'text',
        attrs: { x: cx, y: ty, text: rawText, align: 'center', baseline },
        styles: {
          color: textColor,
          size: fontSize,
          weight: weightStr,
          family: 'sans-serif',
          paddingLeft: 2,
          paddingRight: 2,
          paddingTop: 0,
          paddingBottom: 0,
          backgroundColor: 'transparent',
          borderColor: 'transparent',
          borderSize: 0,
        },
      });
    }
  }

  // Couloir tactile invisible élargi (28px de large) sur toute la longueur pour attraper/déplacer facilement la ligne
  if (includeTouchHitbox && segLen > 0) {
    const nx = (-dy / segLen) * 14;
    const ny = (dx / segLen) * 14;
    figures.push({
      type: 'polygon',
      attrs: {
        coordinates: [
          { x: pL.x + nx, y: pL.y + ny },
          { x: pR.x + nx, y: pR.y + ny },
          { x: pR.x - nx, y: pR.y - ny },
          { x: pL.x - nx, y: pL.y - ny },
        ],
      },
      styles: { style: 'fill', color: 'rgba(0,0,0,0)' },
    });
  }

  // Poignées visuelles TradingView sur les points d'ancrage (ignoreEvent: true pour que l'intercepteur tactile gère l'étirement sans déplacer tout l'outil)
  if (Array.isArray(endpointCircles)) {
    endpointCircles.forEach((pt) => {
      if (pt && pt.x != null && pt.y != null) {
        figures.push({
          type: 'circle',
          attrs: { x: pt.x, y: pt.y, r: 5 },
          styles: {
            style: 'stroke_fill',
            color: '#ffffff',
            borderColor: lineColor || '#2563eb',
            borderSize: 2,
          },
          ignoreEvent: true,
        });
      }
    });
  }

  return figures;
}

// Vérifie qu'un outil a réellement reçu au moins 1 point cliqué sur le graphique (empêche l'apparition avant le clic)
function hasOverlayStarted(overlay) {
  return Array.isArray(overlay?.points) && overlay.points.length > 0 && overlay.points[0]?.value != null;
}

function makeAnchorDotFigure(pt, color = '#2563eb') {
  return [{
    type: 'circle',
    attrs: { x: pt.x, y: pt.y, r: 5 },
    styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 },
    ignoreEvent: true,
  }];
}

// Enregistrement unique de tous les overlays personnalisés et de l'indicateur ICT Kill Zones
let customOverlaysRegistered = false;
export function ensureCustomOverlaysAndIndicators() {
  if (customOverlaysRegistered) return;
  try {
  // 0. Segment / Ligne de tendance personnalisée façon TradingView (avec texte Top/Middle/Bottom & Left/Center/Right)
  registerOverlay({
    name: 'segment',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];
      const rawColor = ext.lineColor || overlay?.styles?.line?.color || '#3b82f6';
      const lineColor = ext.lineColor && ext.lineOpacity !== undefined ? hexToRgba(rawColor, Number(ext.lineOpacity)) : rawColor;
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], lineColor);
      }
      const [p1, p2] = coordinates;
      const lineSize = Number(ext.lineWidth) || overlay?.styles?.line?.size || 2;
      const rawStyle = ext.lineStyle || overlay?.styles?.line?.style || 'solid';
      const lineStyle = rawStyle === 'solid' ? 'solid' : 'dashed';
      const dashedValue = overlay?.styles?.line?.dashedValue || (rawStyle === 'dotted' ? [2, 3] : rawStyle === 'dashed' ? [6, 4] : undefined);
      const showHandles = isOverlayCurrentlySelected(overlay);
      return buildLineWithTextFigures({
        p1,
        p2,
        lineColor,
        lineSize,
        lineStyle,
        dashedValue,
        extendData: overlay.extendData,
        includeTouchHitbox: true,
        endpointCircles: showHandles ? [p1, p2] : [],
      });
    },
  });

  // 0b. Demi-droite horizontale (horizontalRayLine) avec support texte TradingView
  registerOverlay({
    name: 'horizontalRayLine',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];
      const rawColor = ext.lineColor || overlay?.styles?.line?.color || '#3b82f6';
      const lineColor = ext.lineColor && ext.lineOpacity !== undefined ? hexToRgba(rawColor, Number(ext.lineOpacity)) : rawColor;
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], lineColor);
      }
      const p1 = coordinates[0];
      const p2Raw = coordinates[1];
      const goLeft = p2Raw && p2Raw.x < p1.x;
      const endX = goLeft ? 0 : (bounding?.width || 1200);
      const pEnd = { x: endX, y: p1.y };
      const lineSize = Number(ext.lineWidth) || overlay?.styles?.line?.size || 2;
      const rawStyle = ext.lineStyle || overlay?.styles?.line?.style || 'solid';
      const lineStyle = rawStyle === 'solid' ? 'solid' : 'dashed';
      const dashedValue = overlay?.styles?.line?.dashedValue || (rawStyle === 'dotted' ? [2, 3] : rawStyle === 'dashed' ? [6, 4] : undefined);
      const showHandles = isOverlayCurrentlySelected(overlay);
      return buildLineWithTextFigures({
        p1,
        p2: pEnd,
        lineColor,
        lineSize,
        lineStyle,
        dashedValue,
        extendData: overlay.extendData,
        includeTouchHitbox: true,
        endpointCircles: showHandles ? (p2Raw ? [p1, { x: p2Raw.x, y: p1.y }] : [p1]) : [],
      });
    },
    performEventPressedMove: ({ points, performPoint }) => {
      if (points[0] && performPoint) {
        points[0].value = performPoint.value;
        if (points[1]) points[1].value = performPoint.value;
      }
    },
    performEventMoveForDrawing: ({ currentStep, points, performPoint }) => {
      if (currentStep === 2 && points[0] && performPoint) {
        performPoint.value = points[0].value;
      }
    },
  });

  // 0c. Ligne horizontale (horizontalStraightLine) avec support texte TradingView
  registerOverlay({
    name: 'horizontalStraightLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];
      const p1 = coordinates[0];
      const w = bounding?.width || 1200;
      const rawColor = ext.lineColor || overlay?.styles?.line?.color || '#3b82f6';
      const lineColor = ext.lineColor && ext.lineOpacity !== undefined ? hexToRgba(rawColor, Number(ext.lineOpacity)) : rawColor;
      const lineSize = Number(ext.lineWidth) || overlay?.styles?.line?.size || 2;
      const rawStyle = ext.lineStyle || overlay?.styles?.line?.style || 'solid';
      const lineStyle = rawStyle === 'solid' ? 'solid' : 'dashed';
      const dashedValue = overlay?.styles?.line?.dashedValue || (rawStyle === 'dotted' ? [2, 3] : rawStyle === 'dashed' ? [6, 4] : undefined);
      const showHandles = isOverlayCurrentlySelected(overlay);
      return buildLineWithTextFigures({
        p1: { x: 0, y: p1.y },
        p2: { x: w, y: p1.y },
        lineColor,
        lineSize,
        lineStyle,
        dashedValue,
        extendData: overlay.extendData,
        includeTouchHitbox: true,
        endpointCircles: showHandles ? [p1] : [],
      });
    },
  });

  // 0d. Demi-droite orientée (rayLine) avec support texte TradingView
  registerOverlay({
    name: 'rayLine',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];
      const rawColor = ext.lineColor || overlay?.styles?.line?.color || '#3b82f6';
      const lineColor = ext.lineColor && ext.lineOpacity !== undefined ? hexToRgba(rawColor, Number(ext.lineOpacity)) : rawColor;
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], lineColor);
      }
      const [p1, p2] = coordinates;
      const w = bounding?.width || 1200;
      const h = bounding?.height || 800;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      let pFar = p2;
      if (Math.hypot(dx, dy) > 1) {
        const scale = Math.max(w, h) * 2 / Math.hypot(dx, dy);
        pFar = { x: p1.x + dx * scale, y: p1.y + dy * scale };
      }
      const lineSize = Number(ext.lineWidth) || overlay?.styles?.line?.size || 2;
      const rawStyle = ext.lineStyle || overlay?.styles?.line?.style || 'solid';
      const lineStyle = rawStyle === 'solid' ? 'solid' : 'dashed';
      const dashedValue = overlay?.styles?.line?.dashedValue || (rawStyle === 'dotted' ? [2, 3] : rawStyle === 'dashed' ? [6, 4] : undefined);
      const showHandles = isOverlayCurrentlySelected(overlay);
      const figs = buildLineWithTextFigures({
        p1,
        p2,
        lineColor,
        lineSize,
        lineStyle,
        dashedValue,
        extendData: overlay.extendData,
        includeTouchHitbox: true,
        endpointCircles: showHandles ? [p1, p2] : [],
      });
      figs.unshift({
        type: 'line',
        attrs: { coordinates: [p2, pFar] },
        styles: {
          color: lineColor,
          size: lineSize,
          style: lineStyle,
          dashedValue: dashedValue || (lineStyle === 'dashed' ? [6, 4] : undefined),
        },
      });
      return figs;
    },
  });

  // 1. Trajectoire / Path façon TradingView (multi-segments consécutifs avec flèche de fin — totalStep: 2 car géré par useChartOverlayManager pour éviter toute réactivation de dessin au retour sur la paire)
  registerOverlay({
    name: 'path',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];
      const rawColor = ext.lineColor || overlay?.styles?.line?.color || '#3b82f6';
      const lineColor = ext.lineColor && ext.lineOpacity !== undefined ? hexToRgba(rawColor, Number(ext.lineOpacity)) : rawColor;
      const lineSize = Number(ext.lineWidth) || overlay?.styles?.line?.size || 2.5;
      const rawStyle = ext.lineStyle || overlay?.styles?.line?.style || 'solid';
      const lineStyle = rawStyle === 'solid' ? 'solid' : 'dashed';
      const dashedValue = overlay?.styles?.line?.dashedValue || (rawStyle === 'dotted' ? [2, 3] : rawStyle === 'dashed' ? [6, 4] : undefined);
      const showHandles = isOverlayCurrentlySelected(overlay);

      const figures = [
        {
          type: 'line',
          attrs: { coordinates },
          styles: {
            color: lineColor,
            size: lineSize,
            style: lineStyle,
            dashedValue,
          },
        },
      ];

      for (let i = 1; i < coordinates.length; i++) {
        const pA = coordinates[i - 1];
        const pB = coordinates[i];
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const len = Math.hypot(dx, dy);
        if (len > 0) {
          const ux = (-dy / len) * 14;
          const uy = (dx / len) * 14;
          figures.push({
            type: 'polygon',
            attrs: {
              coordinates: [
                { x: pA.x + ux, y: pA.y + uy },
                { x: pB.x + ux, y: pB.y + uy },
                { x: pB.x - ux, y: pB.y - uy },
                { x: pA.x - ux, y: pA.y - uy },
              ],
            },
            styles: { style: 'fill', color: 'rgba(0,0,0,0)' },
          });
        }
      }

      if (showHandles) {
        coordinates.forEach((pt) => {
          figures.push({
            type: 'circle',
            attrs: { x: pt.x, y: pt.y, r: 5 },
            styles: { style: 'stroke_fill', color: '#ffffff', borderColor: lineColor, borderSize: 2 },
            ignoreEvent: true,
          });
        });
      }

      if (coordinates.length >= 2) {
        const p1 = coordinates[coordinates.length - 2];
        const p2 = coordinates[coordinates.length - 1];
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const headLen = Math.max(10, lineSize * 4.2);
        const w1 = {
          x: p2.x - headLen * Math.cos(angle - Math.PI / 6),
          y: p2.y - headLen * Math.sin(angle - Math.PI / 6),
        };
        const w2 = {
          x: p2.x - headLen * Math.cos(angle + Math.PI / 6),
          y: p2.y - headLen * Math.sin(angle + Math.PI / 6),
        };
        figures.push({
          type: 'polygon',
          attrs: { coordinates: [p2, w1, w2] },
          styles: {
            style: 'fill',
            color: lineColor,
          },
        });
      }

      return figures;
    },
  });

  // 2. Rectangle / Zone avec 8 points d'étirement (Haut, Bas, Gauche, Droite + 4 Coins) et texte TradingView
  registerOverlay({
    name: 'rect',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay, bounding }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];

      const a = coordinates[0];
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(a, '#2563eb');
      }
      const b = coordinates[1];
      const toolScale = Math.max(0.4, Math.min(2.5, Number(ext.toolScale) || 1));

      const baseBorderColor = ext.borderColor || overlay?.styles?.polygon?.borderColor || overlay?.styles?.rect?.borderColor || overlay?.styles?.line?.color || '#7e57c2';
      const borderOpacity = ext.borderOpacity !== undefined ? Number(ext.borderOpacity) : 1;
      const strokeColor = hexToRgba(baseBorderColor, borderOpacity);
      const strokeSize = (Number(ext.lineWidth) || overlay?.styles?.polygon?.borderSize || overlay?.styles?.rect?.borderSize || overlay?.styles?.line?.size || 1.5) * toolScale;
      const rawLineStyle = ext.lineStyle || overlay?.styles?.polygon?.borderStyle || overlay?.styles?.rect?.borderStyle || overlay?.styles?.line?.style || 'solid';
      const strokeStyle = rawLineStyle === 'solid' ? 'solid' : 'dashed';
      const dashedValue = rawLineStyle === 'dotted' ? [2, 3] : rawLineStyle === 'dashed' ? [6, 4] : undefined;

      const showBg = ext.showBackground !== false;
      const baseBgColor = ext.bgColor || baseBorderColor;
      const bgOpacity = ext.bgOpacity !== undefined ? Number(ext.bgOpacity) : 0.20;
      const fillColor = showBg
        ? (ext.bgColor || ext.bgOpacity !== undefined ? hexToRgba(baseBgColor, bgOpacity) : (overlay?.styles?.polygon?.color || overlay?.styles?.rect?.color || hexToRgba(baseBorderColor, 0.20)))
        : 'transparent';

      const extendMode = ext.extendMode || 'none';
      const rawMinX = Math.min(a.x, b.x);
      const rawMaxX = Math.max(a.x, b.x);
      const minX = (extendMode === 'left' || extendMode === 'both') ? 0 : rawMinX;
      const maxX = (extendMode === 'right' || extendMode === 'both') ? Math.max(rawMaxX, bounding?.width || 2400) : rawMaxX;
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      const midX = (rawMinX + rawMaxX) / 2;
      const midY = (minY + maxY) / 2;

      const figures = [
        {
          type: 'polygon',
          attrs: { coordinates: [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }] },
          styles: {
            style: showBg ? 'stroke_fill' : 'stroke',
            color: fillColor,
            borderColor: strokeColor,
            borderSize: strokeSize,
            borderStyle: strokeStyle,
            borderDashedValue: dashedValue,
          },
        },
      ];

      if (ext.showMiddleLine) {
        const mColor = ext.middleLineColor || '#ba68c8';
        const mStyle = ext.middleLineStyle || 'dashed';
        figures.push({
          type: 'line',
          attrs: { coordinates: [{ x: minX, y: midY }, { x: maxX, y: midY }] },
          styles: {
            color: mColor,
            size: Math.max(1, strokeSize),
            style: mStyle === 'solid' ? 'solid' : 'dashed',
            dashedValue: mStyle === 'dotted' ? [2, 3] : mStyle === 'dashed' ? [6, 4] : undefined,
          },
          ignoreEvent: true,
        });
      }

      if (ext.text) {
        const txt = String(ext.text || '');
        if (txt.trim()) {
          const hAlign = String(ext.align || 'center').toLowerCase();
          const vAlign = String(ext.vAlign || ext.verticalAlign || 'middle').toLowerCase();
          const fontSize = Math.max(6, Math.round((Number(ext.fontSize) || 14) * toolScale));
          const isBold = ext.bold !== false;
          const isItalic = Boolean(ext.italic);
          const weightStr = isItalic && isBold ? 'italic bold' : isItalic ? 'italic' : isBold ? 'bold' : 'normal';
          const baseTxtColor = ext.textColor || ext.color || baseBorderColor || '#ffffff';
          const textColor = hexToRgba(baseTxtColor, ext.textOpacity !== undefined ? Number(ext.textOpacity) : 1);

          let tx = midX;
          if (hAlign === 'left') tx = minX + 10;
          else if (hAlign === 'right') tx = maxX - 10;

          let ty = midY;
          let baseline = 'middle';
          if (vAlign === 'top') {
            ty = minY + 6;
            baseline = 'top';
          } else if (vAlign === 'bottom') {
            ty = maxY - 6;
            baseline = 'bottom';
          }

          figures.push({
            type: 'text',
            attrs: { x: tx, y: ty, text: txt, align: hAlign, baseline },
            styles: {
              color: textColor,
              size: fontSize,
              weight: weightStr,
              family: 'sans-serif',
              paddingLeft: 4,
              paddingRight: 4,
              paddingTop: 2,
              paddingBottom: 2,
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderSize: 0,
            }
          });
        }
      }

      // 8 points d'étirement visuels : 4 coins + 4 côtés (Haut, Bas, Gauche, Droite) - visibles uniquement quand l'outil est sélectionné
      if (isOverlayCurrentlySelected(overlay)) {
        const handlePts = [
          { x: minX, y: minY }, // Coin Haut-Gauche
          { x: midX, y: minY }, // Côté Haut
          { x: maxX, y: minY }, // Coin Haut-Droit
          { x: maxX, y: midY }, // Côté Droit
          { x: maxX, y: maxY }, // Coin Bas-Droit
          { x: midX, y: maxY }, // Côté Bas
          { x: minX, y: maxY }, // Coin Bas-Gauche
          { x: minX, y: midY }, // Côté Gauche
        ];
        handlePts.forEach((pt) => {
          figures.push({
            type: 'circle',
            attrs: { x: pt.x, y: pt.y, r: 5 },
            styles: {
              style: 'stroke_fill',
              color: '#ffffff',
              borderColor: strokeColor || '#2563eb',
              borderSize: 2,
            },
            ignoreEvent: true,
          });
        });
      }

      return figures;
    },
  });

  // 2b. Retracement Fibonacci ICT / OTE + configuration dynamique complète TradingView
  registerOverlay({
    name: 'fibonacciLine',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay, bounding }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];

      const p1 = coordinates[0];
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(p1, '#2563eb');
      }
      const p2 = coordinates[1];
      const toolScale = Math.max(0.4, Math.min(2.5, Number(ext.toolScale) || 1));
      const baseLineSize = Number(ext.lineWidth) || Number(overlay?.styles?.line?.size) || 2;
      const lineSize = Math.max(0.8, baseLineSize * toolScale);
      const fontSize = Math.max(7, Math.round((Number(ext.fontSize) || 12) * toolScale));

      const rawLeftX = Math.min(p1.x, p2.x);
      const rawRightX = Math.max(rawLeftX + 36, Math.max(p1.x, p2.x));
      const extendMode = ext.extendMode || 'none';
      const drawLeftX = (extendMode === 'left' || extendMode === 'both') ? 0 : rawLeftX;
      const drawRightX = (extendMode === 'right' || extendMode === 'both') ? Math.max(rawRightX, bounding?.width || 2400) : rawRightX;

      const DEFAULT_FIB_LEVELS = [
        { level: 0, enabled: true, color: '#f23645' },
        { level: 0.236, enabled: false, color: '#f77c80' },
        { level: 0.382, enabled: false, color: '#ffb74d' },
        { level: 0.5, enabled: true, color: '#22ab94' },
        { level: 0.62, enabled: true, color: '#00897b' },
        { level: 0.705, enabled: true, color: '#2962ff' },
        { level: 0.79, enabled: true, color: '#00bcd4' },
        { level: 1, enabled: true, color: '#787b86' },
      ];
      const levels = Array.isArray(ext.levels) && ext.levels.length > 0
        ? ext.levels.filter((l) => l.enabled !== false)
        : DEFAULT_FIB_LEVELS.filter((l) => l.enabled);

      const useOneColor = Boolean(ext.useOneColor && ext.lineColor);
      const showTrendLine = ext.showTrendLine !== false;
      const trendLineColor = ext.trendLineColor || '#787b86';
      const trendLineStyle = ext.trendLineStyle || 'dashed';
      const levelsLineStyle = ext.levelsLineStyle || 'solid';
      const isReverse = Boolean(ext.reverse);
      const showPrices = Boolean(ext.showPrices);
      const showLevels = ext.showLevels !== false;
      const levelsFormat = ext.levelsFormat || 'Values';
      const labelsAlignH = ext.labelsAlignH || 'Right';
      const labelsAlignV = ext.labelsAlignV || 'Middle';
      const showBackground = Boolean(ext.showBackground);
      const bgOpacity = ext.bgOpacity !== undefined ? Number(ext.bgOpacity) : 0.14;

      const figures = [];
      if (showTrendLine) {
        figures.push({
          type: 'line',
          attrs: { coordinates: [p1, p2] },
          styles: {
            color: trendLineColor,
            size: Math.max(1, 1.5 * toolScale),
            style: trendLineStyle,
            dashedValue: trendLineStyle === 'dashed' ? [6, 5] : undefined,
          },
        });
      }

      const p1Val = Number(overlay.points?.[0]?.value ?? 0);
      const p2Val = Number(overlay.points?.[1]?.value ?? 0);

      const computedLevels = levels
        .map((item) => {
          const lvl = Number(item.level);
          const ratio = isReverse ? (1 - lvl) : lvl;
          const y = p2.y + (p1.y - p2.y) * ratio;
          const priceAtLevel = p2Val + (p1Val - p2Val) * ratio;
          const color = useOneColor ? ext.lineColor : (item.color || '#2962ff');
          return { ...item, lvl, y, priceAtLevel, color };
        })
        .sort((a, b) => a.y - b.y);

      if (showBackground && computedLevels.length >= 2) {
        for (let i = 0; i < computedLevels.length - 1; i++) {
          const top = computedLevels[i];
          const bot = computedLevels[i + 1];
          figures.push({
            type: 'polygon',
            attrs: {
              coordinates: [
                { x: drawLeftX, y: top.y },
                { x: drawRightX, y: top.y },
                { x: drawRightX, y: bot.y },
                { x: drawLeftX, y: bot.y },
              ],
            },
            styles: {
              style: 'fill',
              color: hexToRgba(bot.color, bgOpacity),
            },
            ignoreEvent: true,
          });
        }
      }

      computedLevels.forEach((item) => {
        figures.push({
          type: 'line',
          attrs: {
            coordinates: [
              { x: drawLeftX, y: item.y },
              { x: drawRightX, y: item.y },
            ],
          },
          styles: {
            color: item.color,
            size: lineSize,
            style: levelsLineStyle,
            dashedValue: levelsLineStyle === 'dashed' ? [6, 4] : undefined,
          },
        });
        figures.push({
          type: 'line',
          attrs: {
            coordinates: [
              { x: drawLeftX, y: item.y },
              { x: drawRightX, y: item.y },
            ],
          },
          styles: {
            color: 'rgba(0,0,0,0)',
            size: 14,
            style: 'solid',
          },
        });

        if (showLevels || showPrices) {
          const lvlText = showLevels
            ? (levelsFormat === 'Percent' ? `${(item.lvl * 100).toFixed(1)}%` : String(item.lvl))
            : '';
          const priceText = showPrices && p1Val ? `(${item.priceAtLevel.toFixed(p1Val > 50 ? 2 : 5)})` : '';
          const fullText = [lvlText, priceText].filter(Boolean).join(' ');
          const textX = labelsAlignH === 'Left' ? drawLeftX + 6 : labelsAlignH === 'Center' ? (drawLeftX + drawRightX) / 2 : (extendMode === 'right' || extendMode === 'both' ? rawRightX + 8 : drawRightX + 8);
          const align = labelsAlignH === 'Center' ? 'center' : 'left';
          const textY = labelsAlignV === 'Top' ? item.y - 8 : labelsAlignV === 'Bottom' ? item.y + 10 : item.y;
          figures.push({
            type: 'text',
            attrs: {
              x: textX,
              y: textY,
              text: fullText,
              align,
              baseline: 'middle',
            },
            styles: {
              color: item.color,
              size: fontSize,
              weight: 'normal',
              family: 'sans-serif',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderSize: 0,
              paddingLeft: 0,
              paddingRight: 0,
              paddingTop: 0,
              paddingBottom: 0,
            },
            ignoreEvent: true,
          });
        }
      });

      // Poignées d'étirement sur p1 et p2 (visibles uniquement quand l'outil est sélectionné)
      if (isOverlayCurrentlySelected(overlay)) {
        [p1, p2].forEach((pt) => {
          figures.push({
            type: 'circle',
            attrs: { x: pt.x, y: pt.y, r: 5 },
            styles: {
              style: 'stroke_fill',
              color: '#ffffff',
              borderColor: '#2563eb',
              borderSize: 2,
            },
            ignoreEvent: true,
          });
        });
      }

      return figures;
    },
  });

  // 3. Texte / Annotation (écriture directe sur la zone cliquée du graphique + styles complets TradingView)
  registerOverlay({
    name: 'text',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      if (ext.hidden) return [];

      let rawText = ext.text != null ? String(ext.text) : '';
      if (ext.textWrap && rawText.length > 28) {
        rawText = rawText.replace(/(.{1,28})(\s+|$)/g, '$1\n').trim();
      }
      const align = ext.align || 'left';
      const vAlign = String(ext.vAlign || 'middle').toLowerCase();
      const toolScale = Math.max(0.4, Math.min(2.5, Number(ext.toolScale) || 1));
      const fontSize = Math.max(6, Math.round((Number(ext.fontSize) || 14) * toolScale));
      const isBold = ext.bold !== false;
      const isItalic = Boolean(ext.italic);
      const weightStr = isItalic && isBold ? 'italic bold' : isItalic ? 'italic' : isBold ? 'bold' : 'normal';
      const baseTextColor = ext.textColor || ext.color || overlay?.styles?.text?.borderColor || '#131722';
      const textColor = hexToRgba(baseTextColor, ext.textOpacity !== undefined ? Number(ext.textOpacity) : 1);
      const baseline = vAlign === 'top' ? 'bottom' : vAlign === 'bottom' ? 'top' : 'middle';

      const bgColor = ext.showBackground
        ? hexToRgba(ext.bgColor || '#2962ff', ext.bgOpacity !== undefined ? Number(ext.bgOpacity) : 0.25)
        : 'transparent';
      const borderColor = ext.showBorder ? (ext.borderColor || '#787b86') : 'transparent';
      const borderSize = ext.showBorder ? 1 : 0;

      if (!rawText.trim()) {
        return [{
          type: 'text',
          attrs: { x: coordinates[0].x, y: coordinates[0].y, text: '✎ |', align, baseline },
          styles: {
            color: '#94a3b8',
            size: fontSize,
            family: 'sans-serif',
            weight: 'normal',
            paddingLeft: 6,
            paddingRight: 6,
            paddingTop: 3,
            paddingBottom: 3,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            borderColor: textColor,
            borderSize: 1,
            borderRadius: 5,
          },
        }];
      }
      return [{
        type: 'text',
        attrs: { x: coordinates[0].x, y: coordinates[0].y, text: rawText, align, baseline },
        styles: {
          color: textColor,
          size: fontSize,
          family: 'sans-serif',
          weight: weightStr,
          paddingLeft: ext.showBackground || ext.showBorder ? 8 : 4,
          paddingRight: ext.showBackground || ext.showBorder ? 8 : 4,
          paddingTop: ext.showBackground || ext.showBorder ? 4 : 2,
          paddingBottom: ext.showBackground || ext.showBorder ? 4 : 2,
          backgroundColor: bgColor,
          borderColor,
          borderSize,
          borderRadius: 4,
        },
      }];
    },
  });

  // 4. Arrow (Flèche orientée avec support texte TradingView)
  registerOverlay({
    name: 'arrow',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#3b82f6';
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], color);
      }
      const p1 = coordinates[0];
      const p2 = coordinates[1];
      const ext = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      const toolScale = Math.max(0.4, Math.min(2.5, Number(ext.toolScale) || 1));
      const size = (overlay?.styles?.line?.size || 2) * toolScale;
      const lineStyle = overlay?.styles?.line?.style || 'solid';
      const dashedValue = overlay?.styles?.line?.dashedValue;
      const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const headLen = Math.max(10, size * 5);
      const w1 = { x: p2.x - headLen * Math.cos(angle - Math.PI / 6), y: p2.y - headLen * Math.sin(angle - Math.PI / 6) };
      const w2 = { x: p2.x - headLen * Math.cos(angle + Math.PI / 6), y: p2.y - headLen * Math.sin(angle + Math.PI / 6) };
      const showHandles = isOverlayCurrentlySelected(overlay);
      const figs = buildLineWithTextFigures({
        p1,
        p2,
        lineColor: color,
        lineSize: size,
        lineStyle,
        dashedValue,
        extendData: overlay.extendData,
        includeTouchHitbox: true,
        endpointCircles: showHandles ? [p1, p2] : [],
      });
      figs.push({ type: 'polygon', attrs: { coordinates: [p2, w1, w2] }, styles: { style: 'fill', color } });
      return figs;
    },
  });

  // 5. Arrow Marker (Marqueur flèche — taille ajustable via toolScale)
  registerOverlay({
    name: 'arrowMarker',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const p = coordinates[0];
      const scale = Math.max(0.4, Math.min(2.5, Number(overlay?.extendData?.toolScale) || 1));
      const color = overlay?.styles?.line?.color || '#3b82f6';
      return [
        { type: 'circle', attrs: { x: p.x, y: p.y - 20 * scale, r: 8 * scale }, styles: { style: 'fill', color } },
        { type: 'line', attrs: { coordinates: [{ x: p.x, y: p.y - 12 * scale }, { x: p.x, y: p.y - 2 * scale }] }, styles: { size: 2 * scale, color } },
        { type: 'polygon', attrs: { coordinates: [{ x: p.x, y: p.y }, { x: p.x - 5 * scale, y: p.y - 6 * scale }, { x: p.x + 5 * scale, y: p.y - 6 * scale }] }, styles: { style: 'fill', color } },
      ];
    },
  });

  // 6. Arrow Up (Signal Haussier ▲ — taille ajustable via toolScale)
  registerOverlay({
    name: 'arrowUp',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const p = coordinates[0];
      const scale = Math.max(0.4, Math.min(2.5, Number(overlay?.extendData?.toolScale) || 1));
      const color = overlay?.styles?.line?.color || overlay?.styles?.polygon?.borderColor || '#22c55e';
      return [
        { type: 'polygon', attrs: { coordinates: [{ x: p.x, y: p.y - 16 * scale }, { x: p.x - 8 * scale, y: p.y }, { x: p.x + 8 * scale, y: p.y }] }, styles: { style: 'fill', color } },
      ];
    },
  });

  // 7. Arrow Down (Signal Baissier ▼ — taille ajustable via toolScale)
  registerOverlay({
    name: 'arrowDown',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const p = coordinates[0];
      const scale = Math.max(0.4, Math.min(2.5, Number(overlay?.extendData?.toolScale) || 1));
      const color = overlay?.styles?.line?.color || overlay?.styles?.polygon?.borderColor || '#ef4444';
      return [
        { type: 'polygon', attrs: { coordinates: [{ x: p.x, y: p.y + 16 * scale }, { x: p.x - 8 * scale, y: p.y }, { x: p.x + 8 * scale, y: p.y }] }, styles: { style: 'fill', color } },
      ];
    },
  });

// Calcul précis façon TradingView de l'évolution du prix dans une zone Position Long ou Short
// Fonctionne à la fois pendant le Replay (quand le prix entre et évolue dans la zone) ET quand on pose l'outil sur une zone où le prix a déjà évolué !
function resolvePositionPriceProgress({ overlay, isLong, entryPrice, tpPrice, slPrice, pEntry, pTp, pSl, left, right, xAxis, yAxis }) {
  const candles = getChartCandlesData(overlay?.extendData?.symbol);
  const pt0 = overlay?.points?.[0] || {};
  const pt1 = overlay?.points?.[1] || {};
  const pt2 = overlay?.points?.[2] || {};

  let tsList = [pt0.timestamp, pt1.timestamp, pt2.timestamp].filter((t) => t != null && Number.isFinite(Number(t)));
  let idxList = [pt0.dataIndex, pt1.dataIndex, pt2.dataIndex].filter((i) => i != null && Number.isFinite(Number(i)));

  if (Array.isArray(candles) && candles.length > 0) {
    let minTs = tsList.length > 0 ? Math.min(...tsList) : null;
    let maxTs = tsList.length > 0 ? Math.max(...tsList) : null;
    let minIdx = idxList.length > 0 ? Math.min(...idxList) : null;
    let maxIdx = idxList.length > 0 ? Math.max(...idxList) : null;

    const slice = [];
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      if (!c) continue;
      const cTs = c.timestamp || (c.time ? c.time * 1000 : null);
      let inside = false;
      if (minTs != null && maxTs != null && cTs != null) {
        if (cTs >= minTs && cTs <= maxTs) inside = true;
      } else if (minIdx != null && maxIdx != null) {
        if (i >= minIdx && i <= maxIdx) inside = true;
      }
      if (inside) {
        slice.push({ candle: c, index: i, timestamp: cTs });
      }
    }

    if (slice.length > 0) {
      // Chercher la PREMIÈRE bougie dans la zone qui touche ou traverse le prix d'entrée (entryPrice)
      // Tant que le prix n'a pas réellement touché la zone d'entrée de l'outil, aucune évolution ni ligne pointillée ne doit apparaître !
      let activeStart = -1;
      for (let k = 0; k < slice.length; k++) {
        const c = slice[k].candle;
        const prev = k > 0 ? slice[k - 1].candle : (slice[k].index > 0 ? candles[slice[k].index - 1] : null);
        const touchedEntry = c.low <= entryPrice && c.high >= entryPrice;
        const crossedGap = prev != null && (
          (prev.close < entryPrice && c.low >= entryPrice) ||
          (prev.close > entryPrice && c.high <= entryPrice)
        );
        if (touchedEntry || crossedGap) {
          activeStart = k;
          break;
        }
      }

      if (activeStart >= 0) {
        const activeSlice = slice.slice(activeStart);
        let hitTp = null;
        let hitSl = null;
        let bestFavorable = null;
        let lastPoint = activeSlice[activeSlice.length - 1];

        for (const item of activeSlice) {
          const c = item.candle;
          if (isLong) {
            if (c.high >= tpPrice) {
              hitTp = { price: tpPrice, item };
              break;
            }
            if (c.low <= slPrice) {
              hitSl = { price: slPrice, item };
              break;
            }
            if (!bestFavorable || c.high > bestFavorable.price) {
              bestFavorable = { price: c.high, item };
            }
          } else {
            if (c.low <= tpPrice) {
              hitTp = { price: tpPrice, item };
              break;
            }
            if (c.high >= slPrice) {
              hitSl = { price: slPrice, item };
              break;
            }
            if (!bestFavorable || c.low < bestFavorable.price) {
              bestFavorable = { price: c.low, item };
            }
          }
        }

        let targetPrice = lastPoint.candle.close;
        let targetItem = lastPoint;

        if (hitTp) {
          targetPrice = hitTp.price;
          targetItem = hitTp.item;
        } else if (hitSl) {
          targetPrice = hitSl.price;
          targetItem = hitSl.item;
        } else if (bestFavorable) {
          const lastClose = lastPoint.candle.close;
          targetPrice = lastClose !== entryPrice ? lastClose : bestFavorable.price;
          targetItem = lastPoint;
        }

        let targetY = yAxis?.convertToPixel ? yAxis.convertToPixel(targetPrice) : null;
        let targetX = right;
        if (xAxis?.convertToPixel && targetItem?.index != null) {
          const px = xAxis.convertToPixel(targetItem.index);
          if (typeof px === 'number' && !isNaN(px)) {
            targetX = Math.max(left + 12, Math.min(right, px));
          }
        }
        return { price: targetPrice, y: targetY, x: targetX, hasEntered: true };
      }
    }
  }

  // Tant que le prix n'a pas touché la zone d'entrée de l'outil, ne tracer aucune évolution ni pointillés
  return { price: entryPrice, y: null, x: null, hasEntered: false };
}

  // 7b. Position Long (Risk / Reward TradingView — évolution du prix avec diagonale pointillée et double teinte zone évoluée / non évoluée)
  registerOverlay({
    name: 'positionLong',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay, xAxis, yAxis }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = overlay.extendData || {};
      if (ext.hidden) return [];
      const pEntry = coordinates[0];
      if (coordinates.length < 2 || !Array.isArray(overlay.points) || overlay.points.length < 2) {
        return makeAnchorDotFigure(pEntry, ext.profitColor || '#089981');
      }
      const pTp = coordinates[1];
      const pSl = coordinates[2] || { x: pTp.x, y: pEntry.y + Math.max(20, Math.abs(pEntry.y - pTp.y) * 0.55) };
      const left = Math.min(pEntry.x, pTp.x, pSl.x);
      const right = Math.max(left + 32, pEntry.x, pTp.x, pSl.x);
      const midX = (left + right) / 2;
      const toolScale = Math.max(0.4, Math.min(2.5, Number(ext.toolScale) || 1));
      const labelFontSize = Math.max(7, Math.round(((Number(ext.fontSize) || 12) * toolScale)));
      const profitColor = ext.profitColor || '#089981';
      const profitOpacity = ext.profitOpacity !== undefined ? Number(ext.profitOpacity) : 0.16;
      const stopColor = ext.stopColor || '#f23645';
      const stopOpacity = ext.stopOpacity !== undefined ? Number(ext.stopOpacity) : 0.16;
      const lineColor = ext.lineColor || '#787b86';
      const lineSize = Number(ext.lineSize) || 1.5;
      const customTextColor = ext.textColor ? hexToRgba(ext.textColor, ext.textOpacity !== undefined ? Number(ext.textOpacity) : 1) : null;
      const showStats = isOverlayCurrentlySelected(overlay) || Boolean(ext.alwaysShowStats);

      const entryPrice = overlay.points[0]?.value || 0;
      const tpPrice = overlay.points[1]?.value || (entryPrice * 1.003);
      const slPrice = overlay.points[2]?.value || (entryPrice - Math.abs(tpPrice - entryPrice) * 0.5);
      const risk = Math.abs(entryPrice - slPrice);
      const reward = Math.abs(tpPrice - entryPrice);
      const rr = risk > 0 ? (reward / risk).toFixed(2) : '—';

      const progress = resolvePositionPriceProgress({
        overlay,
        isLong: true,
        entryPrice,
        tpPrice,
        slPrice,
        pEntry,
        pTp,
        pSl,
        left,
        right,
        xAxis,
        yAxis,
      });
      const currentPrice = progress.price;
      const pCurrentY = progress.y;
      const pCurrentX = progress.x ?? right;

      const figures = [];

      // 1. Zone TP globale (zone non évoluée = teinte claire)
      figures.push({
        type: 'polygon',
        attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }, { x: right, y: pTp.y }, { x: left, y: pTp.y }] },
        styles: { style: 'stroke_fill', color: hexToRgba(profitColor, profitOpacity), borderColor: hexToRgba(profitColor, 0.65), borderSize: lineSize > 1 ? 1 : lineSize },
      });

      // 2. Zone SL globale (zone non évoluée = teinte claire)
      figures.push({
        type: 'polygon',
        attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }, { x: right, y: pSl.y }, { x: left, y: pSl.y }] },
        styles: { style: 'stroke_fill', color: hexToRgba(stopColor, stopOpacity), borderColor: hexToRgba(stopColor, 0.65), borderSize: lineSize > 1 ? 1 : lineSize },
      });

      const diff = currentPrice - entryPrice;
      const pct = entryPrice > 0 ? (diff / entryPrice) * 100 : 0;
      const pipSize = entryPrice > 500 ? (entryPrice > 5000 ? 1 : 0.1) : (entryPrice > 20 ? 0.01 : 0.0001);
      const pips = diff / pipSize;

      // 3. Zone où le prix a évolué (couleur plus soutenue) + ligne diagonale en pointillés façon TradingView
      if (pCurrentY != null && !isNaN(pCurrentY)) {
        const clampedY = currentPrice >= entryPrice
          ? Math.max(Math.min(pTp.y, pEntry.y), Math.min(pEntry.y, pCurrentY))
          : Math.min(Math.max(pSl.y, pEntry.y), Math.max(pEntry.y, pCurrentY));

        if (Math.abs(clampedY - pEntry.y) > 1) {
          figures.push({
            type: 'polygon',
            attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }, { x: right, y: clampedY }, { x: left, y: clampedY }] },
            styles: {
              style: 'fill',
              color: currentPrice >= entryPrice
                ? hexToRgba(profitColor, Math.min(0.85, profitOpacity + 0.26))
                : hexToRgba(stopColor, Math.min(0.85, stopOpacity + 0.26)),
            },
            ignoreEvent: true,
          });

          // Ligne diagonale en pointillés reliant le point d'entrée gauche à l'évolution du prix (exactement comme TradingView)
          figures.push({
            type: 'line',
            attrs: {
              coordinates: [
                { x: left, y: pEntry.y },
                { x: pCurrentX, y: clampedY },
              ],
            },
            styles: {
              size: lineSize,
              color: lineColor,
              style: 'dashed',
              dashedValue: [5, 5],
            },
            ignoreEvent: true,
          });
        }
      }

      // Ligne d'entrée solide
      figures.push({
        type: 'line',
        attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }] },
        styles: { size: lineSize, color: lineColor },
      });

      // Info R:R, pips et % affiché quand l'outil est sélectionné ou Always show stats activé
      if (showStats) {
        const badgeText = ext.compactStats
          ? `R:R ${rr} (${diff >= 0 ? '+' : ''}${pips.toFixed(1)}p)`
          : `TP | R:R ${rr} (${diff >= 0 ? '+' : ''}${pips.toFixed(1)} pips / ${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
        figures.push({
          type: 'text',
          attrs: { x: left + 6, y: pTp.y + 12, text: badgeText },
          styles: { color: customTextColor || '#22c55e', size: labelFontSize, weight: 'bold' },
          ignoreEvent: true,
        });
        figures.push({
          type: 'text',
          attrs: { x: left + 6, y: pSl.y - 6, text: `SL` },
          styles: { color: customTextColor || '#ef4444', size: labelFontSize, weight: 'bold' },
          ignoreEvent: true,
        });
      }

      if (isOverlayCurrentlySelected(overlay)) {

        // Poignées visuelles d'étirement (visibles uniquement quand l'outil est sélectionné)
        const handles = [
          { x: midX, y: pTp.y, border: '#22c55e' },
          { x: right, y: pTp.y, border: '#22c55e' },
          { x: midX, y: pSl.y, border: '#ef4444' },
          { x: right, y: pSl.y, border: '#ef4444' },
          { x: left, y: pEntry.y, border: '#2563eb' },
          { x: right, y: pEntry.y, border: '#2563eb' },
        ];
        handles.forEach((h) => {
          figures.push({
            type: 'circle',
            attrs: { x: h.x, y: h.y, r: 5 },
            styles: { style: 'stroke_fill', color: '#ffffff', borderColor: h.border, borderSize: 2 },
            ignoreEvent: true,
          });
        });
      }

      return figures;
    },
    createYAxisFigures: ({ coordinates, overlay, bounding, precision, yAxis }) => {
      if (overlay.extendData?.hidden || overlay.extendData?.showPriceLabels === false) return [];
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 2 || !Array.isArray(overlay.points) || overlay.points.length < 2 || !isOverlayCurrentlySelected(overlay)) return [];
      const entryPrice = overlay.points[0]?.value || 0;
      const tpPrice = overlay.points[1]?.value || 0;
      const slPrice = overlay.points[2]?.value ?? (entryPrice - Math.abs(tpPrice - entryPrice) * 0.5);
      const dec = precision?.price ?? 4;

      const pEntryY = coordinates[0]?.y ?? (yAxis?.convertToPixel ? yAxis.convertToPixel(entryPrice) : 0);
      const pTpY = coordinates[1]?.y ?? (yAxis?.convertToPixel ? yAxis.convertToPixel(tpPrice) : pEntryY - 50);
      const pSlY = coordinates[2]?.y ?? (yAxis?.convertToPixel ? yAxis.convertToPixel(slPrice) : (pEntryY + Math.abs(pEntryY - pTpY) * 0.5));

      const isFromZero = yAxis?.isFromZero ? yAxis.isFromZero() : false;
      const width = bounding?.width || 65;
      const textX = isFromZero ? 4 : width - 4;
      const align = isFromZero ? 'left' : 'right';

      const items = [
        { price: entryPrice, y: pEntryY, color: '#2563eb' },
        { price: tpPrice, y: pTpY, color: '#16a34a' },
        { price: slPrice, y: pSlY, color: '#dc2626' },
      ];

      const figures = [];
      items.forEach(item => {
        if (typeof item.y === 'number' && !isNaN(item.y) && item.price > 0) {
          figures.push({
            type: 'rect',
            attrs: { x: 0, y: item.y - 9, width, height: 18 },
            styles: { style: 'fill', color: item.color },
            ignoreEvent: true,
          });
          figures.push({
            type: 'text',
            attrs: {
              x: textX,
              y: item.y,
              text: Number(item.price).toFixed(dec),
              align,
              baseline: 'middle',
            },
            styles: { color: '#ffffff', size: 11, weight: 'bold' },
            ignoreEvent: true,
          });
        }
      });
      return figures;
    },
  });

  // 8. Position Short (Risk / Reward TradingView — évolution du prix avec diagonale pointillée et double teinte zone évoluée / non évoluée)
  registerOverlay({
    name: 'positionShort',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay, xAxis, yAxis }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const ext = overlay.extendData || {};
      if (ext.hidden) return [];
      const pEntry = coordinates[0];
      if (coordinates.length < 2 || !Array.isArray(overlay.points) || overlay.points.length < 2) {
        return makeAnchorDotFigure(pEntry, ext.stopColor || '#f23645');
      }
      const pTp = coordinates[1];
      const pSl = coordinates[2] || { x: pTp.x, y: pEntry.y - Math.max(20, Math.abs(pTp.y - pEntry.y) * 0.55) };
      const left = Math.min(pEntry.x, pTp.x, pSl.x);
      const right = Math.max(left + 32, pEntry.x, pTp.x, pSl.x);
      const midX = (left + right) / 2;
      const toolScale = Math.max(0.4, Math.min(2.5, Number(ext.toolScale) || 1));
      const labelFontSize = Math.max(7, Math.round(((Number(ext.fontSize) || 12) * toolScale)));
      const profitColor = ext.profitColor || '#089981';
      const profitOpacity = ext.profitOpacity !== undefined ? Number(ext.profitOpacity) : 0.16;
      const stopColor = ext.stopColor || '#f23645';
      const stopOpacity = ext.stopOpacity !== undefined ? Number(ext.stopOpacity) : 0.16;
      const lineColor = ext.lineColor || '#787b86';
      const lineSize = Number(ext.lineSize) || 1.5;
      const customTextColor = ext.textColor ? hexToRgba(ext.textColor, ext.textOpacity !== undefined ? Number(ext.textOpacity) : 1) : null;
      const showStats = isOverlayCurrentlySelected(overlay) || Boolean(ext.alwaysShowStats);

      const entryPrice = overlay.points[0]?.value || 0;
      const tpPrice = overlay.points[1]?.value || (entryPrice * 0.997);
      const slPrice = overlay.points[2]?.value || (entryPrice + Math.abs(entryPrice - tpPrice) * 0.5);
      const risk = Math.abs(slPrice - entryPrice);
      const reward = Math.abs(entryPrice - tpPrice);
      const rr = risk > 0 ? (reward / risk).toFixed(2) : '—';

      const progress = resolvePositionPriceProgress({
        overlay,
        isLong: false,
        entryPrice,
        tpPrice,
        slPrice,
        pEntry,
        pTp,
        pSl,
        left,
        right,
        xAxis,
        yAxis,
      });
      const currentPrice = progress.price;
      const pCurrentY = progress.y;
      const pCurrentX = progress.x ?? right;

      const figures = [];

      // 1. Zone TP globale (zone non évoluée = teinte claire)
      figures.push({
        type: 'polygon',
        attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }, { x: right, y: pTp.y }, { x: left, y: pTp.y }] },
        styles: { style: 'stroke_fill', color: hexToRgba(profitColor, profitOpacity), borderColor: hexToRgba(profitColor, 0.65), borderSize: lineSize > 1 ? 1 : lineSize },
      });

      // 2. Zone SL globale (zone non évoluée = teinte claire)
      figures.push({
        type: 'polygon',
        attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }, { x: right, y: pSl.y }, { x: left, y: pSl.y }] },
        styles: { style: 'stroke_fill', color: hexToRgba(stopColor, stopOpacity), borderColor: hexToRgba(stopColor, 0.65), borderSize: lineSize > 1 ? 1 : lineSize },
      });

      const diff = entryPrice - currentPrice;
      const pct = entryPrice > 0 ? (diff / entryPrice) * 100 : 0;
      const pipSize = entryPrice > 500 ? (entryPrice > 5000 ? 1 : 0.1) : (entryPrice > 20 ? 0.01 : 0.0001);
      const pips = diff / pipSize;

      // 3. Zone où le prix a évolué (couleur plus soutenue) + ligne diagonale en pointillés façon TradingView
      if (pCurrentY != null && !isNaN(pCurrentY)) {
        const clampedY = currentPrice <= entryPrice
          ? Math.min(Math.max(pTp.y, pEntry.y), Math.max(pEntry.y, pCurrentY))
          : Math.max(Math.min(pSl.y, pEntry.y), Math.min(pEntry.y, pCurrentY));

        if (Math.abs(clampedY - pEntry.y) > 1) {
          figures.push({
            type: 'polygon',
            attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }, { x: right, y: clampedY }, { x: left, y: clampedY }] },
            styles: {
              style: 'fill',
              color: currentPrice <= entryPrice
                ? hexToRgba(profitColor, Math.min(0.85, profitOpacity + 0.26))
                : hexToRgba(stopColor, Math.min(0.85, stopOpacity + 0.26)),
            },
            ignoreEvent: true,
          });

          // Ligne diagonale en pointillés reliant le point d'entrée gauche à l'évolution du prix (exactement comme TradingView)
          figures.push({
            type: 'line',
            attrs: {
              coordinates: [
                { x: left, y: pEntry.y },
                { x: pCurrentX, y: clampedY },
              ],
            },
            styles: {
              size: lineSize,
              color: lineColor,
              style: 'dashed',
              dashedValue: [5, 5],
            },
            ignoreEvent: true,
          });
        }
      }

      // Ligne d'entrée solide
      figures.push({
        type: 'line',
        attrs: { coordinates: [{ x: left, y: pEntry.y }, { x: right, y: pEntry.y }] },
        styles: { size: lineSize, color: lineColor },
      });

      // Info R:R, pips et % affiché quand l'outil est sélectionné ou Always show stats activé
      if (showStats) {
        const badgeText = ext.compactStats
          ? `R:R ${rr} (${diff >= 0 ? '+' : ''}${pips.toFixed(1)}p)`
          : `TP | R:R ${rr} (${diff >= 0 ? '+' : ''}${pips.toFixed(1)} pips / ${diff >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
        figures.push({
          type: 'text',
          attrs: { x: left + 6, y: pTp.y - 6, text: badgeText },
          styles: { color: customTextColor || '#22c55e', size: labelFontSize, weight: 'bold' },
          ignoreEvent: true,
        });
        figures.push({
          type: 'text',
          attrs: { x: left + 6, y: pSl.y + 14, text: `SL` },
          styles: { color: customTextColor || '#ef4444', size: labelFontSize, weight: 'bold' },
          ignoreEvent: true,
        });
      }

      if (isOverlayCurrentlySelected(overlay)) {

        // Poignées visuelles d'étirement (visibles uniquement quand l'outil est sélectionné)
        const handles = [
          { x: midX, y: pTp.y, border: '#22c55e' },
          { x: right, y: pTp.y, border: '#22c55e' },
          { x: midX, y: pSl.y, border: '#ef4444' },
          { x: right, y: pSl.y, border: '#ef4444' },
          { x: left, y: pEntry.y, border: '#2563eb' },
          { x: right, y: pEntry.y, border: '#2563eb' },
        ];
        handles.forEach((h) => {
          figures.push({
            type: 'circle',
            attrs: { x: h.x, y: h.y, r: 5 },
            styles: { style: 'stroke_fill', color: '#ffffff', borderColor: h.border, borderSize: 2 },
            ignoreEvent: true,
          });
        });
      }

      return figures;
    },
    createYAxisFigures: ({ coordinates, overlay, bounding, precision, yAxis }) => {
      if (overlay.extendData?.hidden || overlay.extendData?.showPriceLabels === false) return [];
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 2 || !Array.isArray(overlay.points) || overlay.points.length < 2 || !isOverlayCurrentlySelected(overlay)) return [];
      const entryPrice = overlay.points[0]?.value || 0;
      const tpPrice = overlay.points[1]?.value || 0;
      const slPrice = overlay.points[2]?.value ?? (entryPrice + Math.abs(entryPrice - tpPrice) * 0.5);
      const dec = precision?.price ?? 4;

      const pEntryY = coordinates[0]?.y ?? (yAxis?.convertToPixel ? yAxis.convertToPixel(entryPrice) : 0);
      const pTpY = coordinates[1]?.y ?? (yAxis?.convertToPixel ? yAxis.convertToPixel(tpPrice) : pEntryY + 50);
      const pSlY = coordinates[2]?.y ?? (yAxis?.convertToPixel ? yAxis.convertToPixel(slPrice) : (pEntryY - Math.abs(pTpY - pEntryY) * 0.5));

      const isFromZero = yAxis?.isFromZero ? yAxis.isFromZero() : false;
      const width = bounding?.width || 65;
      const textX = isFromZero ? 4 : width - 4;
      const align = isFromZero ? 'left' : 'right';

      const items = [
        { price: entryPrice, y: pEntryY, color: '#2563eb' },
        { price: tpPrice, y: pTpY, color: '#16a34a' },
        { price: slPrice, y: pSlY, color: '#dc2626' },
      ];

      const figures = [];
      items.forEach(item => {
        if (typeof item.y === 'number' && !isNaN(item.y) && item.price > 0) {
          figures.push({
            type: 'rect',
            attrs: { x: 0, y: item.y - 9, width, height: 18 },
            styles: { style: 'fill', color: item.color },
            ignoreEvent: true,
          });
          figures.push({
            type: 'text',
            attrs: {
              x: textX,
              y: item.y,
              text: Number(item.price).toFixed(dec),
              align,
              baseline: 'middle',
            },
            styles: { color: '#ffffff', size: 11, weight: 'bold' },
            ignoreEvent: true,
          });
        }
      });
      return figures;
    },
  });

  // Price Alert Line (Alerte de Prix TradingView / MT5)
  // Ligne ultra-fine et discrète (1px) sans texte sur le graphique pour ne pas gêner l'analyse des élèves.
  // Dès qu'une alerte est déclenchée, elle disparaît immédiatement du graphique.
  registerOverlay({
    name: 'priceAlertLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!coordinates || coordinates.length < 1) return [];
      if (overlay.extendData?.triggered) return [];
      const y = coordinates[0].y;
      const levelType = overlay.extendData?.levelType || 'price';
      const lineColor = levelType === 'sl'
        ? 'rgba(239, 68, 68, 0.8)'
        : levelType === 'tp'
        ? 'rgba(34, 197, 94, 0.8)'
        : 'rgba(245, 158, 11, 0.65)';

      return [
        {
          type: 'line',
          attrs: {
            coordinates: [
              { x: 0, y },
              { x: bounding.width, y },
            ],
          },
          styles: {
            color: lineColor,
            size: 1,
            style: 'dashed',
            dashedValue: [5, 4],
          },
        },
        // Zone invisible élargie pour permettre la sélection/suppression aisée sans texte gênant
        {
          type: 'line',
          attrs: { coordinates: [{ x: 0, y }, { x: bounding.width, y }] },
          styles: { size: 16, color: 'rgba(0,0,0,0)' },
        },
      ];
    },
    createYAxisFigures: ({ coordinates, overlay, bounding, precision, yAxis }) => {
      if (!coordinates || coordinates.length < 1) return [];
      if (overlay.extendData?.triggered) return [];
      const y = coordinates[0].y;
      const price = overlay.points[0]?.value || 0;
      const dec = precision?.price ?? 4;
      const levelType = overlay.extendData?.levelType || 'price';
      const bgColor = levelType === 'sl'
        ? 'rgba(220, 38, 38, 0.9)'
        : levelType === 'tp'
        ? 'rgba(22, 163, 74, 0.9)'
        : 'rgba(217, 119, 6, 0.82)';
      const prefix = levelType === 'sl' ? '🛑 SL 🔔 ' : levelType === 'tp' ? '🎯 TP 🔔 ' : '🔔 ';
      const isFromZero = yAxis?.isFromZero ? yAxis.isFromZero() : false;
      const width = bounding?.width || 65;
      const textX = isFromZero ? 4 : width - 4;
      const align = isFromZero ? 'left' : 'right';

      return [
        {
          type: 'rect',
          attrs: { x: 0, y: y - 8, width, height: 16 },
          styles: { style: 'fill', color: bgColor, borderRadius: 2 },
          ignoreEvent: true,
        },
        {
          type: 'text',
          attrs: {
            x: textX,
            y,
            text: `${prefix}${Number(price).toFixed(dec)}`,
            align,
            baseline: 'middle',
          },
          styles: { color: '#ffffff', size: 9, weight: 'bold' },
          ignoreEvent: true,
        },
      ];
    },
  });

  // 9. Brush (Pinceau tracé libre — suit uniquement le clic maintenu, façon TradingView)
  registerOverlay({
    name: 'brush',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#f59e0b';
      const size = overlay?.styles?.line?.size || 2.5;
      if (coordinates.length === 1) {
        return [{
          type: 'circle',
          attrs: { x: coordinates[0].x, y: coordinates[0].y, r: Math.max(1.5, size / 2) },
          styles: { style: 'fill', color },
        }];
      }
      return [{
        type: 'line',
        attrs: { coordinates },
        styles: { size, color },
      }];
    },
  });

  // 10. Elliott Impulse Wave (1-2-3-4-5)
  registerOverlay({
    name: 'elliottImpulse',
    totalStep: 7,
    needDefaultPointFigure: true,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const labels = ['(0)', '(1)', '(2)', '(3)', '(4)', '(5)'];
      const scale = Math.max(0.4, Math.min(2.5, Number(overlay?.extendData?.toolScale) || 1));
      const fontSize = Math.max(7, Math.round(((Number(overlay?.extendData?.fontSize) || 11) * scale)));
      const lineColor = overlay?.styles?.line?.color || '#eab308';
      const figures = [
        { type: 'line', attrs: { coordinates }, styles: { size: 2 * scale, color: lineColor } },
      ];
      coordinates.forEach((pt, idx) => {
        figures.push({
          type: 'text',
          attrs: { x: pt.x, y: pt.y - 12 * scale, text: labels[idx] || `(${idx})`, align: 'center', baseline: 'middle' },
          styles: { color: '#000000', size: fontSize, weight: 'bold', backgroundColor: lineColor, borderRadius: 8, paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2 },
          ignoreEvent: true,
        });
      });
      return figures;
    },
  });

  // 11. Elliott Correction Wave (A-B-C)
  registerOverlay({
    name: 'elliottCorrection',
    totalStep: 5,
    needDefaultPointFigure: true,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const labels = ['(0)', '(A)', '(B)', '(C)'];
      const scale = Math.max(0.4, Math.min(2.5, Number(overlay?.extendData?.toolScale) || 1));
      const fontSize = Math.max(7, Math.round(((Number(overlay?.extendData?.fontSize) || 11) * scale)));
      const lineColor = overlay?.styles?.line?.color || '#ec4899';
      const figures = [
        { type: 'line', attrs: { coordinates }, styles: { size: 2 * scale, color: lineColor } },
      ];
      coordinates.forEach((pt, idx) => {
        figures.push({
          type: 'text',
          attrs: { x: pt.x, y: pt.y - 12 * scale, text: labels[idx] || `(${idx})`, align: 'center', baseline: 'middle' },
          styles: { color: '#ffffff', size: fontSize, weight: 'bold', backgroundColor: lineColor, borderRadius: 8, paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2 },
          ignoreEvent: true,
        });
      });
      return figures;
    },
  });

  // 12. Boîte de Gann
  registerOverlay({
    name: 'gannBox',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], overlay?.styles?.polygon?.borderColor || overlay?.styles?.line?.color || '#10b981');
      }
      const a = coordinates[0];
      const b = coordinates[1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const dx = maxX - minX;
      const dy = maxY - minY;

      const scale = Math.max(0.4, Math.min(2.5, Number(overlay?.extendData?.toolScale) || 1));
      const strokeColor = overlay?.styles?.polygon?.borderColor || overlay?.styles?.rect?.borderColor || overlay?.styles?.line?.color || '#10b981';
      const strokeSize = (overlay?.styles?.polygon?.borderSize || overlay?.styles?.rect?.borderSize || overlay?.styles?.line?.size || 1.5) * scale;
      const strokeStyle = overlay?.styles?.polygon?.borderStyle || overlay?.styles?.rect?.borderStyle || overlay?.styles?.line?.style || 'solid';
      const dashedValue = overlay?.styles?.polygon?.borderDashedValue || overlay?.styles?.rect?.borderDashedValue || (strokeStyle === 'dashed' ? [6, 4] : undefined);
      const fillColor = overlay?.styles?.polygon?.color || overlay?.styles?.rect?.color || hexToRgba(strokeColor, 0.08);

      const ratios = [0.25, 0.382, 0.5, 0.618, 0.75];
      const figures = [
        {
          type: 'polygon',
          attrs: { coordinates: [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }] },
          styles: { style: 'stroke_fill', color: fillColor, borderColor: strokeColor, borderSize: strokeSize, borderStyle: strokeStyle, borderDashedValue: dashedValue },
        },
        { type: 'line', attrs: { coordinates: [{ x: minX, y: minY }, { x: maxX, y: maxY }] }, styles: { size: strokeSize, color: strokeColor } },
        { type: 'line', attrs: { coordinates: [{ x: minX, y: maxY }, { x: maxX, y: minY }] }, styles: { size: strokeSize, color: strokeColor } },
      ];

      ratios.forEach((r) => {
        const y = minY + dy * r;
        figures.push({
          type: 'line',
          attrs: { coordinates: [{ x: minX, y }, { x: maxX, y }] },
          styles: { size: 1, color: strokeColor, style: 'dashed', dashedValue: [4, 4] },
        });
        figures.push({
          type: 'text',
          attrs: { x: minX + 4, y: y - 2, text: r.toString() },
          styles: { color: strokeColor, size: Math.max(7, Math.round(10 * scale)) },
          ignoreEvent: true,
        });
      });

      ratios.forEach((r) => {
        const x = minX + dx * r;
        figures.push({
          type: 'line',
          attrs: { coordinates: [{ x, y: minY }, { x, y: maxY }] },
          styles: { size: 1, color: strokeColor, style: 'dashed', dashedValue: [4, 4] },
        });
      });

      if (isOverlayCurrentlySelected(overlay)) {
        const handlePts = [
          { x: minX, y: minY },
          { x: midX, y: minY },
          { x: maxX, y: minY },
          { x: maxX, y: midY },
          { x: maxX, y: maxY },
          { x: midX, y: maxY },
          { x: minX, y: maxY },
          { x: minX, y: midY },
        ];
        handlePts.forEach((pt) => {
          figures.push({
            type: 'circle',
            attrs: { x: pt.x, y: pt.y, r: 5 },
            styles: { style: 'stroke_fill', color: '#ffffff', borderColor: strokeColor, borderSize: 2 },
            ignoreEvent: true,
          });
        });
      }

      return figures;
    },
  });

  // 12b. Outils TradingView supplémentaires (Extended Line, Info Line, Trend Angle, Crossline, Measure/Range, Circle, Triangle, XABCD, Pitchfork, Sticker/Emoji/Icon, Highlighter, Callout)
  registerOverlay({
    name: 'extendedLine',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#3b82f6';
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], color);
      }
      const p1 = coordinates[0];
      const p2 = coordinates[1];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const w = bounding?.width || 1400;
      const h = bounding?.height || 900;
      const len = Math.hypot(dx, dy) || 1;
      const scale = Math.max(w, h) * 2.5 / len;
      const pA = { x: p1.x - dx * scale, y: p1.y - dy * scale };
      const pB = { x: p1.x + dx * scale, y: p1.y + dy * scale };
      const size = overlay?.styles?.line?.size || 2;
      const style = overlay?.styles?.line?.style || 'solid';
      const figs = [{ type: 'line', attrs: { coordinates: [pA, pB] }, styles: { color, size, style } }];
      if (isOverlayCurrentlySelected(overlay)) {
        [p1, p2].forEach((pt) => figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true }));
      }
      return figs;
    },
  });

  registerOverlay({
    name: 'infoLine',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#3b82f6';
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], color);
      }
      const p1 = coordinates[0];
      const p2 = coordinates[1];
      const size = overlay?.styles?.line?.size || 2;
      const v1 = overlay.points?.[0]?.value || 0;
      const v2 = overlay.points?.[1]?.value || v1;
      const diff = v2 - v1;
      const pct = v1 > 0 ? (diff / v1) * 100 : 0;
      const angle = (Math.atan2(p1.y - p2.y, p2.x - p1.x) * 180 / Math.PI).toFixed(1);
      const label = `${diff >= 0 ? '+' : ''}${diff.toFixed(4)} (${pct.toFixed(2)}%) · ${angle}°`;
      const figs = [
        { type: 'line', attrs: { coordinates: [p1, p2] }, styles: { color, size } },
        { type: 'text', attrs: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 - 12, text: label, align: 'center', baseline: 'bottom' }, styles: { color: '#ffffff', size: 10, weight: 'bold', backgroundColor: 'rgba(15,23,42,0.85)', borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2 }, ignoreEvent: true },
      ];
      if (isOverlayCurrentlySelected(overlay)) {
        [p1, p2].forEach((pt) => figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true }));
      }
      return figs;
    },
  });

  registerOverlay({
    name: 'crossLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const p = coordinates[0];
      const w = bounding?.width || 1400;
      const h = bounding?.height || 900;
      const color = overlay?.styles?.line?.color || '#3b82f6';
      const size = overlay?.styles?.line?.size || 1.5;
      return [
        { type: 'line', attrs: { coordinates: [{ x: 0, y: p.y }, { x: w, y: p.y }] }, styles: { color, size } },
        { type: 'line', attrs: { coordinates: [{ x: p.x, y: 0 }, { x: p.x, y: h }] }, styles: { color, size } },
      ];
    },
  });

  registerOverlay({
    name: 'measureRange',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], '#2962ff');
      }
      const p1 = coordinates[0];
      const p2 = coordinates[1];
      const minX = Math.min(p1.x, p2.x);
      const maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y);
      const maxY = Math.max(p1.y, p2.y);
      const v1 = overlay.points?.[0]?.value || 0;
      const v2 = overlay.points?.[1]?.value || v1;
      const diff = v2 - v1;
      const isUp = diff >= 0;
      const color = isUp ? '#2962ff' : '#f23645';
      const fill = isUp ? 'rgba(41, 98, 255, 0.16)' : 'rgba(242, 54, 69, 0.16)';
      const pct = v1 > 0 ? (diff / v1) * 100 : 0;
      const pipSize = v1 > 500 ? (v1 > 5000 ? 1 : 0.1) : (v1 > 20 ? 0.01 : 0.0001);
      const pips = diff / pipSize;
      const idx1 = overlay.points?.[0]?.dataIndex;
      const idx2 = overlay.points?.[1]?.dataIndex;
      const bars = (idx1 != null && idx2 != null) ? Math.abs(idx2 - idx1) : null;
      const text = `${isUp ? '+' : ''}${pips.toFixed(1)} pips (${isUp ? '+' : ''}${pct.toFixed(2)}%)${bars != null ? ` · ${bars} bars` : ''}`;
      const figs = [
        { type: 'polygon', attrs: { coordinates: [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }] }, styles: { style: 'stroke_fill', color: fill, borderColor: color, borderSize: 1 } },
        { type: 'line', attrs: { coordinates: [{ x: (minX + maxX) / 2, y: p1.y }, { x: (minX + maxX) / 2, y: p2.y }] }, styles: { color, size: 1.5 } },
        { type: 'line', attrs: { coordinates: [{ x: p1.x, y: (minY + maxY) / 2 }, { x: p2.x, y: (minY + maxY) / 2 }] }, styles: { color, size: 1.5 } },
        { type: 'text', attrs: { x: (minX + maxX) / 2, y: isUp ? minY - 8 : maxY + 14, text, align: 'center', baseline: 'middle' }, styles: { color: '#ffffff', size: 11, weight: 'bold', backgroundColor: color, borderRadius: 4, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3 }, ignoreEvent: true },
      ];
      if (isOverlayCurrentlySelected(overlay)) {
        [p1, p2].forEach((pt) => figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true }));
      }
      return figs;
    },
  });

  registerOverlay({
    name: 'circleOverlay',
    totalStep: 3,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#3b82f6';
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], color);
      }
      const p1 = coordinates[0];
      const p2 = coordinates[1];
      const r = Math.max(8, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const figs = [
        { type: 'circle', attrs: { x: p1.x, y: p1.y, r }, styles: { style: 'stroke_fill', color: hexToRgba(color, 0.14), borderColor: color, borderSize: overlay?.styles?.line?.size || 2 } },
      ];
      if (isOverlayCurrentlySelected(overlay)) {
        [p1, p2].forEach((pt) => figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true }));
      }
      return figs;
    },
  });

  registerOverlay({
    name: 'triangleShape',
    totalStep: 4,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#3b82f6';
      if (coordinates.length < 2 || overlay.points.length < 2) {
        return makeAnchorDotFigure(coordinates[0], color);
      }
      const p1 = coordinates[0];
      const p2 = coordinates[1];
      const p3 = coordinates[2] || { x: (p1.x + p2.x) / 2, y: p1.y - 55 };
      const figs = [
        { type: 'polygon', attrs: { coordinates: [p1, p2, p3] }, styles: { style: 'stroke_fill', color: hexToRgba(color, 0.16), borderColor: color, borderSize: overlay?.styles?.line?.size || 2 } },
      ];
      if (isOverlayCurrentlySelected(overlay)) {
        coordinates.forEach((pt) => figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true }));
      }
      return figs;
    },
  });

  registerOverlay({
    name: 'xabcdPattern',
    totalStep: 6,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const labels = overlay?.extendData?.labels || ['X', 'A', 'B', 'C', 'D'];
      const color = overlay?.styles?.line?.color || '#3b82f6';
      const figs = [{ type: 'line', attrs: { coordinates }, styles: { color, size: overlay?.styles?.line?.size || 2 } }];
      if (coordinates.length >= 3) {
        figs.push({ type: 'polygon', attrs: { coordinates: [coordinates[0], coordinates[1], coordinates[2]] }, styles: { style: 'fill', color: hexToRgba(color, 0.12) }, ignoreEvent: true });
      }
      if (coordinates.length >= 5) {
        figs.push({ type: 'polygon', attrs: { coordinates: [coordinates[2], coordinates[3], coordinates[4]] }, styles: { style: 'fill', color: hexToRgba(color, 0.12) }, ignoreEvent: true });
      }
      coordinates.forEach((pt, idx) => {
        figs.push({ type: 'text', attrs: { x: pt.x, y: pt.y - 12, text: labels[idx] || String(idx), align: 'center', baseline: 'middle' }, styles: { color: '#ffffff', size: 10, weight: 'bold', backgroundColor: color, borderRadius: 6, paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2 }, ignoreEvent: true });
        if (isOverlayCurrentlySelected(overlay)) {
          figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true });
        }
      });
      return figs;
    },
  });

  registerOverlay({
    name: 'pitchfork',
    totalStep: 4,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 2 || overlay.points.length < 2) return [];
      const p0 = coordinates[0];
      const p1 = coordinates[1];
      const p2 = coordinates[2] || { x: p1.x + 20, y: p0.y + 40 };
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const dx = mid.x - p0.x;
      const dy = mid.y - p0.y;
      const scale = (bounding?.width || 1200) / Math.max(Math.hypot(dx, dy), 1);
      const color = overlay?.styles?.line?.color || '#3b82f6';
      const figs = [
        { type: 'line', attrs: { coordinates: [p1, p2] }, styles: { color, size: 1.5 } },
        { type: 'line', attrs: { coordinates: [p0, { x: p0.x + dx * scale, y: p0.y + dy * scale }] }, styles: { color, size: 2 } },
        { type: 'line', attrs: { coordinates: [p1, { x: p1.x + dx * scale, y: p1.y + dy * scale }] }, styles: { color, size: 1.5 } },
        { type: 'line', attrs: { coordinates: [p2, { x: p2.x + dx * scale, y: p2.y + dy * scale }] }, styles: { color, size: 1.5 } },
      ];
      if (isOverlayCurrentlySelected(overlay)) {
        [p0, p1, p2].forEach((pt) => figs.push({ type: 'circle', attrs: { x: pt.x, y: pt.y, r: 5 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: color, borderSize: 2 }, ignoreEvent: true }));
      }
      return figs;
    },
  });

  registerOverlay({
    name: 'highlighter',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const color = overlay?.styles?.line?.color || '#facc15';
      const rgba = hexToRgba(color, 0.35);
      if (coordinates.length === 1) {
        return [{ type: 'circle', attrs: { x: coordinates[0].x, y: coordinates[0].y, r: 7 }, styles: { style: 'fill', color: rgba } }];
      }
      return [{ type: 'line', attrs: { coordinates }, styles: { size: 14, color: rgba } }];
    },
  });

  registerOverlay({
    name: 'stickerIcon',
    totalStep: 2,
    needDefaultPointFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!hasOverlayStarted(overlay) || !coordinates || coordinates.length < 1) return [];
      const p = coordinates[0];
      const ext = typeof overlay.extendData === 'object' ? overlay.extendData : {};
      const iconText = ext.icon || ext.text || '🚀';
      const scale = Math.max(0.5, Math.min(2.5, Number(ext.toolScale) || 1));
      const fontSize = Math.round((Number(ext.fontSize) || 26) * scale);
      const isSticker = Boolean(ext.isSticker);
      const bgColor = ext.bgColor || 'rgba(37, 99, 235, 0.9)';
      const figs = [
        {
          type: 'text',
          attrs: { x: p.x, y: p.y, text: iconText, align: 'center', baseline: 'middle' },
          styles: isSticker
            ? { color: '#ffffff', size: Math.round(fontSize * 0.6), weight: 'bold', backgroundColor: bgColor, borderRadius: 10, paddingLeft: 8, paddingRight: 8, paddingTop: 5, paddingBottom: 5, borderColor: '#ffffff', borderSize: 1.5 }
            : { color: ext.textColor || '#ffffff', size: fontSize, backgroundColor: 'transparent', borderColor: 'transparent', borderSize: 0 },
        },
      ];
      if (isOverlayCurrentlySelected(overlay)) {
        figs.push({ type: 'circle', attrs: { x: p.x, y: p.y + 18, r: 4 }, styles: { style: 'stroke_fill', color: '#ffffff', borderColor: '#2563eb', borderSize: 1.5 }, ignoreEvent: true });
      }
      return figs;
    },
  });

  // 13. Indicateur ICT Kill Zones (Asie, Londres Open, New York Open, Londres Close)
  registerIndicator({
    name: 'ICT_KZ',
    shortName: 'ICT KZ',
    series: IndicatorSeries.Price,
    calc: () => [],
    draw: ({ ctx, kLineDataList, visibleRange, xAxis, yAxis }) => {
      if (!ctx || !kLineDataList || kLineDataList.length === 0) return false;
      const { from, to } = visibleRange;
      const start = Math.max(0, from - 20);
      const end = Math.min(kLineDataList.length - 1, to + 20);

      const SESSIONS = [
        { name: 'Asia KZ', startH: 0, endH: 6, color: 'rgba(147, 51, 234, 0.12)', border: '#9333ea' },
        { name: 'London Open KZ', startH: 7, endH: 10, color: 'rgba(16, 185, 129, 0.14)', border: '#10b981' },
        { name: 'NY Open KZ', startH: 12, endH: 15, color: 'rgba(239, 68, 68, 0.14)', border: '#ef4444' },
        { name: 'London Close KZ', startH: 15, endH: 17, color: 'rgba(245, 158, 11, 0.14)', border: '#f59e0b' },
      ];

      function getSession(timestamp) {
        const d = new Date(timestamp);
        const h = d.getUTCHours() + d.getUTCMinutes() / 60;
        return SESSIONS.find((s) => h >= s.startH && h < s.endH) || null;
      }

      ctx.save();
      let currentSession = null;
      let sessionStartIdx = -1;
      let sessionHigh = -Infinity;
      let sessionLow = Infinity;

      for (let i = start; i <= end + 1; i++) {
        const bar = kLineDataList[i];
        const t = bar ? (bar.timestamp || bar.time * 1000) : 0;
        const sess = bar ? getSession(t) : null;

        if (currentSession && (!sess || sess.name !== currentSession.name)) {
          const x1 = xAxis.convertToPixel(sessionStartIdx);
          const x2 = xAxis.convertToPixel(i - 1);
          const yTop = yAxis.convertToPixel(sessionHigh);
          const yBot = yAxis.convertToPixel(sessionLow);

          const left = Math.min(x1, x2) - 4;
          const width = Math.max(8, Math.abs(x2 - x1) + 8);
          const top = Math.min(yTop, yBot);
          const height = Math.max(6, Math.abs(yBot - yTop));

          ctx.fillStyle = currentSession.color;
          ctx.fillRect(left, top, width, height);

          ctx.strokeStyle = currentSession.border;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(left, top, width, height);
          ctx.setLineDash([]);

          ctx.fillStyle = currentSession.border;
          ctx.font = '10px sans-serif';
          ctx.fillText(currentSession.name, left + 4, top - 3);

          currentSession = null;
        }

        if (sess) {
          if (!currentSession) {
            currentSession = sess;
            sessionStartIdx = i;
            sessionHigh = bar.high;
            sessionLow = bar.low;
          } else {
            sessionHigh = Math.max(sessionHigh, bar.high);
            sessionLow = Math.min(sessionLow, bar.low);
          }
        }
      }

      ctx.restore();
      return false;
    },
  });

  // 14. Ligne d'Entrée Backtest (Bleu sur le graphique & Badge bleu sans texte sur l'axe Y)
  registerOverlay({
    name: 'backtestEntryLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding }) => {
      if (!coordinates.length) return [];
      const y = coordinates[0].y;
      return [
        {
          type: 'line',
          attrs: {
            coordinates: [
              { x: 0, y },
              { x: bounding.width, y }
            ]
          },
          styles: {
            style: 'dashed',
            color: '#2563eb',
            size: 1.5,
            dashedValue: [6, 4]
          },
          ignoreEvent: true
        }
      ];
    },
    createYAxisFigures: ({ overlay, coordinates, bounding, precision }) => {
      if (!coordinates.length || !overlay.points?.length) return [];
      const priceVal = overlay.points[0]?.value;
      if (priceVal == null || isNaN(priceVal)) return [];
      const digits = overlay.extendData?.digits ?? precision?.price ?? 4;
      const text = Number(priceVal).toFixed(digits);
      const y = coordinates[0].y;
      const w = bounding.width || 72;
      const h = 18;
      return [
        {
          type: 'polygon',
          attrs: {
            coordinates: [
              { x: 0, y: y - h / 2 },
              { x: w, y: y - h / 2 },
              { x: w, y: y + h / 2 },
              { x: 0, y: y + h / 2 }
            ]
          },
          styles: {
            style: 'fill',
            color: '#2563eb'
          },
          ignoreEvent: true
        },
        {
          type: 'text',
          attrs: {
            x: w / 2,
            y,
            text,
            align: 'center',
            baseline: 'middle'
          },
          styles: {
            color: '#ffffff',
            size: 11,
            weight: 'bold',
            family: 'sans-serif'
          },
          ignoreEvent: true
        }
      ];
    }
  });

  // 15. Ligne de Stop Loss Backtest (Rouge sur le graphique & Badge rouge sans texte sur l'axe Y)
  registerOverlay({
    name: 'backtestSlLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding }) => {
      if (!coordinates.length) return [];
      const y = coordinates[0].y;
      return [
        {
          type: 'line',
          attrs: {
            coordinates: [
              { x: 0, y },
              { x: bounding.width, y }
            ]
          },
          styles: {
            style: 'dashed',
            color: '#ef4444',
            size: 1.5,
            dashedValue: [6, 4]
          },
          ignoreEvent: true
        }
      ];
    },
    createYAxisFigures: ({ overlay, coordinates, bounding, precision }) => {
      if (!coordinates.length || !overlay.points?.length) return [];
      const priceVal = overlay.points[0]?.value;
      if (priceVal == null || isNaN(priceVal)) return [];
      const digits = overlay.extendData?.digits ?? precision?.price ?? 4;
      const text = Number(priceVal).toFixed(digits);
      const y = coordinates[0].y;
      const w = bounding.width || 72;
      const h = 18;
      return [
        {
          type: 'polygon',
          attrs: {
            coordinates: [
              { x: 0, y: y - h / 2 },
              { x: w, y: y - h / 2 },
              { x: w, y: y + h / 2 },
              { x: 0, y: y + h / 2 }
            ]
          },
          styles: {
            style: 'fill',
            color: '#ef4444'
          },
          ignoreEvent: true
        },
        {
          type: 'text',
          attrs: {
            x: w / 2,
            y,
            text,
            align: 'center',
            baseline: 'middle'
          },
          styles: {
            color: '#ffffff',
            size: 11,
            weight: 'bold',
            family: 'sans-serif'
          },
          ignoreEvent: true
        }
      ];
    }
  });

  // 16. Ligne de Take Profit Backtest (Vert sur le graphique & Badge vert sans texte sur l'axe Y)
  registerOverlay({
    name: 'backtestTpLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding }) => {
      if (!coordinates.length) return [];
      const y = coordinates[0].y;
      return [
        {
          type: 'line',
          attrs: {
            coordinates: [
              { x: 0, y },
              { x: bounding.width, y }
            ]
          },
          styles: {
            style: 'dashed',
            color: '#16a34a',
            size: 1.5,
            dashedValue: [6, 4]
          },
          ignoreEvent: true
        }
      ];
    },
    createYAxisFigures: ({ overlay, coordinates, bounding, precision }) => {
      if (!coordinates.length || !overlay.points?.length) return [];
      const priceVal = overlay.points[0]?.value;
      if (priceVal == null || isNaN(priceVal)) return [];
      const digits = overlay.extendData?.digits ?? precision?.price ?? 4;
      const text = Number(priceVal).toFixed(digits);
      const y = coordinates[0].y;
      const w = bounding.width || 72;
      const h = 18;
      return [
        {
          type: 'polygon',
          attrs: {
            coordinates: [
              { x: 0, y: y - h / 2 },
              { x: w, y: y - h / 2 },
              { x: w, y: y + h / 2 },
              { x: 0, y: y + h / 2 }
            ]
          },
          styles: {
            style: 'fill',
            color: '#16a34a'
          },
          ignoreEvent: true
        },
        {
          type: 'text',
          attrs: {
            x: w / 2,
            y,
            text,
            align: 'center',
            baseline: 'middle'
          },
          styles: {
            color: '#ffffff',
            size: 11,
            weight: 'bold',
            family: 'sans-serif'
          },
          ignoreEvent: true
        }
      ];
    }
  });

  // 17. Ligne de Coupure Backtest (Orange/Ambre verticale avec tag ciseaux)
  registerOverlay({
    name: 'backtestCutLine',
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    createPointFigures: ({ coordinates, bounding }) => {
      if (!coordinates.length) return [];
      const x = coordinates[0].x;
      return [
        {
          type: 'line',
          attrs: {
            coordinates: [
              { x, y: 0 },
              { x, y: bounding.height }
            ]
          },
          styles: {
            style: 'dashed',
            color: '#f59e0b',
            size: 2,
            dashedValue: [6, 4]
          },
          ignoreEvent: true
        },
        {
          type: 'text',
          attrs: {
            x: x + 6,
            y: 24,
            text: '✂️ Coupure',
            align: 'left',
            baseline: 'top'
          },
          styles: {
            color: '#ffffff',
            backgroundColor: 'rgba(217, 119, 6, 0.95)',
            size: 11,
            weight: 'bold',
            paddingLeft: 6,
            paddingRight: 6,
            paddingTop: 3,
            paddingBottom: 3,
            borderRadius: 4
          },
          ignoreEvent: true
        }
      ];
    },
    createXAxisFigures: ({ coordinates, bounding }) => {
      if (!coordinates.length) return [];
      const x = coordinates[0].x;
      const w = 32;
      return [
        {
          type: 'polygon',
          attrs: {
            coordinates: [
              { x: x - w / 2, y: 0 },
              { x: x + w / 2, y: 0 },
              { x: x + w / 2, y: bounding.height },
              { x: x - w / 2, y: bounding.height }
            ]
          },
          styles: {
            style: 'fill',
            color: '#d97706'
          },
          ignoreEvent: true
        },
        {
          type: 'text',
          attrs: {
            x,
            y: bounding.height / 2,
            text: '✂️ CUT',
            align: 'center',
            baseline: 'middle'
          },
          styles: {
            color: '#ffffff',
            size: 10,
            weight: 'bold'
          },
          ignoreEvent: true
        }
      ];
    }
  });

    customOverlaysRegistered = true;
  } catch (err) {
    console.warn('Erreur lors de l\'enregistrement des indicateurs/overlays personnalisés:', err);
  }
}

// Rétrocompatibilité
export const ensureRectOverlay = ensureCustomOverlaysAndIndicators;

// Précision des prix déduite des données (5 décimales EUR/USD, 3 pour JPY…) avec protection null-safe.
export function detectPriceDigits(candles) {
  let d = 2;
  for (const c of (candles || []).slice(0, 50)) {
    if (!c || c.close == null) continue;
    const s = String(c.close);
    const i = s.indexOf('.');
    if (i >= 0) d = Math.max(d, s.length - i - 1);
  }
  return Math.min(Math.max(d, 0), 8);
}

// Plein écran : Échap pour sortir, scroll du body bloqué pendant l'affichage.
export function useFullscreen() {
  const [fullscreen, setFullscreen] = React.useState(false);
  React.useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e) => { if (e.key === 'Escape') setFullscreen(false); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [fullscreen]);
  return [fullscreen, setFullscreen];
}

// Hook de gestion des couleurs du graphique persistant
export function useChartStyles(chartRef) {
  const [styles, setStyles] = useState(() => getStoredChartStyles());
  const [open, setOpen] = useState(false);

  const applyStyles = (newStyles) => {
    setStyles(newStyles);
    saveStoredChartStyles(newStyles);
    try {
      window.dispatchEvent(new CustomEvent('lfx-chart-styles-updated', { detail: newStyles }));
    } catch (_) {}
    if (chartRef.current) {
      try {
        chartRef.current.setStyles(buildKLineStyles(newStyles));
      } catch (e) {
        console.warn('Erreur setStyles:', e);
      }
    }
  };

  const applyPreset = (presetKey) => {
    const preset = DEFAULT_CHART_PRESETS[presetKey];
    if (preset) {
      applyStyles({ ...preset });
    }
  };

  const resetDefault = () => {
    applyStyles({ ...DEFAULT_CHART_PRESETS.tradingview_light });
  };

  return {
    styles,
    setStyles,
    applyStyles,
    applyPreset,
    resetDefault,
    open,
    setOpen,
  };
}

// Modal de personnalisation graphique façon MT5 / TradingView
export function ChartStyleSettingsModal({ open, onClose, styles, onApplyStyles, onApplyPreset, onReset }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3">
      <div className="relative w-full max-w-lg rounded-xl border bg-card p-5 text-card-foreground shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3 mb-4">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" />
            <div>
              <h3 className="font-semibold text-base">{isEn ? 'Customize Chart' : 'Personnaliser le Graphique'}</h3>
              <p className="text-xs text-muted-foreground">{isEn ? 'MT4 / MT5 / TradingView styles' : 'Styles MT4 / MT5 / TradingView'}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Présets rapides */}
        <div className="space-y-2 mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{isEn ? 'Preconfigured Themes' : 'Thèmes pré-configurés'}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Object.entries(DEFAULT_CHART_PRESETS).map(([key, p]) => (
              <button
                key={key}
                onClick={() => onApplyPreset(key)}
                className="flex flex-col items-start gap-1 p-2 rounded-lg border text-left hover:border-primary/50 transition-colors bg-muted/40"
              >
                <div className="flex items-center gap-1.5 w-full">
                  <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: p.upColor }} />
                  <span className="h-3 w-3 rounded-full border" style={{ backgroundColor: p.downColor }} />
                  <span className="h-3 w-3 rounded-sm border ml-auto" style={{ backgroundColor: p.bgColor }} />
                </div>
                <span className="text-xs font-medium truncate w-full">{p.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Détail des couleurs */}
        <div className="space-y-3 mb-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{isEn ? 'Custom Colors' : 'Couleurs personnalisées'}</p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Bougies Haussières */}
            <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
              <span className="font-semibold text-green-500 flex items-center gap-1">
                {isEn ? '▲ Bullish Candles (Buy)' : '▲ Bougies Haussières (Achat)'}
              </span>
              <div className="flex items-center justify-between">
                <span>{isEn ? 'Body' : 'Corps'}</span>
                <input
                  type="color"
                  value={styles.upColor}
                  onChange={(e) => onApplyStyles({ ...styles, upColor: e.target.value })}
                  className="h-6 w-9 rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>{isEn ? 'Border' : 'Bordure'}</span>
                <input
                  type="color"
                  value={styles.upBorderColor}
                  onChange={(e) => onApplyStyles({ ...styles, upBorderColor: e.target.value })}
                  className="h-6 w-9 rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>{isEn ? 'Wicks' : 'Mèches'}</span>
                <input
                  type="color"
                  value={styles.upWickColor}
                  onChange={(e) => onApplyStyles({ ...styles, upWickColor: e.target.value })}
                  className="h-6 w-9 rounded cursor-pointer border bg-transparent"
                />
              </div>
            </div>

            {/* Bougies Baissières */}
            <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2">
              <span className="font-semibold text-red-500 flex items-center gap-1">
                {isEn ? '▼ Bearish Candles (Sell)' : '▼ Bougies Baissières (Vente)'}
              </span>
              <div className="flex items-center justify-between">
                <span>{isEn ? 'Body' : 'Corps'}</span>
                <input
                  type="color"
                  value={styles.downColor}
                  onChange={(e) => onApplyStyles({ ...styles, downColor: e.target.value })}
                  className="h-6 w-9 rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>{isEn ? 'Border' : 'Bordure'}</span>
                <input
                  type="color"
                  value={styles.downBorderColor}
                  onChange={(e) => onApplyStyles({ ...styles, downBorderColor: e.target.value })}
                  className="h-6 w-9 rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between">
                <span>{isEn ? 'Wicks' : 'Mèches'}</span>
                <input
                  type="color"
                  value={styles.downWickColor}
                  onChange={(e) => onApplyStyles({ ...styles, downWickColor: e.target.value })}
                  className="h-6 w-9 rounded cursor-pointer border bg-transparent"
                />
              </div>
            </div>
          </div>

          {/* Fond & Grille */}
          <div className="p-2.5 rounded-lg border bg-muted/20 space-y-2 text-xs">
            <span className="font-semibold text-primary">{isEn ? 'Chart & Environment' : 'Graphique & Environnement'}</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span>{isEn ? 'Background' : 'Arrière-plan'}</span>
                <input
                  type="color"
                  value={styles.bgColor}
                  onChange={(e) => onApplyStyles({ ...styles, bgColor: e.target.value })}
                  className="h-6 w-full rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span>{isEn ? 'Crosshair' : 'Réticule'}</span>
                <input
                  type="color"
                  value={styles.crosshairColor}
                  onChange={(e) => onApplyStyles({ ...styles, crosshairColor: e.target.value })}
                  className="h-6 w-full rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1">
                <span>{isEn ? 'Text / Axes' : 'Textes / Axes'}</span>
                <input
                  type="color"
                  value={styles.textColor}
                  onChange={(e) => onApplyStyles({ ...styles, textColor: e.target.value })}
                  className="h-6 w-full rounded cursor-pointer border bg-transparent"
                />
              </div>
              <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1 col-span-full pt-1">
                <span>{isEn ? 'Price line color' : 'Couleur ligne des prix'}</span>
                <div className="flex items-center gap-2 w-full">
                  <input
                    type="color"
                    value={/^#[0-9a-f]{6}$/i.test(styles.priceLineColor || '') ? styles.priceLineColor : '#2962ff'}
                    onChange={(e) => onApplyStyles({ ...styles, priceLineColor: e.target.value })}
                    className="h-6 flex-1 rounded cursor-pointer border bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => onApplyStyles({ ...styles, priceLineColor: '' })}
                    className={`px-2.5 h-6 rounded border text-[11px] font-semibold cursor-pointer ${
                      !styles.priceLineColor ? 'bg-foreground text-background border-foreground' : 'hover:bg-muted text-muted-foreground'
                    }`}
                    title={isEn ? 'Follow candle colors (auto contrast)' : 'Suivre les bougies (contraste auto)'}
                  >
                    Auto
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Boutons d'action */}
        <div className="flex items-center justify-between border-t pt-3">
          <Button
            size="sm"
            variant="ghost"
            onClick={onReset}
            className="text-xs text-muted-foreground hover:text-foreground gap-1"
          >
            <RotateCcw className="h-3.5 w-3.5" /> {isEn ? 'Reset' : 'Réinitialiser'}
          </Button>
          <Button size="sm" onClick={onClose} className="text-xs gap-1">
            <Check className="h-3.5 w-3.5" /> {isEn ? 'Save & Close' : 'Enregistrer & Fermer'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ChartStyleButton({ onClick, className = '' }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  return (
    <Button
      size="sm"
      variant="outline"
      className={`h-7 px-2 text-xs gap-1 ${className}`}
      onClick={onClick}
      title={isEn ? "Customize chart colors (MT5 / TradingView)" : "Personnaliser les couleurs du graphique (MT5 / TradingView)"}
    >
      <Palette className="h-3.5 w-3.5 text-primary" />
      <span className="hidden xs:inline">{isEn ? "Colors" : "Couleurs"}</span>
    </Button>
  );
}

// Menu déroulant générique robuste (tactile, mobile, PC) avec fermeture au clic extérieur et alignement intelligent dans l'écran.
export function Dropdown({ trigger, open, setOpen, children, align = 'left', width = 'w-56' }) {
  const ref = React.useRef(null);
  const menuRef = React.useRef(null);
  const [coords, setCoords] = React.useState({ top: 48, left: 8, alignRight: align === 'right', right: 8 });

  React.useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      if (!ref.current || typeof window === 'undefined') return;
      const rect = ref.current.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const isRight = align === 'right' || rect.left > vw * 0.55;
      const top = Math.min(rect.bottom + 6, Math.max(48, vh - 200));
      setCoords({
        top,
        left: vw < 480 ? 8 : Math.max(8, Math.min(rect.left, vw - 336)),
        right: vw < 480 ? 8 : Math.max(8, vw - rect.right),
        alignRight: vw >= 480 && isRight,
        maxH: Math.max(200, vh - top - 12),
      });
    };
    updatePos();
    const onDown = (e) => {
      if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    window.addEventListener('resize', updatePos);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      window.removeEventListener('resize', updatePos);
    };
  }, [open, setOpen, align]);

  return (
    <div ref={ref} className="relative inline-block shrink-0" data-chart-dropdown-wrapper>
      <div onClick={(e) => e.stopPropagation()}>{trigger}</div>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          data-chart-dropdown
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            maxHeight: `${coords.maxH || 480}px`,
            ...(coords.alignRight ? { right: `${coords.right}px` } : { left: `${coords.left}px` }),
          }}
          className={`z-[140] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border bg-popover text-popover-foreground shadow-2xl ${width}`}
        >
          {children}
        </div>,
        document.body
      )}
    </div>
  );
}

// Composant ErrorBoundary pour isoler les graphiques et éviter l'écran blanc
export class ChartErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Chart crashed:', error, errorInfo);
  }

  handleReset = () => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem(CHART_STYLE_STORAGE_KEY);
      }
    } catch (_) {}
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center p-6 text-center rounded-xl border bg-card/90 max-w-lg mx-auto my-12 space-y-4 shadow-lg">
          <div className="p-3 rounded-full bg-destructive/10 text-destructive">
            <RotateCcw className="h-8 w-8 animate-spin" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Affichage du graphique indisponible</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Un problème de rendu graphique ou de données en cache est survenu. Cliquez ci-dessous pour recharger ou réinitialiser.
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <Button size="sm" onClick={() => this.setState({ hasError: false, error: null })}>
              Réessayer
            </Button>
            <Button size="sm" variant="outline" onClick={this.handleReset}>
              Réinitialiser le graphique & vider le cache
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Obtenir le libellé en français d'un outil de dessin
export function getToolLabel(name) {
  const tool = DRAW_TOOLS.find((t) => t.name === name);
  if (tool) return tool.label;
  if (name === 'path') return 'Trajectoire / Path';
  if (name === 'segment') return 'Ligne de tendance';
  if (name === 'rect') return 'Rectangle / Zone';
  if (name === 'text') return 'Annotation texte';
  if (name === 'priceLine') return 'Ligne de prix';
  if (name === 'priceAlertLine') return 'Alerte de prix';
  if (name === 'rayLine') return 'Demi-droite';
  if (name === 'horizontalStraightLine') return 'Ligne horizontale';
  if (name === 'verticalStraightLine') return 'Ligne verticale';
  if (name === 'fibonacciLine') return 'Retracement Fibonacci';
  if (name === 'gannBox') return 'Boîte de Gann';
  if (name === 'brush') return 'Pinceau';
  if (name === 'positionLong') return 'Position Long (Achat)';
  if (name === 'positionShort') return 'Position Short (Vente)';
  return name || 'Dessin';
}

// Vérification sécurisée du statut de dessin d'un overlay pour éviter tout plantage (TypeError)
export const isOverlayDrawing = (ov) => {
  if (!ov) return false;
  if (typeof ov.isDrawing === 'function') {
    try {
      return Boolean(ov.isDrawing());
    } catch (_) {
      return false;
    }
  }
  return Boolean(ov.isDrawing);
};

// Hook de gestion des tracés et outils graphiques :
// - Sélection au clic
// - Suppression via bouton flottant, touche Suppr / Backspace, ou double-clic
// - Manipulation fluide des poignées agrandies
// - Blocage du scroll lors de la manipulation pour éviter le conflit tactile sur mobile
// - Étirement immédiat au premier point (tactile et souris)
const SINGLE_POINT_OVERLAY_TOOLS = new Set([
  'text',
  'horizontalStraightLine',
  'verticalStraightLine',
  'crossLine',
  'priceLine',
  'priceAlertLine',
  'arrowMarker',
  'arrowUp',
  'arrowDown',
  'stickerIcon',
]);

export function useChartOverlayManager(chartRef, containerRef, options = {}) {
  const [selectedOverlay, setSelectedOverlay] = useState(null);
  const [, setEditTick] = useState(0);
  const managerIdRef = useRef(`om_${Math.random().toString(36).slice(2, 10)}`);
  const drawingOverlayIdRef = useRef(null);
  const touchDragInfoRef = useRef(null);
  const activeOverlayIdsRef = useRef(new Set());
  const historyStackRef = useRef([]);
  const historyIndexRef = useRef(-1);
  const isApplyingHistoryRef = useRef(false);
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
  const [magnetMode, setMagnetMode] = useState('off'); // 'off' | 'weak' | 'strong'
  const [keepDrawing, setKeepDrawing] = useState(false);
  const [eraserMode, setEraserMode] = useState(false);
  const [drawingsLocked, setDrawingsLockedState] = useState(false);
  const [drawingsHidden, setDrawingsHiddenState] = useState(false);
  const [drawingCount, setDrawingCount] = useState(0);
  const magnetModeRef = useRef('off');
  const keepDrawingRef = useRef(false);
  const eraserModeRef = useRef(false);
  const selectedOverlayRef = useRef(null);
  const lastToolRef = useRef(null);
  useEffect(() => { magnetModeRef.current = magnetMode; }, [magnetMode]);
  useEffect(() => { keepDrawingRef.current = keepDrawing; }, [keepDrawing]);
  useEffect(() => { eraserModeRef.current = eraserMode; }, [eraserMode]);
  useEffect(() => { selectedOverlayRef.current = selectedOverlay; }, [selectedOverlay]);

  const canonicalDrawingSym = (symVal) => {
    const raw = String(symVal || 'GLOBAL').toUpperCase().replace(/[\/\s_-]/g, '');
    const stripped = raw.replace(/^(FRX|CRY)/, '');
    if (stripped === 'OTCSPC' || stripped === 'SPX500' || stripped === 'SPX') return 'US500';
    if (stripped === 'OTCNDX' || stripped === 'NAS100' || stripped === 'NDQ') return 'US100';
    if (stripped === 'OTCDJI' || stripped === 'DJI') return 'US30';
    return stripped.replace(/USDT$/, 'USD') || raw;
  };

  const computeMedianBarStepMs = (dataList) => {
    if (!Array.isArray(dataList) || dataList.length < 2) return 3600000;
    const diffs = [];
    const start = Math.max(1, dataList.length - 30);
    for (let i = start; i < dataList.length; i++) {
      const d = (dataList[i]?.timestamp || 0) - (dataList[i - 1]?.timestamp || 0);
      if (d > 0) diffs.push(d);
    }
    if (!diffs.length) return 3600000;
    diffs.sort((a, b) => a - b);
    return diffs[Math.floor(diffs.length / 2)] || 3600000;
  };

  const resolveRestoredPoint = (pt, dataList, barStepMs) => {
    const val = pt?.value;
    if (!Array.isArray(dataList) || dataList.length === 0) {
      return {
        ...(pt.timestamp != null ? { timestamp: pt.timestamp } : {}),
        ...(pt.dataIndex != null && pt.timestamp == null ? { dataIndex: pt.dataIndex } : {}),
        value: val,
      };
    }
    const ts = Number(pt?.timestamp);
    if (!Number.isFinite(ts)) {
      return {
        ...(pt.dataIndex != null ? { dataIndex: pt.dataIndex } : {}),
        value: val,
      };
    }
    const firstTs = dataList[0].timestamp;
    const lastIdx = dataList.length - 1;
    const lastTs = dataList[lastIdx].timestamp;
    // IMPORTANT KLineCharts v9 : OverlayView._drawOverlay écrase dataIndex par binarySearchNearest(timestamp)
    // si timestamp est présent ! Pour tout point futur (> lastTs) ou antérieur (< firstTs), on DOIT omettre
    // timestamp et passer uniquement dataIndex afin d'empêcher tout rabattement sur la dernière bougie !
    if (ts > lastTs) {
      const offsetBars = Math.max(1, Math.round((ts - lastTs) / Math.max(1000, barStepMs)));
      return { dataIndex: lastIdx + offsetBars, value: val };
    }
    if (ts < firstTs) {
      const offsetBars = Math.max(1, Math.round((firstTs - ts) / Math.max(1000, barStepMs)));
      return { dataIndex: -offsetBars, value: val };
    }
    // Recherche binaire de la bougie la plus proche pour ancrage exact sans décalage
    let lo = 0;
    let hi = lastIdx;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (dataList[mid].timestamp < ts) lo = mid + 1;
      else hi = mid;
    }
    let bestIdx = lo;
    if (lo > 0 && Math.abs(dataList[lo - 1].timestamp - ts) <= Math.abs(dataList[lo].timestamp - ts)) {
      bestIdx = lo - 1;
    }
    return { timestamp: dataList[bestIdx].timestamp, dataIndex: bestIdx, value: val };
  };

  const finalizeOverlayInstance = (chart, ov) => {
    if (!chart || !ov) return;
    if (typeof ov.forceComplete === 'function') {
      try { ov.forceComplete(); } catch (_) {}
    }
    try { chart._chartStore?.getOverlayStore()?.progressInstanceComplete?.(); } catch (_) {}
  };

  const emitDrawingFinished = () => {
    try {
      window.dispatchEvent(new CustomEvent('lfx-drawing-finished'));
    } catch (_) {}
  };

  const targetSymbol = options?.symbol || 'GLOBAL';
  const targetTimeframe = options?.timeframe || '';
  const getStorageKey = useCallback((symOverride = targetSymbol) => {
    const sym = canonicalDrawingSym(symOverride);
    let uid = 'guest';
    try { uid = useAuthStore.getState().user?.id || 'guest'; } catch (_) {}
    return `lfx_chart_drawings_${uid}_${sym}`;
  }, [targetSymbol]);

  const getLegacyStorageKey = useCallback((symOverride = targetSymbol) => {
    const rawSym = String(symOverride || 'GLOBAL').toUpperCase().replace(/[\/\s_-]/g, '');
    let uid = 'guest';
    try { uid = useAuthStore.getState().user?.id || 'guest'; } catch (_) {}
    return `lfx_chart_drawings_${uid}_${rawSym}`;
  }, [targetSymbol]);

  const saveDrawingsForKey = useCallback((storageKey, expectedSym = null) => {
    const chart = chartRef?.current;
    if (!chart || !storageKey) return;
    // Sécurité anti-déplacement : ne jamais sauvegarder les coordonnées si les bougies affichées appartiennent à une autre paire !
    if (chart._lfxDataSymbol) {
      const symFromKey = expectedSym || storageKey.split('_').pop();
      if (canonicalDrawingSym(chart._lfxDataSymbol) !== canonicalDrawingSym(symFromKey)) {
        return;
      }
    }
    const drawings = [];
    let dataList = [];
    let barStepMs = 3600000;
    try {
      dataList = chart.getDataList?.() || [];
      barStepMs = computeMedianBarStepMs(dataList);
    } catch (_) {}
    if (dataList.length === 0) return;

    activeOverlayIdsRef.current.forEach((id) => {
      try {
        // Ne jamais enregistrer un outil encore en plein tracé actif (avant validation / double-clic / relâchement)
        if (drawingOverlayIdRef.current === id && touchDragInfoRef.current) return;
        const ov = chart.getOverlayById?.(id);
        if (ov && ov.groupId === 'draw' && Array.isArray(ov.points) && ov.points.length > 0) {
          // Les alertes de prix sont gérées dynamiquement par usePriceAlerts (jamais stockées comme tracé fixe)
          if (ov.name === 'priceAlertLine') return;
          // Ne pas enregistrer un outil texte vide jamais validé
          if (ov.name === 'text') {
            const txt = typeof ov.extendData === 'string' ? ov.extendData : (ov.extendData?.text || '');
            if (!String(txt).trim() && ov.extendData?.isNew) return;
          }
          const cleanPoints = ov.points.map((pt) => {
            let resolvedTs = pt.timestamp;
            if (pt.dataIndex != null && Number.isFinite(Number(pt.dataIndex)) && dataList.length > 0) {
              const idx = Math.round(Number(pt.dataIndex));
              if (idx >= 0 && idx < dataList.length && dataList[idx]?.timestamp != null) {
                resolvedTs = dataList[idx].timestamp;
              } else if (idx >= dataList.length) {
                const lastBar = dataList[dataList.length - 1];
                if (lastBar?.timestamp != null) {
                  resolvedTs = lastBar.timestamp + (idx - (dataList.length - 1)) * barStepMs;
                }
              } else if (idx < 0) {
                const firstBar = dataList[0];
                if (firstBar?.timestamp != null) {
                  resolvedTs = firstBar.timestamp + idx * barStepMs;
                }
              }
            }
            return {
              ...(resolvedTs != null ? { timestamp: resolvedTs } : {}),
              ...(pt.dataIndex != null && resolvedTs == null ? { dataIndex: pt.dataIndex } : {}),
              value: pt.value,
            };
          });
          const clonedStyles = ov.styles && typeof ov.styles === 'object' && Object.keys(ov.styles).length > 0
            ? JSON.parse(JSON.stringify(ov.styles))
            : undefined;
          const clonedExt = ov.extendData != null
            ? JSON.parse(JSON.stringify(ov.extendData))
            : undefined;
          drawings.push({
            id: ov.id,
            name: ov.name,
            points: cleanPoints,
            ...(clonedStyles ? { styles: clonedStyles } : {}),
            ...(clonedExt !== undefined ? { extendData: clonedExt } : {}),
            lock: Boolean(ov.lock),
            visible: ov.visible !== false,
          });
        }
      } catch (_) {}
    });
    try {
      const json = JSON.stringify(drawings);
      // Protection : ne jamais écraser des tracés existants par une liste vide lors d'un montage/rechargement transitoire
      if (drawings.length === 0) {
        const prev = localStorage.getItem(storageKey);
        if (prev && prev !== '[]' && activeOverlayIdsRef.current.size === 0 && !chart._lfxAllowEmptySave) {
          return;
        }
      }
      chart._lfxAllowEmptySave = false;
      localStorage.setItem(storageKey, json);
      if (!isApplyingHistoryRef.current) {
        const stack = historyStackRef.current;
        const idx = historyIndexRef.current;
        if (stack[idx] !== json) {
          const nextStack = stack.slice(0, idx + 1);
          nextStack.push(json);
          if (nextStack.length > 40) nextStack.shift();
          historyStackRef.current = nextStack;
          historyIndexRef.current = nextStack.length - 1;
          setHistoryState({
            canUndo: historyIndexRef.current > 0,
            canRedo: false,
          });
        }
      }
    } catch (_) {}
  }, [chartRef]);

  const saveDrawings = useCallback(() => {
    saveDrawingsForKey(getStorageKey(), targetSymbol);
  }, [saveDrawingsForKey, getStorageKey, targetSymbol]);

  useEffect(() => {
    if (chartRef?.current) {
      chartRef.current._lfxSaveDrawings = saveDrawings;
      chartRef.current._lfxActiveOverlayIds = activeOverlayIdsRef.current;
    }
  }, [chartRef, saveDrawings]);

  const deleteOverlay = useCallback((target) => {
    const chart = chartRef?.current;
    if (!chart) return;
    const id = typeof target === 'string' ? target : target?.id;
    if (id) {
      activeOverlayIdsRef.current.delete(id);
      if (activeOverlayIdsRef.current.size === 0) {
        chart._lfxAllowEmptySave = true;
      }
      try {
        chart.removeOverlay({ id });
      } catch (_) {
        try {
          chart.removeOverlay(id);
        } catch (_) {}
      }
      setTimeout(() => saveDrawings(), 50);
    }
    setSelectedOverlay((curr) => (curr?.id === id ? null : curr));
  }, [chartRef, saveDrawings]);

  const deleteSelected = useCallback(() => {
    if (selectedOverlay) {
      deleteOverlay(selectedOverlay);
      setSelectedOverlay(null);
    }
  }, [selectedOverlay, deleteOverlay]);

  const deleteAllDrawings = useCallback(() => {
    const chart = chartRef?.current;
    if (!chart) return;
    activeOverlayIdsRef.current.clear();
    chart._lfxAllowEmptySave = true;
    try {
      chart.removeOverlay({ groupId: 'draw' });
    } catch (_) {}
    try {
      localStorage.removeItem(getStorageKey());
    } catch (_) {}
    setSelectedOverlay(null);
  }, [chartRef, getStorageKey]);

  // Restauration automatique des dessins enregistrés pour ce symbole et cet utilisateur (quel que soit le timeframe)
  const restoreDrawings = useCallback((opts = {}) => {
    const chart = chartRef?.current;
    if (!chart) return;
    chart._lfxSaveDrawings = saveDrawings;
    // Sécurité anti-déplacement : attendre que les vraies bougies du symbole cible soient chargées !
    const dataList = chart.getDataList?.() || [];
    if (dataList.length === 0) return;
    if (chart._lfxDataSymbol && canonicalDrawingSym(chart._lfxDataSymbol) !== canonicalDrawingSym(targetSymbol)) {
      return;
    }
    const forceRebuild = Boolean(opts?.forceRebuild);
    if (forceRebuild) {
      activeOverlayIdsRef.current.clear();
      try { chart.removeOverlay({ groupId: 'draw' }); } catch (_) {}
    }
    const barStepMs = computeMedianBarStepMs(dataList);
    try {
      const primaryKey = getStorageKey();
      const legacyKey = getLegacyStorageKey();
      let raw = localStorage.getItem(primaryKey);
      if ((!raw || raw === '[]') && legacyKey !== primaryKey) {
        const legacyRaw = localStorage.getItem(legacyKey);
        if (legacyRaw && legacyRaw !== '[]') {
          raw = legacyRaw;
          try { localStorage.setItem(primaryKey, legacyRaw); } catch (_) {}
        }
      }
      if (!raw) return;
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        list.forEach((item) => {
          if (!item.name || !Array.isArray(item.points) || !item.points.length) return;
          if (item.name === 'priceAlertLine') return;
          if (!forceRebuild && activeOverlayIdsRef.current.has(item.id) && chart.getOverlayById?.(item.id)) return;
          const cleanPoints = item.points.map((pt) => resolveRestoredPoint(pt, dataList, barStepMs));
          const clonedStyles = item.styles && typeof item.styles === 'object' && Object.keys(item.styles).length > 0
            ? JSON.parse(JSON.stringify(item.styles))
            : undefined;
          const clonedExt = item.extendData != null
            ? JSON.parse(JSON.stringify(item.extendData))
            : undefined;
          const id = chart.createOverlay({
            id: item.id,
            name: item.name,
            groupId: 'draw',
            points: cleanPoints,
            ...(clonedStyles ? { styles: clonedStyles } : {}),
            ...(clonedExt !== undefined ? { extendData: clonedExt } : {}),
            lock: Boolean(item.lock),
            visible: item.visible !== false,
            onSelected: ({ overlay }) => { setSelectedOverlay(overlay); return true; },
            onDeselected: () => { setSelectedOverlay(null); return true; },
            onClick: ({ overlay, x, y }) => {
              if (x != null && y != null) overlay._clickPixel = { x, y };
              setSelectedOverlay(overlay);
              return true;
            },
            onPressedMoveStart: () => {
              try {
                chart._lfxIsOverlayActive = true;
                chart.setScrollEnabled?.(false);
              } catch (_) {}
              return false;
            },
            onPressedMoveEnd: () => {
              try {
                chart._lfxIsOverlayActive = false;
                chart.setScrollEnabled?.(true);
              } catch (_) {}
              setTimeout(() => saveDrawings(), 60);
              return true;
            },
            onDoubleClick: ({ overlay, x, y }) => {
              if (x != null && y != null) overlay._clickPixel = { x, y };
              overlay._editTrigger = Date.now();
              setSelectedOverlay(overlay);
              setEditTick((t) => t + 1);
              return true;
            },
            onRightClick: ({ overlay }) => {
              // Ne pas supprimer sur clic droit / appui long mobile : sélectionner simplement l'outil
              setSelectedOverlay(overlay);
              return true;
            },
          });
          if (id) {
            // CRITIQUE : finaliser immédiatement l'overlay restauré pour qu'il sorte de _progressInstanceInfo
            // (sinon KLineCharts remet l'outil en mode dessin actif et ajoute un point au mouvement de souris !)
            const restoredOv = chart.getOverlayById?.(id);
            if (restoredOv) finalizeOverlayInstance(chart, restoredOv);
            activeOverlayIdsRef.current.add(id);
          }
        });
      }
    } catch (_) {}
  }, [chartRef, getStorageKey, getLegacyStorageKey, saveDrawings, targetSymbol]);

  // Restauration au montage et lors du changement réel de symbole (jamais de suppression au changement de timeframe !)
  const lastDrawingKeyRef = useRef(null);
  useEffect(() => {
    const chart = chartRef?.current;
    const currentKey = getStorageKey();
    const currentSymSnap = targetSymbol;
    const symbolChanged = lastDrawingKeyRef.current !== null && lastDrawingKeyRef.current !== currentKey;
    lastDrawingKeyRef.current = currentKey;

    if (chart && symbolChanged) {
      // Annuler tout tracé en cours sur l'ancienne paire avant de passer à la nouvelle
      drawingOverlayIdRef.current = null;
      touchDragInfoRef.current = null;
      chart._lfxIsOverlayActive = false;
      activeOverlayIdsRef.current.clear();
      try {
        chart._chartStore?.getOverlayStore()?.progressInstanceComplete?.();
        chart.removeOverlay({ groupId: 'draw' });
        chart.setScrollEnabled?.(true);
        chart.setZoomEnabled?.(true);
      } catch (_) {}
      setActiveSelectedOverlayId(null);
      setSelectedOverlay(null);
      emitDrawingFinished();
    }
    const t1 = setTimeout(() => restoreDrawings(), 80);
    const t2 = setTimeout(() => restoreDrawings(), 350);
    const t3 = setTimeout(() => restoreDrawings(), 1000);
    return () => {
      if (activeOverlayIdsRef.current.size > 0) {
        saveDrawingsForKey(currentKey, currentSymSnap);
      }
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [restoreDrawings, getStorageKey, saveDrawingsForKey, targetSymbol, chartRef]);

  // Au changement de timeframe sur le même symbole, vérifier discrètement que les tracés restent affichés sans tout effacer
  useEffect(() => {
    const t = setTimeout(() => restoreDrawings(), 80);
    return () => clearTimeout(t);
  }, [targetTimeframe, restoreDrawings]);

  // Sauvegarde préventive à la fermeture ou déconnexion
  useEffect(() => {
    window.addEventListener('beforeunload', saveDrawings);
    return () => window.removeEventListener('beforeunload', saveDrawings);
  }, [saveDrawings]);

  // Garantit que le défilement gauche-droite et le zoom restent toujours actifs au repos + synchronise la visibilité des poignées d'étirement
  useEffect(() => {
    if (selectedOverlay?.id) {
      setActiveSelectedOverlayId(selectedOverlay.id);
      try {
        window.dispatchEvent(new CustomEvent('lfx-overlay-selected', {
          detail: { managerId: managerIdRef.current, overlayId: selectedOverlay.id },
        }));
      } catch (_) {}
    } else if (!selectedOverlay) {
      // Ne vider l'ID global que s'il appartenait à un overlay de ce gestionnaire
      if (activeSelectedOverlayId && activeOverlayIdsRef.current.has(activeSelectedOverlayId)) {
        setActiveSelectedOverlayId(null);
      }
    }
    const chart = chartRef?.current;
    if (!chart) return;
    if (!drawingOverlayIdRef.current && !touchDragInfoRef.current) {
      try {
        chart.setScrollEnabled?.(true);
        chart.setZoomEnabled?.(true);
      } catch (_) {}
    }
    try {
      chart.adjustPaneViewport?.(false, true, true, true, true);
    } catch (_) {}
    return () => {
      try {
        chart?.setScrollEnabled?.(true);
        chart?.setZoomEnabled?.(true);
      } catch (_) {}
    };
  }, [selectedOverlay, chartRef]);

  // Annule un outil armé en attente non encore posé (utilisé lors d'un dessin multi-graphiques sur un autre panneau)
  const cancelPendingDrawing = useCallback(() => {
    const chart = chartRef?.current;
    if (drawingOverlayIdRef.current && chart) {
      const pendingId = drawingOverlayIdRef.current;
      const pendingOv = chart.getOverlayById?.(pendingId);
      const isUnplaced = !pendingOv || !Array.isArray(pendingOv.points) || pendingOv.points.length === 0 || pendingOv.points[0]?.value == null;
      if (isUnplaced) {
        try { chart.removeOverlay({ id: pendingId }); } catch (_) {}
        activeOverlayIdsRef.current.delete(pendingId);
      } else {
        finalizeOverlayInstance(chart, pendingOv);
      }
      drawingOverlayIdRef.current = null;
      touchDragInfoRef.current = null;
      try {
        chart._lfxIsOverlayActive = false;
        chart._chartStore?.getOverlayStore()?.progressInstanceComplete?.();
        chart.setScrollEnabled?.(true);
        chart.setZoomEnabled?.(true);
      } catch (_) {}
    }
  }, [chartRef]);

  // Coordination multi-graphiques : dès qu'un autre panneau commence un tracé ou sélectionne un outil, désarmer/désélectionner celui-ci
  useEffect(() => {
    const onDrawingClaimed = (e) => {
      if (e?.detail?.managerId && e.detail.managerId !== managerIdRef.current) {
        cancelPendingDrawing();
      }
    };
    const onOverlaySelectedOther = (e) => {
      if (e?.detail?.managerId && e.detail.managerId !== managerIdRef.current) {
        setSelectedOverlay(null);
      }
    };
    window.addEventListener('lfx-drawing-claimed', onDrawingClaimed);
    window.addEventListener('lfx-overlay-selected', onOverlaySelectedOther);
    return () => {
      window.removeEventListener('lfx-drawing-claimed', onDrawingClaimed);
      window.removeEventListener('lfx-overlay-selected', onOverlaySelectedOther);
    };
  }, [cancelPendingDrawing]);

  // Raccourci clavier Suppr / Backspace pour supprimer l'outil actif, ou Echap/Entrée pour finaliser le tracé
  useEffect(() => {
    if (!selectedOverlay) return;
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === 'Escape' || e.key === 'Enter') {
        const chart = chartRef?.current;
        if (touchDragInfoRef.current?.mode === 'create_path' && chart) {
          const info = touchDragInfoRef.current;
          const ov = chart.getOverlayById?.(info.overlayId);
          touchDragInfoRef.current = null;
          drawingOverlayIdRef.current = null;
          try {
            chart._lfxIsOverlayActive = false;
            chart.setScrollEnabled?.(true);
            chart.setZoomEnabled?.(true);
          } catch (_) {}
          if (ov && info.vertices?.length >= 2) {
            try {
              chart.overrideOverlay?.({ id: info.overlayId, points: info.vertices });
              finalizeKLineDrawing(chart, ov);
            } catch (_) {}
            setActiveSelectedOverlayId(info.overlayId);
            setSelectedOverlay(ov);
            setTimeout(() => saveDrawings(), 60);
          } else if (ov) {
            deleteOverlay(ov);
          }
          return;
        }
        if (drawingOverlayIdRef.current && chart) {
          const dOv = chart.getOverlayById?.(drawingOverlayIdRef.current);
          drawingOverlayIdRef.current = null;
          touchDragInfoRef.current = null;
          try {
            chart._lfxIsOverlayActive = false;
            chart.setScrollEnabled?.(true);
            chart.setZoomEnabled?.(true);
          } catch (_) {}
          if (dOv && (!Array.isArray(dOv.points) || dOv.points.length < 2)) {
            try { chart.removeOverlay({ id: dOv.id }); } catch (_) {}
            activeOverlayIdsRef.current.delete(dOv.id);
          } else if (dOv) {
            finalizeKLineDrawing(chart, dOv);
          }
          setSelectedOverlay(null);
          return;
        }
        if (isOverlayDrawing(selectedOverlay)) {
          if (typeof selectedOverlay?.forceComplete === 'function') {
            try { selectedOverlay.forceComplete(); } catch (_) {}
          }
        } else {
          setSelectedOverlay(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedOverlay, deleteSelected, deleteOverlay, chartRef, saveDrawings]);

  // Création enrichie avec liaison automatique des événements de clic, sélection et finalisation
  const createDrawing = useCallback((name, extra = {}) => {
    const chart = chartRef?.current;
    if (!chart) return null;
    chart._lfxSaveDrawings = saveDrawings;
    touchDragInfoRef.current = null;
    setActiveSelectedOverlayId(null);
    setSelectedOverlay(null);

    // Si un outil précédent était resté en attente de dessin non posé, le finaliser ou nettoyer
    if (drawingOverlayIdRef.current) {
      const prevOv = chart.getOverlayById?.(drawingOverlayIdRef.current);
      if (prevOv && (!Array.isArray(prevOv.points) || prevOv.points.length === 0 || prevOv.points[0]?.value == null)) {
        try { chart.removeOverlay({ id: drawingOverlayIdRef.current }); } catch (_) {}
        activeOverlayIdsRef.current.delete(drawingOverlayIdRef.current);
      } else if (prevOv && typeof prevOv.forceComplete === 'function') {
        try { prevOv.forceComplete(); } catch (_) {}
      }
      drawingOverlayIdRef.current = null;
    }

    const targetSym = options?.symbol || extra.extendData?.symbol;
    const initialPrice = extra.extendData?.currentPrice ?? getChartLatestPrice(targetSym);
    const extendData = {
      ...(targetSym ? { symbol: targetSym } : {}),
      ...(initialPrice != null ? { currentPrice: initialPrice } : {}),
      ...(extra.extendData || {}),
    };

    const overlayConfig = {
      name,
      groupId: 'draw',
      ...extra,
      extendData,
      onDrawEnd: ({ overlay, x, y }) => {
        drawingOverlayIdRef.current = null;
        emitDrawingFinished();
        try { chart.setScrollEnabled?.(true); } catch (_) {}
        if (x != null && y != null) {
          overlay._clickPixel = { x, y };
        }
        if (overlay.name === 'text') {
          overlay._editTrigger = Date.now();
        }
        setTimeout(() => {
          setSelectedOverlay(overlay);
          setEditTick((t) => t + 1);
          saveDrawings();
        }, 25);
        return true;
      },
      onPressedMoveStart: () => {
        try {
          chart._lfxIsOverlayActive = true;
          chart.setScrollEnabled?.(false);
        } catch (_) {}
        return false;
      },
      onPressedMoveEnd: () => {
        try {
          chart._lfxIsOverlayActive = false;
          chart.setScrollEnabled?.(true);
        } catch (_) {}
        setTimeout(() => saveDrawings(), 60);
        return true;
      },
      onSelected: ({ overlay }) => {
        setSelectedOverlay(overlay);
        return true;
      },
      onDeselected: () => {
        setSelectedOverlay(null);
        try { chart.setScrollEnabled?.(true); } catch (_) {}
        return true;
      },
      onClick: ({ overlay, x, y }) => {
        if (x != null && y != null) overlay._clickPixel = { x, y };
        setSelectedOverlay(overlay);
        return true;
      },
      onDoubleClick: ({ overlay, x, y }) => {
        if (isOverlayDrawing(overlay)) {
          if (typeof overlay?.forceComplete === 'function') {
            try { overlay.forceComplete(); } catch (_) {}
          }
          drawingOverlayIdRef.current = null;
          try { chart.setScrollEnabled?.(true); } catch (_) {}
          return true;
        }
        if (x != null && y != null) overlay._clickPixel = { x, y };
        overlay._editTrigger = Date.now();
        setSelectedOverlay(overlay);
        setEditTick((t) => t + 1);
        return true;
      },
      onRightClick: ({ overlay }) => {
        if (isOverlayDrawing(overlay)) {
          if (typeof overlay?.forceComplete === 'function') {
            try { overlay.forceComplete(); } catch (_) {}
          }
          drawingOverlayIdRef.current = null;
          try { chart.setScrollEnabled?.(true); } catch (_) {}
          return true;
        }
        setSelectedOverlay(overlay);
        return true;
      },
    };

    const id = chart.createOverlay(overlayConfig);
    if (id) {
      activeOverlayIdsRef.current.add(id);
      drawingOverlayIdRef.current = id;
    }
    return id;
  }, [chartRef, deleteOverlay, options?.symbol, saveDrawings]);

  // Système unifié :
  // 1) Apparition dès le 1er clic + étirement immédiat à partir du 1er point pour tous les outils (Position Long/Short, Rectangle, Fibonacci, Lignes...)
  // 2) Intercepteur tactile & souris haute précision sur les poignées d'étirement (8 poignées du rectangle, TP/SL/Largeur de Long/Short, points de Fibonacci et lignes)
  useEffect(() => {
    const container = containerRef?.current;
    if (!container) return;

    // Injecte les règles CSS prioritaires pour afficher la flèche d'étirement (au lieu de la croix KLineCharts) sur les poignées
    if (typeof document !== 'undefined' && !document.getElementById('lfx-drag-cursor-style')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'lfx-drag-cursor-style';
      styleEl.textContent = `
        [data-lfx-cursor="nwse-resize"], [data-lfx-cursor="nwse-resize"] * { cursor: nwse-resize !important; }
        [data-lfx-cursor="nesw-resize"], [data-lfx-cursor="nesw-resize"] * { cursor: nesw-resize !important; }
        [data-lfx-cursor="ns-resize"], [data-lfx-cursor="ns-resize"] * { cursor: ns-resize !important; }
        [data-lfx-cursor="ew-resize"], [data-lfx-cursor="ew-resize"] * { cursor: ew-resize !important; }
        [data-lfx-cursor="pointer"], [data-lfx-cursor="pointer"] * { cursor: pointer !important; }
      `;
      document.head.appendChild(styleEl);
    }

    const setHoverCursor = (cursorType) => {
      if (!cursorType) {
        container.removeAttribute('data-lfx-cursor');
      } else {
        container.setAttribute('data-lfx-cursor', cursorType);
      }
    };

    const getHandleCursor = (hit) => {
      if (!hit) return null;
      const k = hit.handle?.kind || '';
      if (k === 'nw' || k === 'se' || k === 'tp_right' || k === 'sl_left') return 'nwse-resize';
      if (k === 'ne' || k === 'sw' || k === 'tp_left' || k === 'sl_right') return 'nesw-resize';
      if (k === 'n' || k === 's' || k === 'tp_mid' || k === 'sl_mid' || k === 'entry_left') return 'ns-resize';
      if (k === 'e' || k === 'w' || k === 'entry_right' || k === 'entry_left_x') return 'ew-resize';
      if (hit.type === 'point_handle') return 'nwse-resize';
      return 'pointer';
    };

    const FREEHAND_DRAW_TOOLS = new Set(['brush', 'highlighter']);

    const finishPathDrawing = (chart, info) => {
      if (!chart || !info) return;
      const ov = chart.getOverlayById?.(info.overlayId);
      const pts = Array.isArray(info.vertices) ? [...info.vertices] : [];
      touchDragInfoRef.current = null;
      drawingOverlayIdRef.current = null;
      try {
        chart._lfxIsOverlayActive = false;
        chart.setScrollEnabled?.(true);
        chart.setZoomEnabled?.(true);
      } catch (_) {}
      setHoverCursor(null);
      emitDrawingFinished();
      if (ov && pts.length >= 2) {
        try {
          chart.overrideOverlay?.({ id: info.overlayId, points: pts });
          finalizeKLineDrawing(chart, ov);
          chart.adjustPaneViewport?.(false, true, true, true, true);
        } catch (_) {}
        setActiveSelectedOverlayId(info.overlayId);
        setSelectedOverlay(ov);
        setTimeout(() => saveDrawings(), 60);
      } else if (ov) {
        try { chart.removeOverlay({ id: info.overlayId }); } catch (_) {}
        activeOverlayIdsRef.current.delete(info.overlayId);
      }
    };

    const TWO_POINT_STRETCH_TOOLS = new Set([
      'segment',
      'rayLine',
      'extendedLine',
      'infoLine',
      'horizontalRayLine',
      'rect',
      'fibonacciLine',
      'gannBox',
      'arrow',
      'positionLong',
      'positionShort',
      'measureRange',
      'circleOverlay',
    ]);

    const pxToPt = (chart, x, y) => {
      let pt = null;
      try {
        const res = chart.convertFromPixel?.([{ x, y }], { paneId: 'candle_pane' });
        const first = Array.isArray(res) ? res[0] : res;
        if (first && first.value != null) pt = { ...first };
      } catch (_) {}
      if (!pt) {
        try {
          const fallback = chart.convertFromPixel?.({ x, y });
          if (fallback && fallback.value != null) pt = { ...fallback };
        } catch (_) {}
      }
      if (pt && magnetModeRef.current !== 'off') {
        try {
          const dataList = chart.getDataList?.();
          if (Array.isArray(dataList) && pt.dataIndex != null && dataList[pt.dataIndex]) {
            const bar = dataList[pt.dataIndex];
            const candidates = [bar.high, bar.low, bar.open, bar.close].filter((v) => v != null && Number.isFinite(Number(v)));
            if (candidates.length) {
              let nearest = candidates[0];
              let bestDiff = Math.abs(pt.value - nearest);
              for (const val of candidates) {
                const d = Math.abs(pt.value - val);
                if (d < bestDiff) {
                  bestDiff = d;
                  nearest = val;
                }
              }
              if (magnetModeRef.current === 'strong') {
                pt.value = nearest;
              } else {
                const pxRes = chart.convertToPixel?.([{ dataIndex: pt.dataIndex, value: nearest }], { paneId: 'candle_pane' });
                const pxPt = Array.isArray(pxRes) ? pxRes[0] : pxRes;
                if (pxPt && Math.abs(pxPt.y - y) <= 28) {
                  pt.value = nearest;
                }
              }
            }
          }
        } catch (_) {}
      }
      return pt;
    };

    const ptsToPx = (chart, points) => {
      if (!chart || !Array.isArray(points) || points.length === 0) return [];
      try {
        const res = chart.convertToPixel?.(points, { paneId: 'candle_pane' });
        if (Array.isArray(res)) return res;
        if (res && res.x != null) return [res];
      } catch (_) {}
      return [];
    };

    const finalizeKLineDrawing = (chart, overlay) => {
      if (typeof overlay?.forceComplete === 'function') {
        try { overlay.forceComplete(); } catch (_) {}
      }
      try { chart._chartStore?.getOverlayStore()?.progressInstanceComplete?.(); } catch (_) {}
    };

    // Distance entre un point (x, y) et un segment [pA, pB]
    const distToSeg = (x, y, pA, pB) => {
      if (!pA || !pB || pA.x == null || pB.x == null) return Infinity;
      const l2 = (pB.x - pA.x) ** 2 + (pB.y - pA.y) ** 2;
      if (l2 === 0) return Math.hypot(x - pA.x, y - pA.y);
      let t = ((x - pA.x) * (pB.x - pA.x) + (y - pA.y) * (pB.y - pA.y)) / l2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(x - (pA.x + t * (pB.x - pA.x)), y - (pA.y + t * (pB.y - pA.y)));
    };

    // Recherche si le doigt/curseur (x, y) touche le corps d'un outil d'analyse déjà posé (pour le sélectionner ou désélectionner au clic hors outil)
    const findHitOverlayBody = (chart, x, y, isTouch) => {
      const tol = isTouch ? 24 : 14;
      const ids = Array.from(activeOverlayIdsRef.current).reverse();
      for (const id of ids) {
        const ov = chart.getOverlayById?.(id);
        if (!ov || !Array.isArray(ov.points) || ov.points.length === 0) continue;
        const coords = ptsToPx(chart, ov.points);
        if (!coords.length) continue;

        if ((ov.name === 'rect' || ov.name === 'gannBox' || ov.name === 'fibonacciLine') && coords.length >= 2) {
          const [c0, c1] = coords;
          if (!c0 || !c1) continue;
          const minX = Math.min(c0.x, c1.x) - tol;
          const maxX = Math.max(c0.x, c1.x) + tol;
          const minY = Math.min(c0.y, c1.y) - tol;
          const maxY = Math.max(c0.y, c1.y) + tol;
          if (x >= minX && x <= maxX && y >= minY && y <= maxY) return ov;
        } else if ((ov.name === 'positionLong' || ov.name === 'positionShort') && coords.length >= 2) {
          const cEntry = coords[0];
          const cTp = coords[1];
          const cSl = coords[2] || { x: cTp.x, y: cEntry.y + (cEntry.y - cTp.y) * 0.55 };
          const left = Math.min(cEntry.x, cTp.x, cSl.x) - tol;
          const right = Math.max(left + 80, cEntry.x, cTp.x, cSl.x) + tol;
          const minY = Math.min(cEntry.y, cTp.y, cSl.y) - tol;
          const maxY = Math.max(cEntry.y, cTp.y, cSl.y) + tol;
          if (x >= left && x <= right && y >= minY && y <= maxY) return ov;
        } else if (ov.name === 'horizontalStraightLine' || ov.name === 'priceLine') {
          if (Math.abs(y - coords[0].y) <= tol) return ov;
        } else if (ov.name === 'verticalStraightLine') {
          if (Math.abs(x - coords[0].x) <= tol) return ov;
        } else if (ov.name === 'horizontalRayLine') {
          if (Math.abs(y - coords[0].y) <= tol) return ov;
        } else if (coords.length === 1) {
          if (Math.hypot(x - coords[0].x, y - coords[0].y) <= tol + 25) return ov;
        } else {
          for (let i = 1; i < coords.length; i++) {
            if (distToSeg(x, y, coords[i - 1], coords[i]) <= tol) return ov;
          }
        }
      }
      return null;
    };

    // Recherche si le doigt/curseur (x, y) touche une poignée d'étirement d'un outil existant
    const findHitHandle = (chart, x, y, isTouch) => {
      const hitRadius = isTouch ? 32 : 18;
      const edgeTolerance = isTouch ? 20 : 12;

      const curSelId = selectedOverlayRef.current?.id;
      const otherIds = Array.from(activeOverlayIdsRef.current).reverse().filter((id) => id !== curSelId);
      const candidateIds = curSelId ? [curSelId, ...otherIds] : otherIds;

      for (const id of candidateIds) {
        const ov = chart.getOverlayById?.(id);
        if (!ov || ov.lock || ov.extendData?.hidden || !Array.isArray(ov.points) || ov.points.length === 0) continue;
        const coords = ptsToPx(chart, ov.points);
        if (!coords.length) continue;

        // CAS 1 : Rectangle, Boîte de Gann & Fibonacci (4 coins + 4 bords)
        if ((ov.name === 'rect' || ov.name === 'gannBox' || ov.name === 'fibonacciLine') && coords.length >= 2) {
          const [c0, c1] = coords;
          if (!c0 || !c1 || c0.x == null || c1.x == null) continue;
          const idxMinX = c0.x <= c1.x ? 0 : 1;
          const idxMaxX = 1 - idxMinX;
          const idxMinY = c0.y <= c1.y ? 0 : 1;
          const idxMaxY = 1 - idxMinY;

          const minX = Math.min(c0.x, c1.x);
          const maxX = Math.max(c0.x, c1.x);
          const minY = Math.min(c0.y, c1.y);
          const maxY = Math.max(c0.y, c1.y);
          const midX = (minX + maxX) / 2;
          const midY = (minY + maxY) / 2;

          const rectHandles = [
            { kind: 'nw', hx: minX, hy: minY, idxX: idxMinX, idxY: idxMinY },
            { kind: 'ne', hx: maxX, hy: minY, idxX: idxMaxX, idxY: idxMinY },
            { kind: 'se', hx: maxX, hy: maxY, idxX: idxMaxX, idxY: idxMaxY },
            { kind: 'sw', hx: minX, hy: maxY, idxX: idxMinX, idxY: idxMaxY },
            { kind: 'n',  hx: midX, hy: minY, idxX: null,    idxY: idxMinY },
            { kind: 's',  hx: midX, hy: maxY, idxX: null,    idxY: idxMaxY },
            { kind: 'w',  hx: minX, hy: midY, idxX: idxMinX, idxY: null    },
            { kind: 'e',  hx: maxX, hy: midY, idxX: idxMaxX, idxY: null    },
          ];

          let best = null;
          let bestDist = hitRadius;
          for (const h of rectHandles) {
            const d = Math.hypot(x - h.hx, y - h.hy);
            if (d <= bestDist) {
              bestDist = d;
              best = h;
            }
          }
          if (best) {
            return { overlay: ov, type: 'rect_handle', handle: best };
          }

          // Permettre aussi d'étirer directement en tirant l'un des 4 bords (Haut, Bas, Gauche, Droite)
          if (x >= minX - edgeTolerance && x <= maxX + edgeTolerance) {
            if (Math.abs(y - minY) <= edgeTolerance) {
              return { overlay: ov, type: 'rect_handle', handle: { kind: 'n', idxX: null, idxY: idxMinY } };
            }
            if (Math.abs(y - maxY) <= edgeTolerance) {
              return { overlay: ov, type: 'rect_handle', handle: { kind: 's', idxX: null, idxY: idxMaxY } };
            }
          }
          if (y >= minY - edgeTolerance && y <= maxY + edgeTolerance) {
            if (Math.abs(x - minX) <= edgeTolerance) {
              return { overlay: ov, type: 'rect_handle', handle: { kind: 'w', idxX: idxMinX, idxY: null } };
            }
            if (Math.abs(x - maxX) <= edgeTolerance) {
              return { overlay: ov, type: 'rect_handle', handle: { kind: 'e', idxX: idxMaxX, idxY: null } };
            }
          }
          continue;
        }

        // CAS 2 : Position Long & Position Short -> poignées TP, SL, Entrée gauche, Largeur droite & bords verticaux
        if ((ov.name === 'positionLong' || ov.name === 'positionShort') && coords.length >= 2) {
          const cEntry = coords[0];
          const cTp = coords[1];
          const cSl = coords[2] || { x: cTp.x, y: cEntry.y + (cEntry.y - cTp.y) * 0.55 };
          const left = Math.min(cEntry.x, cTp.x, cSl.x);
          const right = Math.max(left + 80, cEntry.x, cTp.x, cSl.x);
          const midX = (left + right) / 2;
          const topY = Math.min(cEntry.y, cTp.y, cSl.y);
          const botY = Math.max(cEntry.y, cTp.y, cSl.y);

          const posHandles = [
            { kind: 'tp_right', hx: right, hy: cTp.y },
            { kind: 'tp_mid',   hx: midX,  hy: cTp.y },
            { kind: 'tp_left',  hx: left,  hy: cTp.y },
            { kind: 'sl_right', hx: right, hy: cSl.y },
            { kind: 'sl_mid',   hx: midX,  hy: cSl.y },
            { kind: 'sl_left',  hx: left,  hy: cSl.y },
            { kind: 'entry_left',  hx: left,  hy: cEntry.y },
            { kind: 'entry_right', hx: right, hy: cEntry.y },
          ];

          let best = null;
          let bestDist = hitRadius;
          for (const h of posHandles) {
            const d = Math.hypot(x - h.hx, y - h.hy);
            if (d <= bestDist) {
              bestDist = d;
              best = h;
            }
          }
          if (best) {
            return { overlay: ov, type: 'pos_handle', handle: best };
          }
          // Bord horizontal TP ou SL
          if (x >= left - edgeTolerance && x <= right + edgeTolerance) {
            if (Math.abs(y - cTp.y) <= edgeTolerance) {
              return { overlay: ov, type: 'pos_handle', handle: { kind: 'tp_mid' } };
            }
            if (Math.abs(y - cSl.y) <= edgeTolerance) {
              return { overlay: ov, type: 'pos_handle', handle: { kind: 'sl_mid' } };
            }
          }
          // Bord vertical gauche ou droit (pour étirer la largeur facilement)
          if (y >= topY - edgeTolerance && y <= botY + edgeTolerance) {
            if (Math.abs(x - right) <= edgeTolerance) {
              return { overlay: ov, type: 'pos_handle', handle: { kind: 'entry_right' } };
            }
            if (Math.abs(x - left) <= edgeTolerance) {
              return { overlay: ov, type: 'pos_handle', handle: { kind: 'entry_left_x' } };
            }
          }
          continue;
        }

        // CAS 3 : Tous les autres outils (Segment, Demi-droites, Flèches, Path, Elliott...)
        let bestIdx = -1;
        let bestDist = hitRadius;
        for (let i = 0; i < coords.length; i++) {
          const c = coords[i];
          if (!c || c.x == null || c.y == null) continue;
          const d = Math.hypot(x - c.x, y - c.y);
          if (d <= bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          return { overlay: ov, type: 'point_handle', pointIndex: bestIdx };
        }
      }
      return null;
    };

    const handleStart = (clientX, clientY, targetEl, isTouch, rawEvent) => {
      const chart = chartRef?.current;
      if (!chart) return;
      if (targetEl && (targetEl.closest?.('button') || targetEl.closest?.('[data-chart-toolbar]') || targetEl.closest?.('[data-chart-sidebar]') || targetEl.closest?.('[data-chart-dropdown]') || targetEl.closest?.('[data-text-editor-box]'))) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;

      // 0a. Si l'outil Path est en cours de tracé : clic simple ajoute un sommet, double-clic termine le tracé !
      if (touchDragInfoRef.current?.mode === 'create_path') {
        const info = touchDragInfoRef.current;
        const now = Date.now();
        const isDbl = (now - (info.lastClickTs || 0)) < 380 && Math.hypot(x - (info.lastClickPx?.x ?? -999), y - (info.lastClickPx?.y ?? -999)) < 20;
        rawEvent?.stopPropagation?.();
        if (isDbl) {
          finishPathDrawing(chart, info);
          return;
        }
        const ptNext = pxToPt(chart, x, y);
        if (ptNext) {
          info.vertices.push(ptNext);
          info.lastClickTs = now;
          info.lastClickPx = { x, y };
          try {
            chart.overrideOverlay?.({ id: info.overlayId, points: [...info.vertices] });
            chart.adjustPaneViewport?.(false, true, true, true, true);
          } catch (_) {}
        }
        return;
      }

      // 0. Si un outil 2-points ou Position attend le 2e clic après le 1er clic (mode suivi curseur) :
      if (touchDragInfoRef.current?.mode === 'create_2pt_follow') {
        const info = touchDragInfoRef.current;
        const ov = chart.getOverlayById?.(info.overlayId);
        const pt2 = pxToPt(chart, x, y);
        if (ov && pt2) {
          const finalPt2 = info.toolName === 'horizontalRayLine'
            ? { ...(pt2.timestamp != null ? { timestamp: pt2.timestamp } : {}), dataIndex: pt2.dataIndex, value: info.pt1.value }
            : { ...(pt2.timestamp != null ? { timestamp: pt2.timestamp } : {}), dataIndex: pt2.dataIndex, value: pt2.value };
          try {
            chart.overrideOverlay?.({ id: info.overlayId, points: [info.pt1, finalPt2] });
            finalizeKLineDrawing(chart, ov);
          } catch (_) {}
          drawingOverlayIdRef.current = null;
          touchDragInfoRef.current = null;
          emitDrawingFinished();
          try { chart.setScrollEnabled?.(true); } catch (_) {}
          setActiveSelectedOverlayId(info.overlayId);
          setSelectedOverlay(ov);
          setTimeout(() => saveDrawings(), 60);
          rawEvent?.stopPropagation?.();
          return;
        }
      }

      if (touchDragInfoRef.current?.mode === 'create_pos_follow') {
        const info = touchDragInfoRef.current;
        const ov = chart.getOverlayById?.(info.overlayId);
        const pt2 = pxToPt(chart, Math.max(x, Math.min(rect.width - 68, x)), y);
        if (ov && pt2) {
          const entryVal = info.pt1.value;
          const minDelta = Math.abs(entryVal) * 0.0008 || 0.0005;
          const delta = Math.max(Math.abs((pt2.value ?? entryVal) - entryVal), minDelta);
          const tpVal = info.isLong ? entryVal + delta : entryVal - delta;
          const slVal = info.isLong ? entryVal - delta * 0.6 : entryVal + delta * 0.6;
          try {
            chart.overrideOverlay?.({
              id: info.overlayId,
              points: [
                info.pt1,
                { ...(pt2.timestamp != null ? { timestamp: pt2.timestamp } : {}), dataIndex: pt2.dataIndex, value: tpVal },
                { ...(pt2.timestamp != null ? { timestamp: pt2.timestamp } : {}), dataIndex: pt2.dataIndex, value: slVal },
              ],
            });
            finalizeKLineDrawing(chart, ov);
          } catch (_) {}
          drawingOverlayIdRef.current = null;
          touchDragInfoRef.current = null;
          emitDrawingFinished();
          try { chart.setScrollEnabled?.(true); } catch (_) {}
          setActiveSelectedOverlayId(info.overlayId);
          setSelectedOverlay(ov);
          setTimeout(() => saveDrawings(), 60);
          rawEvent?.stopPropagation?.();
          return;
        }
      }

      // 1. Si un nouvel outil vient d'être sélectionné dans le menu Outils :
      //    On dépose le 1er point au clic sur le graphique et on l'étire en direct jusqu'au 2e point !
      if (drawingOverlayIdRef.current) {
        const ovId = drawingOverlayIdRef.current;
        const ov = chart.getOverlayById?.(ovId);
        const pt1 = pxToPt(chart, x, y);
        if (!ov || !pt1) return;

        // Multi-graphiques : cet instant valide que l'utilisateur trace sur CE graphique -> désarmer les autres panneaux
        try {
          window.dispatchEvent(new CustomEvent('lfx-drawing-claimed', {
            detail: { managerId: managerIdRef.current },
          }));
        } catch (_) {}

        if (SINGLE_POINT_OVERLAY_TOOLS.has(ov.name)) {
          if (ov.name === 'priceAlertLine') {
            const targetVal = pt1.value;
            activeOverlayIdsRef.current.delete(ovId);
            drawingOverlayIdRef.current = null;
            emitDrawingFinished();
            try { chart.removeOverlay({ id: ovId }); } catch (_) {}
            try { chart.setScrollEnabled?.(true); } catch (_) {}
            const mgr = options?.alertsManager || chart._lfxAlertsManager;
            if (mgr && typeof mgr.addAlert === 'function' && targetVal != null) {
              mgr.addAlert({ targetPrice: targetVal });
            }
            return;
          }
          chart.overrideOverlay?.({ id: ovId, points: [pt1] });
          finalizeKLineDrawing(chart, ov);
          ov._clickPixel = { x, y };
          ov._clientPixel = { x: clientX, y: clientY };
          if (ov.name === 'text') {
            ov._editTrigger = Date.now();
          }
          drawingOverlayIdRef.current = null;
          emitDrawingFinished();
          try { chart.setScrollEnabled?.(true); } catch (_) {}
          setTimeout(() => {
            setSelectedOverlay(ov);
            setEditTick((t) => t + 1);
            saveDrawings();
          }, 20);
          return;
        }

        if (FREEHAND_DRAW_TOOLS.has(ov.name)) {
          rawEvent?.stopPropagation?.();
          if (isTouch) rawEvent?.preventDefault?.();
          try {
            chart._lfxIsOverlayActive = true;
            chart.setScrollEnabled?.(false);
            chart.setZoomEnabled?.(false);
            chart.overrideOverlay?.({ id: ovId, points: [pt1] });
          } catch (_) {}
          touchDragInfoRef.current = {
            mode: 'freehand',
            overlayId: ovId,
            toolName: ov.name,
            points: [pt1],
            lastPx: { x, y },
            isTouch,
          };
          return;
        }

        if (ov.name === 'path') {
          rawEvent?.stopPropagation?.();
          try {
            chart._lfxIsOverlayActive = true;
            chart.setScrollEnabled?.(false);
            chart.overrideOverlay?.({ id: ovId, points: [pt1] });
          } catch (_) {}
          touchDragInfoRef.current = {
            mode: 'create_path',
            overlayId: ovId,
            vertices: [pt1],
            lastClickTs: Date.now(),
            lastClickPx: { x, y },
            isTouch,
          };
          return;
        }

        if (TWO_POINT_STRETCH_TOOLS.has(ov.name)) {
          rawEvent?.stopPropagation?.();
          try { chart.setScrollEnabled?.(false); } catch (_) {}

          if (ov.name === 'positionLong' || ov.name === 'positionShort') {
            const isLong = ov.name === 'positionLong';
            // Dépose UNIQUEMENT le point d'entrée (#1) là où l'utilisateur a cliqué : aucune boîte pré-dimensionnée !
            // L'outil s'étire ensuite en direct quand l'utilisateur glisse ou clique sur le 2e point.
            chart.overrideOverlay?.({
              id: ovId,
              points: [pt1],
            });
            setActiveSelectedOverlayId(ovId);
            setSelectedOverlay(ov);

            touchDragInfoRef.current = {
              mode: 'create_pos',
              overlayId: ovId,
              isLong,
              pt1,
              startX: clientX,
              startY: clientY,
              hasDragged: false,
            };
            return;
          }

          // Outils à 2 points (Rectangle, Fibonacci, Trendline, Ray, Flèche, Gann) :
          // Dépose UNIQUEMENT le point #1 à l'endroit cliqué, puis étire en direct vers le point #2 !
          chart.overrideOverlay?.({
            id: ovId,
            points: [pt1],
          });
          setActiveSelectedOverlayId(ovId);
          setSelectedOverlay(ov);

          touchDragInfoRef.current = {
            mode: 'create_2pt',
            overlayId: ovId,
            toolName: ov.name,
            pt1,
            startX: clientX,
            startY: clientY,
            hasDragged: false,
            isTouch,
          };
          return;
        }
        return;
      }

      // 2. Sinon, vérifier si l'utilisateur touche/clique une poignée d'étirement d'un outil existant
      const hit = findHitHandle(chart, x, y, isTouch);
      if (hit) {
        rawEvent?.stopPropagation?.();
        if (isTouch) rawEvent?.preventDefault?.();
        try { chart.setScrollEnabled?.(false); } catch (_) {}
        setHoverCursor(getHandleCursor(hit));
        setActiveSelectedOverlayId(hit.overlay.id);
        setSelectedOverlay(hit.overlay);
        touchDragInfoRef.current = {
          mode: 'resize_handle',
          overlayId: hit.overlay.id,
          hit,
          initialPoints: hit.overlay.points.map((p) => ({ ...p })),
          startX: clientX,
          startY: clientY,
        };
        return;
      }

      // 3. Clic sur le corps d'un outil déjà positionné -> fait réapparaître ses points d'étirement (ou supprime si mode Gomme/Eraser actif)
      //    Clic dans le vide du graphique -> fait disparaître les points d'étirement de l'outil sélectionné
      const hitBodyOv = findHitOverlayBody(chart, x, y, isTouch);
      if (hitBodyOv && eraserModeRef.current) {
        rawEvent?.stopPropagation?.();
        deleteOverlay(hitBodyOv);
        return;
      }
      if (hitBodyOv) {
        if (selectedOverlayRef.current?.id !== hitBodyOv.id) {
          setActiveSelectedOverlayId(hitBodyOv.id);
          setSelectedOverlay(hitBodyOv);
          try { chart.adjustPaneViewport?.(false, true, true, true, true); } catch (_) {}
        }
      } else if (selectedOverlayRef.current) {
        setActiveSelectedOverlayId(null);
        setSelectedOverlay(null);
        try { chart.adjustPaneViewport?.(false, true, true, true, true); } catch (_) {}
      }
    };

    const handleMove = (clientX, clientY, preventDef) => {
      const chart = chartRef?.current;
      const info = touchDragInfoRef.current;
      const rect = container.getBoundingClientRect();
      if (!chart) return;

      // Feedback curseur flèche d'étirement au survol d'une poignée quand aucun drag n'est en cours
      if (!info) {
        const hx = clientX - rect.left;
        const hy = clientY - rect.top;
        if (hx >= 0 && hy >= 0 && hx <= rect.width && hy <= rect.height) {
          const hoverHit = findHitHandle(chart, hx, hy, false);
          setHoverCursor(getHandleCursor(hoverHit));
        } else {
          setHoverCursor(null);
        }
        return;
      }

      const curX = Math.max(4, Math.min(rect.width - 68, clientX - rect.left));
      const curY = Math.max(6, Math.min(rect.height - 22, clientY - rect.top));

      if (info.mode === 'freehand') {
        preventDef?.();
        if (Math.hypot(curX - info.lastPx.x, curY - info.lastPx.y) >= 3) {
          const ptCur = pxToPt(chart, curX, curY);
          if (ptCur && ptCur.value != null) {
            info.points.push(ptCur);
            info.lastPx = { x: curX, y: curY };
            try {
              chart.overrideOverlay?.({ id: info.overlayId, points: [...info.points] });
              chart.adjustPaneViewport?.(false, true, true, true, true);
            } catch (_) {}
          }
        }
        return;
      }

      if (info.mode === 'create_path') {
        const ptCur = pxToPt(chart, curX, curY);
        if (ptCur && ptCur.value != null) {
          try {
            chart.overrideOverlay?.({ id: info.overlayId, points: [...info.vertices, ptCur] });
            chart.adjustPaneViewport?.(false, true, true, true, true);
          } catch (_) {}
        }
        return;
      }

      if (info.mode === 'create_2pt' || info.mode === 'create_2pt_follow') {
        const dist = Math.hypot(clientX - info.startX, clientY - info.startY);
        if (info.mode === 'create_2pt_follow' || dist > 4) {
          if (info.mode === 'create_2pt') info.hasDragged = true;
          preventDef?.();
          const pt2 = pxToPt(chart, curX, curY);
          if (pt2) {
            const finalPt2 = info.toolName === 'horizontalRayLine'
              ? { timestamp: pt2.timestamp, dataIndex: pt2.dataIndex, value: info.pt1.value }
              : { timestamp: pt2.timestamp, dataIndex: pt2.dataIndex, value: pt2.value };
            try {
              chart.overrideOverlay?.({
                id: info.overlayId,
                points: [info.pt1, finalPt2],
              });
              chart.adjustPaneViewport?.(false, true, true, true, true);
            } catch (_) {}
          }
        }
        return;
      }

      if (info.mode === 'create_pos' || info.mode === 'create_pos_follow') {
        const dist = Math.hypot(clientX - info.startX, clientY - info.startY);
        if (info.mode === 'create_pos_follow' || dist > 4) {
          if (info.mode === 'create_pos') info.hasDragged = true;
          preventDef?.();
          const ptCur = pxToPt(chart, Math.max(4, Math.min(rect.width - 68, clientX - rect.left)), curY);
          if (ptCur && ptCur.value != null) {
            const entryVal = info.pt1.value;
            const minDelta = Math.abs(entryVal) * 0.0004 || 0.0002;
            const delta = Math.max(Math.abs(ptCur.value - entryVal), minDelta);
            const tpVal = info.isLong ? entryVal + delta : entryVal - delta;
            const slVal = info.isLong ? entryVal - delta * 0.6 : entryVal + delta * 0.6;
            const endTs = ptCur.timestamp;
            const endIdx = ptCur.dataIndex;
            try {
              chart.overrideOverlay?.({
                id: info.overlayId,
                points: [
                  info.pt1,
                  { timestamp: endTs, dataIndex: endIdx, value: tpVal },
                  { timestamp: endTs, dataIndex: endIdx, value: slVal },
                ],
              });
              chart.adjustPaneViewport?.(false, true, true, true, true);
            } catch (_) {}
          }
        }
        return;
      }

      if (info.mode === 'resize_handle') {
        preventDef?.();
        const ov = chart.getOverlayById?.(info.overlayId);
        if (!ov || !Array.isArray(ov.points)) return;
        const ptCur = pxToPt(chart, curX, curY);
        if (!ptCur) return;

        const nextPoints = ov.points.map((p) => ({ ...p }));
        const { hit } = info;

        if (hit.type === 'rect_handle') {
          const { idxX, idxY } = hit.handle;
          if (idxX != null && nextPoints[idxX]) {
            if (ptCur.timestamp != null) nextPoints[idxX].timestamp = ptCur.timestamp;
            else delete nextPoints[idxX].timestamp;
            if (ptCur.dataIndex != null) nextPoints[idxX].dataIndex = ptCur.dataIndex;
          }
          if (idxY != null && nextPoints[idxY]) {
            nextPoints[idxY].value = ptCur.value;
          }
        } else if (hit.type === 'pos_handle') {
          const kind = hit.handle.kind;
          const applyX = (targetPt) => {
            if (!targetPt) return;
            if (ptCur.timestamp != null) targetPt.timestamp = ptCur.timestamp;
            else delete targetPt.timestamp;
            if (ptCur.dataIndex != null) targetPt.dataIndex = ptCur.dataIndex;
          };
          if (!nextPoints[2] && nextPoints[0] && nextPoints[1]) {
            nextPoints[2] = {
              ...(nextPoints[1].timestamp != null ? { timestamp: nextPoints[1].timestamp } : {}),
              dataIndex: nextPoints[1].dataIndex,
              value: nextPoints[0].value - (nextPoints[1].value - nextPoints[0].value) * 0.55,
            };
          }
          if (kind.startsWith('tp') && nextPoints[1]) {
            nextPoints[1].value = ptCur.value;
            if (kind === 'tp_right') {
              applyX(nextPoints[1]);
              applyX(nextPoints[2]);
            } else if (kind === 'tp_left') {
              applyX(nextPoints[0]);
            }
          } else if (kind.startsWith('sl') && nextPoints[2]) {
            nextPoints[2].value = ptCur.value;
            if (kind === 'sl_right') {
              applyX(nextPoints[1]);
              applyX(nextPoints[2]);
            } else if (kind === 'sl_left') {
              applyX(nextPoints[0]);
            }
          } else if (kind === 'entry_left' && nextPoints[0]) {
            nextPoints[0].value = ptCur.value;
            applyX(nextPoints[0]);
          } else if (kind === 'entry_left_x') {
            applyX(nextPoints[0]);
          } else if (kind === 'entry_right') {
            applyX(nextPoints[1]);
            applyX(nextPoints[2]);
          }
        } else if (hit.type === 'point_handle') {
          const idx = hit.pointIndex;
          if (nextPoints[idx]) {
            if (ov.name === 'horizontalRayLine') {
              nextPoints[0].value = ptCur.value;
              if (nextPoints[1]) nextPoints[1].value = ptCur.value;
              if (ptCur.timestamp != null) nextPoints[idx].timestamp = ptCur.timestamp;
              else delete nextPoints[idx].timestamp;
              if (ptCur.dataIndex != null) nextPoints[idx].dataIndex = ptCur.dataIndex;
            } else {
              const updatedPt = {
                ...nextPoints[idx],
                ...(ptCur.dataIndex != null ? { dataIndex: ptCur.dataIndex } : {}),
                value: ptCur.value,
              };
              if (ptCur.timestamp != null) updatedPt.timestamp = ptCur.timestamp;
              else delete updatedPt.timestamp;
              nextPoints[idx] = updatedPt;
            }
          }
        }

        try {
          chart.overrideOverlay?.({
            id: ov.id,
            points: nextPoints,
          });
          ov.points = nextPoints;
          chart.adjustPaneViewport?.(false, true, true, true, true);
        } catch (_) {}
      }
    };

    const handleEnd = (rawEvent) => {
      const chart = chartRef?.current;
      if (touchDragInfoRef.current) {
        const info = touchDragInfoRef.current;
        // L'outil Path continue jusqu'au double-clic ou Échap/Entrée : ne pas terminer sur mouseup
        if (info.mode === 'create_path') {
          return;
        }
        // Brush & Highlighter : s'arrêtent IMMÉDIATEMENT au relâchement du bouton gauche / doigt
        if (info.mode === 'freehand') {
          if (chart) {
            try {
              chart._lfxIsOverlayActive = false;
              chart.setScrollEnabled?.(true);
              chart.setZoomEnabled?.(true);
            } catch (_) {}
          }
          setHoverCursor(null);
          rawEvent?.stopPropagation?.();
          touchDragInfoRef.current = null;
          drawingOverlayIdRef.current = null;
          emitDrawingFinished();
          const ov = chart?.getOverlayById?.(info.overlayId);
          if (ov) {
            try {
              chart.overrideOverlay?.({ id: info.overlayId, points: [...info.points] });
              finalizeKLineDrawing(chart, ov);
            } catch (_) {}
            setSelectedOverlay(ov);
          }
          setTimeout(() => saveDrawings(), 60);
          return;
        }
        // Si clic rapide sans glisser sur un outil 2-points ou Position : passer en mode suivi jusqu'au 2e clic pour étirer !
        if ((info.mode === 'create_2pt' || info.mode === 'create_pos') && !info.hasDragged) {
          info.mode = info.mode === 'create_pos' ? 'create_pos_follow' : 'create_2pt_follow';
          rawEvent?.stopPropagation?.();
          return;
        }

        if (chart) {
          try {
            chart._lfxIsOverlayActive = false;
            chart.setScrollEnabled?.(true);
            chart.setZoomEnabled?.(true);
          } catch (_) {}
        }
        setHoverCursor(null);
        rawEvent?.stopPropagation?.();
        touchDragInfoRef.current = null;
        const ov = chart?.getOverlayById?.(info.overlayId);
        if (ov) {
          finalizeKLineDrawing(chart, ov);
          drawingOverlayIdRef.current = null;
          if (info.mode !== 'resize_handle') emitDrawingFinished();
          setSelectedOverlay(ov);
        }
        setTimeout(() => saveDrawings(), 60);
      } else {
        if (chart) {
          try {
            chart._lfxIsOverlayActive = false;
            chart.setScrollEnabled?.(true);
            chart.setZoomEnabled?.(true);
          } catch (_) {}
        }
        setHoverCursor(null);
      }
    };

    // Listeners tactiles en phase capture pour intercepter les poignées avant que KLineCharts ne déplace tout l'outil
    // Anti-rebond : ignorer les événements souris synthétiques générés par Android/iOS juste après un geste tactile
    let lastTouchTs = 0;

    const onTouchStart = (e) => {
      lastTouchTs = Date.now();
      if (e.touches.length === 1) {
        handleStart(e.touches[0].clientX, e.touches[0].clientY, e.target, true, e);
        if (chartRef?.current) {
          chartRef.current._lfxIsOverlayActive = Boolean(touchDragInfoRef.current || drawingOverlayIdRef.current);
        }
      } else if (e.touches.length > 1) {
        // Geste multi-doigts (zoom/pan) : annuler un éventuel drag d'outil en cours pour éviter les déplacements involontaires
        if (touchDragInfoRef.current && touchDragInfoRef.current.mode === 'edit_handle') {
          touchDragInfoRef.current = null;
          try {
            if (chartRef?.current) chartRef.current._lfxIsOverlayActive = false;
            chartRef?.current?.setScrollEnabled?.(true);
            chartRef?.current?.setZoomEnabled?.(true);
          } catch (_) {}
        }
      }
    };
    const onTouchMove = (e) => {
      lastTouchTs = Date.now();
      if (e.touches.length === 1 && touchDragInfoRef.current) {
        if (chartRef?.current) chartRef.current._lfxIsOverlayActive = true;
        handleMove(e.touches[0].clientX, e.touches[0].clientY, () => {
          e.preventDefault();
          e.stopPropagation();
        });
      }
    };
    const onTouchEnd = (e) => {
      lastTouchTs = Date.now();
      handleEnd(e);
    };

    const onMouseDown = (e) => {
      if (Date.now() - lastTouchTs < 750) return;
      if (e.button === 0) {
        handleStart(e.clientX, e.clientY, e.target, false, e);
        if (chartRef?.current) {
          chartRef.current._lfxIsOverlayActive = Boolean(touchDragInfoRef.current || drawingOverlayIdRef.current);
        }
      }
    };
    const onMouseMove = (e) => {
      if (Date.now() - lastTouchTs < 750) return;
      handleMove(e.clientX, e.clientY, () => {
        e.preventDefault();
        e.stopPropagation();
      });
    };
    const onMouseUp = (e) => {
      if (Date.now() - lastTouchTs < 750) return;
      handleEnd(e);
    };

    const onDblClick = (e) => {
      if (touchDragInfoRef.current?.mode === 'create_path') {
        e.preventDefault();
        e.stopPropagation();
        finishPathDrawing(chartRef?.current, touchDragInfoRef.current);
      }
    };

    container.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
    container.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    container.addEventListener('touchend', onTouchEnd, { capture: true, passive: true });
    container.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: true });
    container.addEventListener('mousedown', onMouseDown, { capture: true });
    container.addEventListener('dblclick', onDblClick, { capture: true });
    window.addEventListener('mousemove', onMouseMove, { capture: true });
    window.addEventListener('mouseup', onMouseUp, { capture: true });

    return () => {
      container.removeEventListener('touchstart', onTouchStart, { capture: true });
      container.removeEventListener('touchmove', onTouchMove, { capture: true });
      container.removeEventListener('touchend', onTouchEnd, { capture: true });
      container.removeEventListener('touchcancel', onTouchEnd, { capture: true });
      container.removeEventListener('mousedown', onMouseDown, { capture: true });
      container.removeEventListener('dblclick', onDblClick, { capture: true });
      window.removeEventListener('mousemove', onMouseMove, { capture: true });
      window.removeEventListener('mouseup', onMouseUp, { capture: true });
    };
  }, [containerRef, chartRef, saveDrawings, options?.alertsManager]);

  const applyDrawingSnapshot = useCallback((jsonStr) => {
    const chart = chartRef?.current;
    if (!chart) return;
    isApplyingHistoryRef.current = true;
    try {
      const dataList = chart.getDataList?.() || [];
      const barStepMs = computeMedianBarStepMs(dataList);
      activeOverlayIdsRef.current.clear();
      chart.removeOverlay({ groupId: 'draw' });
      setActiveSelectedOverlayId(null);
      setSelectedOverlay(null);
      const list = jsonStr ? JSON.parse(jsonStr) : [];
      if (Array.isArray(list)) {
        list.forEach((item) => {
          if (!item.name || !Array.isArray(item.points) || !item.points.length) return;
          const cleanPoints = item.points.map((pt) => resolveRestoredPoint(pt, dataList, barStepMs));
          const clonedStyles = item.styles && typeof item.styles === 'object' && Object.keys(item.styles).length > 0
            ? JSON.parse(JSON.stringify(item.styles))
            : undefined;
          const clonedExt = item.extendData != null
            ? JSON.parse(JSON.stringify(item.extendData))
            : undefined;
          const id = chart.createOverlay({
            id: item.id,
            name: item.name,
            groupId: 'draw',
            points: cleanPoints,
            ...(clonedStyles ? { styles: clonedStyles } : {}),
            ...(clonedExt !== undefined ? { extendData: clonedExt } : {}),
            lock: Boolean(item.lock),
            visible: item.visible !== false,
            onSelected: ({ overlay }) => { setSelectedOverlay(overlay); return true; },
            onDeselected: () => { setSelectedOverlay(null); return true; },
            onClick: ({ overlay, x, y }) => {
              if (x != null && y != null) overlay._clickPixel = { x, y };
              setSelectedOverlay(overlay);
              return true;
            },
            onPressedMoveStart: () => {
              try {
                chart._lfxIsOverlayActive = true;
                chart.setScrollEnabled?.(false);
              } catch (_) {}
              return false;
            },
            onPressedMoveEnd: () => {
              try {
                chart._lfxIsOverlayActive = false;
                chart.setScrollEnabled?.(true);
              } catch (_) {}
              setTimeout(() => saveDrawings(), 60);
              return true;
            },
            onDoubleClick: ({ overlay, x, y }) => {
              if (x != null && y != null) overlay._clickPixel = { x, y };
              overlay._editTrigger = Date.now();
              setSelectedOverlay(overlay);
              setEditTick((t) => t + 1);
              return true;
            },
            onRightClick: ({ overlay }) => { setSelectedOverlay(overlay); return true; },
          });
          if (id) {
            const restoredOv = chart.getOverlayById?.(id);
            if (restoredOv) finalizeOverlayInstance(chart, restoredOv);
            activeOverlayIdsRef.current.add(id);
          }
        });
      }
      localStorage.setItem(getStorageKey(), jsonStr || '[]');
    } catch (_) {}
    isApplyingHistoryRef.current = false;
  }, [chartRef, deleteOverlay, getStorageKey, saveDrawings]);

  const undoDrawing = useCallback(() => {
    if (historyIndexRef.current <= 0) return false;
    historyIndexRef.current -= 1;
    applyDrawingSnapshot(historyStackRef.current[historyIndexRef.current]);
    setHistoryState({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < historyStackRef.current.length - 1,
    });
    return true;
  }, [applyDrawingSnapshot]);

  const redoDrawing = useCallback(() => {
    if (historyIndexRef.current >= historyStackRef.current.length - 1) return false;
    historyIndexRef.current += 1;
    applyDrawingSnapshot(historyStackRef.current[historyIndexRef.current]);
    setHistoryState({
      canUndo: historyIndexRef.current > 0,
      canRedo: historyIndexRef.current < historyStackRef.current.length - 1,
    });
    return true;
  }, [applyDrawingSnapshot]);

  const setDrawingsLocked = useCallback((locked) => {
    setDrawingsLockedState(locked);
    const chart = chartRef?.current;
    if (!chart) return;
    activeOverlayIdsRef.current.forEach((id) => {
      try {
        chart.overrideOverlay?.({ id, lock: locked });
      } catch (_) {}
    });
  }, [chartRef]);

  const setDrawingsVisible = useCallback((visible) => {
    setDrawingsHiddenState(!visible);
    const chart = chartRef?.current;
    if (!chart) return;
    activeOverlayIdsRef.current.forEach((id) => {
      try {
        chart.overrideOverlay?.({ id, visible });
      } catch (_) {}
    });
  }, [chartRef]);

  const listDrawings = useCallback(() => {
    const chart = chartRef?.current;
    if (!chart) return [];
    const items = [];
    activeOverlayIdsRef.current.forEach((id) => {
      try {
        const ov = chart.getOverlayById?.(id);
        if (ov) items.push(ov);
      } catch (_) {}
    });
    return items;
  }, [chartRef]);

  const pasteCopiedOverlay = useCallback((targetPoint = null) => {
    const chart = chartRef?.current;
    if (!chart) return false;
    try {
      const raw = localStorage.getItem('lfx_clipboard_overlay_v1');
      if (!raw) return false;
      const payload = JSON.parse(raw);
      if (!payload?.name || !Array.isArray(payload.points) || !payload.points.length) return false;

      const basePt = payload.points[0];
      const dVal = (targetPoint?.value != null && basePt?.value != null) ? (Number(targetPoint.value) - Number(basePt.value)) : 0;
      const dTs = (targetPoint?.timestamp != null && basePt?.timestamp != null) ? (Number(targetPoint.timestamp) - Number(basePt.timestamp)) : 0;
      const dIdx = (targetPoint?.dataIndex != null && basePt?.dataIndex != null) ? (Number(targetPoint.dataIndex) - Number(basePt.dataIndex)) : 0;

      const shiftedPoints = payload.points.map((pt) => {
        const next = { ...pt };
        if (next.value != null && Number.isFinite(dVal)) next.value = Number(next.value) + dVal;
        if (next.timestamp != null && Number.isFinite(dTs) && dTs !== 0) next.timestamp = Number(next.timestamp) + dTs;
        if (next.dataIndex != null && Number.isFinite(dIdx) && dIdx !== 0) next.dataIndex = Number(next.dataIndex) + dIdx;
        return next;
      });

      const id = createDrawing(payload.name, {
        points: shiftedPoints,
        styles: payload.styles ? JSON.parse(JSON.stringify(payload.styles)) : undefined,
        extendData: payload.extendData ? JSON.parse(JSON.stringify(payload.extendData)) : undefined,
      });
      if (id) {
        drawingOverlayIdRef.current = null;
        const pastedOv = chart.getOverlayById?.(id);
        if (pastedOv) {
          if (typeof pastedOv.forceComplete === 'function') {
            try { pastedOv.forceComplete(); } catch (_) {}
          }
          setActiveSelectedOverlayId(id);
          setSelectedOverlay(pastedOv);
        }
        setTimeout(() => saveDrawings(), 50);
        return true;
      }
    } catch (_) {}
    return false;
  }, [chartRef, createDrawing, saveDrawings]);

  useEffect(() => {
    setDrawingCount(activeOverlayIdsRef.current.size);
  }, [historyState, selectedOverlay]);

  return {
    selectedOverlay,
    setSelectedOverlay,
    deleteOverlay,
    deleteSelected,
    deleteAllDrawings,
    createDrawing,
    cancelPendingDrawing,
    saveDrawings,
    restoreDrawings,
    undoDrawing,
    redoDrawing,
    listDrawings,
    pasteCopiedOverlay,
    canUndo: historyState.canUndo,
    canRedo: historyState.canRedo,
    magnetMode,
    setMagnetMode,
    keepDrawing,
    setKeepDrawing,
    eraserMode,
    setEraserMode,
    drawingsLocked,
    setDrawingsLocked,
    drawingsHidden,
    setDrawingsVisible,
    drawingCount: activeOverlayIdsRef.current.size,
  };
}

// Zone d'écriture de texte directe sur la zone cliquée du graphique (pour l'outil Texte / Annotation)
export function TextAnnotationModal({
  open,
  onClose,
  onCancelEmpty,
  currentText = '',
  currentAlign = 'left',
  currentVAlign = 'middle',
  currentBold = true,
  currentItalic = false,
  currentFontSize = 18,
  currentColor = '#3b82f6',
  anchorClientPos = null,
  onApply,
  onLiveChange,
  isEn = false
}) {
  const [text, setText] = useState(currentText);
  const [align, setAlign] = useState(currentAlign || 'left');
  const [vAlign, setVAlign] = useState(currentVAlign || 'middle');
  const [bold, setBold] = useState(currentBold !== false);
  const [italic, setItalic] = useState(Boolean(currentItalic));
  const [selectedColor, setSelectedColor] = useState(currentColor || '#3b82f6');
  const [fontSize, setFontSize] = useState(currentFontSize || 18);
  const textareaRef = useRef(null);
  const openedAtRef = useRef(0);

  useEffect(() => {
    if (open) {
      openedAtRef.current = Date.now();
      setText(currentText || '');
      setAlign(currentAlign || 'left');
      setVAlign(currentVAlign || 'middle');
      setBold(currentBold !== false);
      setItalic(Boolean(currentItalic));
      setSelectedColor(currentColor || '#3b82f6');
      setFontSize(currentFontSize || 18);
      const focusInput = () => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const len = textareaRef.current.value?.length || 0;
          try { textareaRef.current.setSelectionRange(len, len); } catch (_) {}
        }
      };
      focusInput();
      const t1 = setTimeout(focusInput, 40);
      const t2 = setTimeout(focusInput, 150);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [open]);

  if (!open) return null;

  const colors = [
    { label: 'Noir', value: '#000000' },
    { label: 'Blanc', value: '#ffffff' },
    { label: 'Bleu', value: '#3b82f6' },
    { label: 'Vert', value: '#22c55e' },
    { label: 'Rouge', value: '#ef4444' },
    { label: 'Orange', value: '#f97316' },
    { label: 'Jaune', value: '#eab308' },
    { label: 'Violet', value: '#a855f7' },
  ];

  const emitLive = (nextText, nextColor, nextSize, nextAlign, nextVAlign, nextBold, nextItalic) => {
    onLiveChange?.({
      text: nextText,
      color: nextColor,
      textColor: nextColor,
      fontSize: nextSize,
      align: nextAlign,
      vAlign: nextVAlign,
      bold: nextBold,
      italic: nextItalic,
    });
  };

  const handleConfirm = () => {
    const clean = text.trim();
    if (!clean) {
      onCancelEmpty?.();
      onClose();
      return;
    }
    onApply({
      text: clean,
      color: selectedColor,
      textColor: selectedColor,
      fontSize,
      align,
      vAlign,
      bold,
      italic,
    });
    onClose();
  };

  const handleCancel = () => {
    if (!text.trim()) {
      onCancelEmpty?.();
    }
    onClose();
  };

  let boxStyle = {};
  if (anchorClientPos && typeof window !== 'undefined' && anchorClientPos.x != null && anchorClientPos.y != null) {
    const vw = window.innerWidth || 360;
    const vh = window.innerHeight || 640;
    const boxWidth = Math.min(320, vw - 16);
    const boxHeight = 205;
    const left = Math.min(Math.max(8, anchorClientPos.x - 20), vw - boxWidth - 8);
    const top = Math.min(Math.max(52, anchorClientPos.y + 10), vh - boxHeight - 12);
    boxStyle = {
      position: 'fixed',
      left: `${left}px`,
      top: `${top}px`,
      width: `${boxWidth}px`,
    };
  }

  return (
    <div
      data-text-editor-box
      className={anchorClientPos ? 'fixed inset-0 z-[120]' : 'fixed inset-0 z-[120] flex items-center justify-center p-3'}
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          if (Date.now() - openedAtRef.current < 350) return;
          handleConfirm();
        }
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) {
          if (Date.now() - openedAtRef.current < 350) return;
          handleConfirm();
        }
      }}
    >
      <div
        style={boxStyle}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-[320px] max-w-[calc(100vw-16px)] rounded-xl border-2 border-primary/70 bg-slate-950/95 p-2.5 shadow-2xl text-white backdrop-blur-md animate-in fade-in zoom-in-95 duration-100"
      >
        <textarea
          ref={textareaRef}
          rows={2}
          value={text}
          onChange={(e) => {
            const val = e.target.value;
            setText(val);
            emitLive(val, selectedColor, fontSize, align, vAlign, bold, italic);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleConfirm();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              handleCancel();
            }
          }}
          placeholder={isEn ? 'Write your text here...' : 'Écrivez votre texte directement ici...'}
          style={{
            textAlign: align,
            fontWeight: bold ? 'bold' : 'normal',
            fontStyle: italic ? 'italic' : 'normal',
          }}
          className="w-full rounded-lg border border-white/20 bg-slate-900/90 px-2.5 py-1.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary resize-none"
          autoFocus
        />

        <div className="mt-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-1.5">
            {/* Couleur + Taille + B + I façon TradingView */}
            <div className="flex items-center gap-1">
              <label
                className="h-7 w-7 rounded-md border border-white/30 flex items-center justify-center cursor-pointer relative overflow-hidden shrink-0"
                style={{ backgroundColor: selectedColor }}
                title={isEn ? 'Text Color' : 'Couleur du texte'}
              >
                <input
                  type="color"
                  value={selectedColor.startsWith('#') && selectedColor.length === 7 ? selectedColor : '#3b82f6'}
                  onChange={(e) => {
                    setSelectedColor(e.target.value);
                    emitLive(text, e.target.value, fontSize, align, vAlign, bold, italic);
                  }}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </label>

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const s = Math.max(6, Number(fontSize) - 2);
                    setFontSize(s);
                    emitLive(text, selectedColor, s, align, vAlign, bold, italic);
                  }}
                  className="h-7 w-6 rounded-l-md border border-white/20 bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 flex items-center justify-center"
                  title={isEn ? 'Decrease text size' : 'Diminuer la taille du texte'}
                >
                  −
                </button>
                <select
                  value={fontSize}
                  onChange={(e) => {
                    const s = Number(e.target.value);
                    setFontSize(s);
                    emitLive(text, selectedColor, s, align, vAlign, bold, italic);
                  }}
                  className="h-7 border-y border-white/20 bg-slate-900 px-1 text-xs text-white focus:outline-none"
                >
                  {[6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40].map((s) => (
                    <option key={s} value={s}>{s}px</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const s = Math.min(48, Number(fontSize) + 2);
                    setFontSize(s);
                    emitLive(text, selectedColor, s, align, vAlign, bold, italic);
                  }}
                  className="h-7 w-6 rounded-r-md border border-white/20 bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 flex items-center justify-center"
                  title={isEn ? 'Increase text size' : 'Augmenter la taille du texte'}
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !bold;
                  setBold(next);
                  emitLive(text, selectedColor, fontSize, align, vAlign, next, italic);
                }}
                className={`h-7 w-7 rounded-md border text-xs font-bold flex items-center justify-center transition-colors ${bold ? 'bg-primary border-primary text-white' : 'bg-slate-900 border-white/20 text-slate-300 hover:text-white'}`}
                title="Bold (B)"
              >
                B
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !italic;
                  setItalic(next);
                  emitLive(text, selectedColor, fontSize, align, vAlign, bold, next);
                }}
                className={`h-7 w-7 rounded-md border text-xs italic font-serif flex items-center justify-center transition-colors ${italic ? 'bg-primary border-primary text-white' : 'bg-slate-900 border-white/20 text-slate-300 hover:text-white'}`}
                title="Italic (I)"
              >
                I
              </button>
            </div>

            {/* Alignement Gauche / Centre / Droite */}
            <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded-md border border-white/15">
              <button
                type="button"
                onClick={() => {
                  setAlign('left');
                  emitLive(text, selectedColor, fontSize, 'left', vAlign, bold, italic);
                }}
                className={`p-1 rounded text-xs transition-colors ${align === 'left' ? 'bg-primary text-white font-bold' : 'text-slate-400 hover:text-white'}`}
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlign('center');
                  emitLive(text, selectedColor, fontSize, 'center', vAlign, bold, italic);
                }}
                className={`p-1 rounded text-xs transition-colors ${align === 'center' ? 'bg-primary text-white font-bold' : 'text-slate-400 hover:text-white'}`}
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlign('right');
                  emitLive(text, selectedColor, fontSize, 'right', vAlign, bold, italic);
                }}
                className={`p-1 rounded text-xs transition-colors ${align === 'right' ? 'bg-primary text-white font-bold' : 'text-slate-400 hover:text-white'}`}
              >
                <AlignRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
            <div className="flex items-center gap-1">
              {colors.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => {
                    setSelectedColor(c.value);
                    emitLive(text, c.value, fontSize, align, vAlign, bold, italic);
                  }}
                  className={`h-4 w-4 rounded-full border transition-transform ${selectedColor === c.value ? 'ring-2 ring-primary scale-110 border-white' : 'border-white/30'}`}
                  style={{ backgroundColor: c.value }}
                  title={c.label}
                />
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleCancel}
                className="px-2 py-1 rounded-md text-[11px] text-slate-300 hover:bg-slate-800"
              >
                {isEn ? 'Cancel' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-primary text-white hover:bg-primary/90 flex items-center gap-1"
              >
                <span>Ok</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Fenêtre de paramètres d'outil façon TradingView (Style | Text | Coordinates | Visibility)
export function TradingViewToolSettingsModal({
  open,
  initialTab = 'text',
  overlay,
  toolLabel,
  lineColor,
  lineSize,
  lineStyle,
  onUpdateStyle,
  onUpdateText,
  onUpdatePoints,
  onClose,
  isEn = false,
}) {
  const [activeTab, setActiveTab] = useState(initialTab || 'text');
  const ext = typeof overlay?.extendData === 'string' ? { text: overlay.extendData } : (overlay?.extendData || {});

  const [text, setText] = useState(ext.text || '');
  const [textColor, setTextColor] = useState(ext.textColor || ext.color || lineColor || '#000000');
  const [fontSize, setFontSize] = useState(Number(ext.fontSize) || 14);
  const [toolScale, setToolScale] = useState(Number(ext.toolScale) || 1);
  const [bold, setBold] = useState(ext.bold !== false);
  const [italic, setItalic] = useState(Boolean(ext.italic));
  const [vAlign, setVAlign] = useState(ext.vAlign || ext.verticalAlign || 'middle');
  const [hAlign, setHAlign] = useState(ext.align || ext.hAlign || 'center');
  const [showColorPalette, setShowColorPalette] = useState(false);
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);

  // Coordonnées de prix
  const [coordPrices, setCoordPrices] = useState(() =>
    Array.isArray(overlay?.points) ? overlay.points.map((pt) => pt?.value ?? '') : []
  );

  // Visibilité par unités de temps
  const [visibility, setVisibility] = useState({
    minutes: true,
    hours: true,
    days: true,
    weeks: true,
    months: true,
  });

  // Sauvegarde de l'état initial pour le bouton Cancel (Annuler)
  const snapshotRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (open && overlay) {
      setActiveTab(initialTab || 'text');
      const curExt = typeof overlay.extendData === 'string' ? { text: overlay.extendData } : (overlay.extendData || {});
      const initText = curExt.text || '';
      const initTextColor = curExt.textColor || curExt.color || lineColor || '#3b82f6';
      const initSize = Number(curExt.fontSize) || 14;
      const initScale = Number(curExt.toolScale) || 1;
      const initBold = curExt.bold !== false;
      const initItalic = Boolean(curExt.italic);
      const initVAlign = curExt.vAlign || curExt.verticalAlign || 'middle';
      const initHAlign = curExt.align || curExt.hAlign || 'center';

      setText(initText);
      setTextColor(initTextColor);
      setFontSize(initSize);
      setToolScale(initScale);
      setBold(initBold);
      setItalic(initItalic);
      setVAlign(initVAlign);
      setHAlign(initHAlign);
      setCoordPrices(Array.isArray(overlay.points) ? overlay.points.map((pt) => pt?.value ?? '') : []);

      snapshotRef.current = {
        text: initText,
        textColor: initTextColor,
        fontSize: initSize,
        toolScale: initScale,
        bold: initBold,
        italic: initItalic,
        vAlign: initVAlign,
        align: initHAlign,
        lineColor,
        lineSize,
        lineStyle,
      };

      if ((initialTab || 'text') === 'text') {
        setTimeout(() => {
          textareaRef.current?.focus();
        }, 50);
      }
    }
  }, [open, overlay?.id, initialTab]);

  if (!open || !overlay) return null;

  const pushLiveText = (next) => {
    onUpdateText?.({
      text: next.text ?? text,
      color: next.textColor ?? textColor,
      textColor: next.textColor ?? textColor,
      fontSize: next.fontSize ?? fontSize,
      toolScale: next.toolScale ?? toolScale,
      bold: next.bold ?? bold,
      italic: next.italic ?? italic,
      vAlign: next.vAlign ?? vAlign,
      align: next.hAlign ?? hAlign,
    }, false);
  };

  const handleCancel = () => {
    if (snapshotRef.current) {
      const s = snapshotRef.current;
      onUpdateText?.({
        text: s.text,
        color: s.textColor,
        textColor: s.textColor,
        fontSize: s.fontSize,
        toolScale: s.toolScale,
        bold: s.bold,
        italic: s.italic,
        vAlign: s.vAlign,
        align: s.align,
      }, true);
      onUpdateStyle?.(s.lineColor, s.lineSize, s.lineStyle);
    }
    onClose();
  };

  const handleOk = () => {
    onUpdateText?.({
      text: text.trim(),
      color: textColor,
      textColor,
      fontSize,
      toolScale,
      bold,
      italic,
      vAlign,
      align: hAlign,
    }, true);
    onClose();
  };

  const quickTextColors = [
    '#000000',
    '#ffffff',
    '#3b82f6',
    '#22c55e',
    '#ef4444',
    '#f97316',
    '#eab308',
    '#a855f7',
    '#06b6d4',
    '#64748b',
  ];

  return (
    <div
      data-text-editor-box
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/40 p-3 animate-in fade-in duration-100"
      onMouseDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) handleOk();
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
      }}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[390px] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* En-tête façon TradingView : Nom de l'outil + crayon ✎ + bouton X */}
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {toolLabel}
            </h3>
            <button
              type="button"
              onClick={() => {
                setActiveTab('text');
                setTimeout(() => textareaRef.current?.focus(), 40);
              }}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
              title={isEn ? 'Edit text' : 'Écrire un texte'}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
                <path d="m15 5 4 4"/>
              </svg>
            </button>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Onglets : Style | Text | Coordinates | Visibility */}
        <div className="flex items-center gap-5 px-5 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          {[
            { id: 'style', label: 'Style' },
            { id: 'text', label: 'Text' },
            { id: 'coordinates', label: isEn ? 'Coordinates' : 'Coordinates' },
            { id: 'visibility', label: isEn ? 'Visibility' : 'Visibility' },
          ].map((tab) => {
            const isAct = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-2.5 transition-colors cursor-pointer ${
                  isAct
                    ? 'text-slate-900 dark:text-white font-bold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
                {isAct && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full bg-slate-900 dark:bg-white" />
                )}
              </button>
            );
          })}
        </div>

        {/* Contenu de l'onglet actif */}
        <div className="p-5 space-y-4">
          {activeTab === 'text' && (
            <>
              {/* Ligne 1 : Couleur | Taille (18 v) | B | I */}
              <div className="flex items-center gap-2.5 relative">
                {/* Bouton carré de couleur avec palette rapide + pipette */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowColorPalette((v) => !v)}
                    className="h-9 w-9 rounded-lg border border-slate-300 dark:border-slate-700 p-1 flex items-center justify-center bg-white dark:bg-slate-800 shadow-xs cursor-pointer"
                    title={isEn ? 'Text color' : 'Couleur du texte'}
                  >
                    <span
                      className="w-full h-full rounded-sm border border-black/15"
                      style={{ backgroundColor: textColor }}
                    />
                  </button>
                  {showColorPalette && (
                    <div className="absolute left-0 top-11 z-30 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl flex items-center gap-1.5 flex-wrap w-56">
                      {quickTextColors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setTextColor(c);
                            setShowColorPalette(false);
                            pushLiveText({ textColor: c });
                          }}
                          className={`h-6 w-6 rounded-md border transition-transform hover:scale-110 ${
                            textColor === c ? 'ring-2 ring-primary border-white' : 'border-slate-300 dark:border-slate-600'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                      <label
                        className="h-6 w-6 rounded-md border border-slate-300 dark:border-slate-600 flex items-center justify-center cursor-pointer relative overflow-hidden"
                        title={isEn ? 'Custom color' : 'Couleur personnalisée'}
                      >
                        <Palette className="h-3.5 w-3.5 text-slate-500" />
                        <input
                          type="color"
                          value={textColor.startsWith('#') && textColor.length === 7 ? textColor : '#3b82f6'}
                          onChange={(e) => {
                            setTextColor(e.target.value);
                            pushLiveText({ textColor: e.target.value });
                          }}
                          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Sélecteur de taille de police avec boutons - et + */}
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => {
                      const nextSize = Math.max(6, Number(fontSize) - 2);
                      setFontSize(nextSize);
                      pushLiveText({ fontSize: nextSize });
                    }}
                    className="h-9 w-8 rounded-l-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    title={isEn ? 'Decrease text size' : 'Diminuer la taille du texte'}
                  >
                    −
                  </button>
                  <select
                    value={fontSize}
                    onChange={(e) => {
                      const nextSize = Number(e.target.value);
                      setFontSize(nextSize);
                      pushLiveText({ fontSize: nextSize });
                    }}
                    className="h-9 w-20 border-y border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-sm font-medium text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                  >
                    {[6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40].map((sz) => (
                      <option key={sz} value={sz}>{sz} px</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSize = Math.min(48, Number(fontSize) + 2);
                      setFontSize(nextSize);
                      pushLiveText({ fontSize: nextSize });
                    }}
                    className="h-9 w-8 rounded-r-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    title={isEn ? 'Increase text size' : 'Augmenter la taille du texte'}
                  >
                    +
                  </button>
                </div>

                {/* Bouton Gras (B) */}
                <button
                  type="button"
                  onClick={() => {
                    const nextBold = !bold;
                    setBold(nextBold);
                    pushLiveText({ bold: nextBold });
                  }}
                  className={`h-9 w-9 rounded-lg border text-base font-bold flex items-center justify-center transition-colors cursor-pointer ${
                    bold
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                  }`}
                  title={isEn ? 'Bold' : 'Gras'}
                >
                  B
                </button>

                {/* Bouton Italique (I) */}
                <button
                  type="button"
                  onClick={() => {
                    const nextItalic = !italic;
                    setItalic(nextItalic);
                    pushLiveText({ italic: nextItalic });
                  }}
                  className={`h-9 w-9 rounded-lg border text-base italic font-serif flex items-center justify-center transition-colors cursor-pointer ${
                    italic
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700'
                  }`}
                  title={isEn ? 'Italic' : 'Italique'}
                >
                  I
                </button>
              </div>

              {/* Zone de texte multi-lignes façon TradingView */}
              <div>
                <textarea
                  ref={textareaRef}
                  rows={4}
                  value={text}
                  onChange={(e) => {
                    const val = e.target.value;
                    setText(val);
                    pushLiveText({ text: val });
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleOk();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      handleCancel();
                    }
                  }}
                  placeholder={isEn ? 'Enter text...' : 'Écrivez votre texte ici (ex: BOS, CHoCH, OB...)...'}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/90 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              {/* Ligne Text alignment : [Top / Middle / Bottom] [Left / Center / Right] */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Text alignment
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={vAlign}
                    onChange={(e) => {
                      const nextV = e.target.value;
                      setVAlign(nextV);
                      pushLiveText({ vAlign: nextV });
                    }}
                    className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="top">Top</option>
                    <option value="middle">Middle</option>
                    <option value="bottom">Bottom</option>
                  </select>

                  <select
                    value={hAlign}
                    onChange={(e) => {
                      const nextH = e.target.value;
                      setHAlign(nextH);
                      pushLiveText({ hAlign: nextH });
                    }}
                    className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {activeTab === 'style' && (
            <div className="space-y-4">
              {/* Couleur du tracé */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  <span>{isEn ? 'Line / Tool Color' : 'Couleur de l’outil'}</span>
                  <span className="font-mono uppercase text-slate-900 dark:text-white">{lineColor}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    '#3b82f6',
                    '#22c55e',
                    '#ef4444',
                    '#f97316',
                    '#eab308',
                    '#a855f7',
                    '#06b6d4',
                    '#ec4899',
                    '#000000',
                    '#ffffff',
                    '#64748b',
                  ].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => onUpdateStyle?.(c, lineSize, lineStyle)}
                      className={`h-6 w-6 rounded-md border transition-transform cursor-pointer hover:scale-110 ${
                        lineColor === c ? 'ring-2 ring-blue-500 scale-110' : 'border-slate-300 dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <label className="h-6 w-6 rounded-md border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer relative overflow-hidden">
                    <Palette className="h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="color"
                      value={lineColor?.startsWith('#') && lineColor.length === 7 ? lineColor : '#3b82f6'}
                      onChange={(e) => onUpdateStyle?.(e.target.value, lineSize, lineStyle)}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    />
                  </label>
                </div>
              </div>

              {/* Épaisseur */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  <span>{isEn ? 'Thickness' : 'Épaisseur'}</span>
                  <span className="text-slate-900 dark:text-white">{lineSize} px</span>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {[0.5, 1, 1.5, 2, 3, 4].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateStyle?.(lineColor, w, lineStyle)}
                      className={`h-8 rounded-lg border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                        lineSize === w
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-bold'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="w-5 rounded-full bg-current" style={{ height: `${Math.max(1, w)}px` }} />
                      <span className="text-[10px] leading-none">{w}px</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Taille de l'outil & du texte (Mobile & PC) */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  <span>{isEn ? 'Tool & Text Scale' : "Taille de l'outil & du texte"}</span>
                  <span className="text-slate-900 dark:text-white font-bold">{Math.round(toolScale * 100)}% ({fontSize}px)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextScale = Math.max(0.5, Number((toolScale - 0.15).toFixed(2)));
                      const nextFont = Math.max(6, Math.round(fontSize - 2));
                      setToolScale(nextScale);
                      setFontSize(nextFont);
                      pushLiveText({ toolScale: nextScale, fontSize: nextFont });
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                    title={isEn ? 'Shrink tool & text' : "Diminuer la taille de l'outil et du texte"}
                  >
                    −
                  </button>
                  <div className="grid grid-cols-5 gap-1 flex-1">
                    {[
                      { label: '50%', scale: 0.5, font: 9 },
                      { label: '75%', scale: 0.75, font: 11 },
                      { label: '100%', scale: 1, font: 14 },
                      { label: '125%', scale: 1.25, font: 18 },
                      { label: '150%', scale: 1.5, font: 22 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setToolScale(preset.scale);
                          setFontSize(preset.font);
                          pushLiveText({ toolScale: preset.scale, fontSize: preset.font });
                        }}
                        className={`h-8 rounded-lg border text-[11px] font-semibold flex items-center justify-center cursor-pointer transition-colors ${
                          Math.abs(toolScale - preset.scale) < 0.08
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextScale = Math.min(2, Number((toolScale + 0.15).toFixed(2)));
                      const nextFont = Math.min(48, Math.round(fontSize + 2));
                      setToolScale(nextScale);
                      setFontSize(nextFont);
                      pushLiveText({ toolScale: nextScale, fontSize: nextFont });
                    }}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                    title={isEn ? 'Enlarge tool & text' : "Augmenter la taille de l'outil et du texte"}
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Style de ligne */}
              <div>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  {isEn ? 'Line Style' : 'Type de ligne'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateStyle?.(lineColor, lineSize, 'solid')}
                    className={`h-9 px-3 rounded-lg border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      lineStyle === 'solid'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-bold'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="w-6 h-[2px] bg-current inline-block" />
                    <span className="text-xs">{isEn ? 'Solid' : 'Continu'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateStyle?.(lineColor, lineSize, 'dashed')}
                    className={`h-9 px-3 rounded-lg border flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                      lineStyle === 'dashed'
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-bold'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="w-6 h-[2px] border-b-2 border-dashed border-current inline-block" />
                    <span className="text-xs">{isEn ? 'Dashed' : 'Pointillé'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'coordinates' && (
            <div className="space-y-3">
              {coordPrices.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune coordonnée modifiable pour cet outil.</p>
              ) : (
                coordPrices.map((val, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      #{idx + 1} (Price)
                    </span>
                    <input
                      type="number"
                      step="any"
                      value={val}
                      onChange={(e) => {
                        const next = [...coordPrices];
                        next[idx] = e.target.value;
                        setCoordPrices(next);
                        const num = parseFloat(e.target.value);
                        if (!isNaN(num)) {
                          onUpdatePoints?.(idx, num);
                        }
                      }}
                      className="h-9 w-44 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'visibility' && (
            <div className="space-y-2.5 text-sm">
              {[
                { key: 'minutes', label: 'Minutes' },
                { key: 'hours', label: isEn ? 'Hours' : 'Heures (H1, H4)' },
                { key: 'days', label: isEn ? 'Days' : 'Jours (D1)' },
                { key: 'weeks', label: isEn ? 'Weeks' : 'Semaines (W1)' },
                { key: 'months', label: isEn ? 'Months' : 'Mois (MN)' },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibility[item.key]}
                    onChange={(e) => setVisibility({ ...visibility, [item.key]: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 accent-slate-900 dark:accent-white"
                  />
                  <span className="text-slate-700 dark:text-slate-200">{item.label}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* Pied de modale façon TradingView : [Template v] à gauche, [Cancel] [Ok] à droite */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTemplateMenu((v) => !v)}
              className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              <span>Template</span>
              <span className="text-[10px]">⌄</span>
            </button>
            {showTemplateMenu && (
              <div className="absolute bottom-11 left-0 z-30 w-44 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setVAlign('middle');
                    setHAlign('center');
                    setFontSize(18);
                    pushLiveText({ vAlign: 'middle', hAlign: 'center', fontSize: 18 });
                    setShowTemplateMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Middle + Center (Défaut)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVAlign('top');
                    setHAlign('center');
                    pushLiveText({ vAlign: 'top', hAlign: 'center' });
                    setShowTemplateMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Top + Center (Au-dessus)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    pushLiveText({ text: '' });
                    setShowTemplateMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 text-red-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {isEn ? 'Clear text' : 'Effacer le texte'}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCancel}
              className="h-9 px-4 rounded-lg border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleOk}
              className="h-9 px-5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-sm font-bold text-white dark:text-slate-900 transition-colors cursor-pointer"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SelectedOverlayBar({ overlay, onDelete, onDeselect, chartRef, onUpdateStyle, onCreateLimitOrder, onAddAlert, className = '' }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [tvModalOpen, setTvModalOpen] = useState(false);
  const [tvModalTab, setTvModalTab] = useState('text');
  const [inlineTextModalOpen, setInlineTextModalOpen] = useState(() =>
    Boolean(overlay?.name === 'text' && (!overlay?.extendData?.text || overlay?.extendData?.isNew || overlay?._editTrigger))
  );
  const selectedBarRef = useRef(null);
  const { handleProps: selectedHandleProps, wrapperProps: selectedWrapperProps } = useDraggableToolbar(selectedBarRef);

  // Style local pour l'édition et la synchronisation immédiate (lit ligne ou polygone/rect)
  const currentLineStyle = overlay?.styles?.line || {};
  const currentPolyStyle = overlay?.styles?.polygon || overlay?.styles?.rect || {};
  const [color, setColor] = useState(currentPolyStyle.borderColor || currentLineStyle.color || '#3b82f6');
  const [size, setSize] = useState(currentPolyStyle.borderSize || currentLineStyle.size || 2);
  const [dashStyle, setDashStyle] = useState(currentPolyStyle.borderStyle || currentLineStyle.style || 'solid');

  useEffect(() => {
    if (!overlay) return;
    const sLine = overlay?.styles?.line || {};
    const sPoly = overlay?.styles?.polygon || overlay?.styles?.rect || {};
    const c = sPoly.borderColor || sLine.color;
    if (c) setColor(c);
    const sz = sPoly.borderSize || sLine.size;
    if (sz) setSize(sz);
    const st = sPoly.borderStyle || sLine.style;
    if (st) setDashStyle(st);

    // Si l'utilisateur clique avec l'outil Texte sur l'écran -> ouvrir la zone d'écriture directe à l'endroit cliqué
    if (overlay.name === 'text' && (!overlay.extendData?.text || overlay.extendData?.isNew || overlay._editTrigger)) {
      setInlineTextModalOpen(true);
    } else if (overlay.name !== 'text' && overlay._editTrigger) {
      // Double-clic sur un outil d'analyse (Trendline, Rectangle, etc.) -> ouvrir la modale TradingView sur l'onglet Text
      overlay._editTrigger = null;
      setTvModalTab('text');
      setTvModalOpen(true);
    }
  }, [overlay?.id, overlay?._editTrigger]);

  if (!overlay) return null;
  if (overlay.name === 'positionLong' || overlay.name === 'positionShort') {
    return (
      <PositionToolbar
        overlay={overlay}
        chartRef={chartRef}
        onDelete={onDelete}
        onDeselect={onDeselect}
        onCreateLimitOrder={onCreateLimitOrder}
        onAddAlert={onAddAlert}
      />
    );
  }
  if (overlay.name === 'fibonacciLine') {
    return (
      <FibToolbar
        overlay={overlay}
        chartRef={chartRef}
        onDelete={onDelete}
        onDeselect={onDeselect}
        onAddAlert={onAddAlert}
      />
    );
  }
  if (overlay.name === 'rect') {
    return (
      <RectToolbar
        overlay={overlay}
        chartRef={chartRef}
        onDelete={onDelete}
        onDeselect={onDeselect}
        onAddAlert={onAddAlert}
      />
    );
  }
  const LINE_OVERLAYS = new Set([
    'segment', 'rayLine', 'infoLine', 'extendedLine',
    'horizontalStraightLine', 'horizontalRayLine', 'verticalStraightLine',
    'crossLine', 'parallelStraightLine', 'priceLine', 'arrow', 'arrowMarker',
    'pitchfork', 'path',
  ]);
  if (LINE_OVERLAYS.has(overlay.name)) {
    return (
      <LineToolbar
        overlay={overlay}
        chartRef={chartRef}
        onDelete={onDelete}
        onDeselect={onDeselect}
        onAddAlert={onAddAlert}
      />
    );
  }
  const label = getToolLabel(overlay.name);

  const applyOverlayStyle = (newColor, newSize, newDashStyle) => {
    setColor(newColor);
    setSize(newSize);
    setDashStyle(newDashStyle);

    const chart = chartRef?.current;
    if (!chart || !overlay?.id) return;
    const dashedValue = newDashStyle === 'dashed' ? [6, 4] : undefined;
    const fillColor = hexToRgba(newColor, 0.18);
    try {
      chart.overrideOverlay({
        id: overlay.id,
        styles: {
          line: {
            color: newColor,
            size: newSize,
            style: newDashStyle,
            dashedValue,
          },
          polygon: {
            color: fillColor,
            borderColor: newColor,
            borderSize: newSize,
            borderStyle: newDashStyle,
            borderDashedValue: dashedValue,
          },
          rect: {
            color: fillColor,
            borderColor: newColor,
            borderSize: newSize,
            borderStyle: newDashStyle,
            borderDashedValue: dashedValue,
          },
          circle: {
            color: fillColor,
            borderColor: newColor,
            borderSize: newSize,
            borderStyle: newDashStyle,
            borderDashedValue: dashedValue,
          },
          arc: {
            color: newColor,
            size: newSize,
          },
          text: {
            color: newColor,
            borderColor: newColor,
          },
        },
      });
      if (overlay.styles) {
        overlay.styles.line = { ...(overlay.styles.line || {}), color: newColor, size: newSize, style: newDashStyle, dashedValue };
        overlay.styles.polygon = { ...(overlay.styles.polygon || {}), color: fillColor, borderColor: newColor, borderSize: newSize, borderStyle: newDashStyle, borderDashedValue: dashedValue };
        overlay.styles.rect = { ...(overlay.styles.rect || {}), color: fillColor, borderColor: newColor, borderSize: newSize, borderStyle: newDashStyle, borderDashedValue: dashedValue };
      }
      chart.adjustPaneViewport?.(false, true, true, true, true);
      chart._lfxSaveDrawings?.();
      onUpdateStyle?.({ color: newColor, size: newSize, style: newDashStyle });
    } catch (e) {
      console.warn('overrideOverlay error:', e);
    }
  };

  const handleFinishDrawing = () => {
    if (typeof overlay?.forceComplete === 'function') {
      try {
        overlay.forceComplete();
      } catch (_) {}
    }
  };

  const updateOverlayTextData = ({ text: newText, color: newColor, textColor: newTextColor, fontSize: newSize, toolScale: newToolScale, align: newAlign, vAlign: newVAlign, bold: newBold, italic: newItalic }, finalize = false) => {
    const chart = chartRef?.current;
    if (!chart || !overlay?.id) return;
    try {
      const resolvedTextColor = newTextColor || newColor || color || '#3b82f6';
      const prevExt = typeof overlay.extendData === 'object' ? overlay.extendData : {};
      const resolvedFontSize = Number(newSize) || Number(prevExt.fontSize) || 14;
      const resolvedToolScale = Number(newToolScale) || Number(prevExt.toolScale) || 1;
      const ext = {
        ...prevExt,
        text: newText !== undefined ? newText : (prevExt.text || ''),
        color: resolvedTextColor,
        textColor: resolvedTextColor,
        fontSize: resolvedFontSize,
        toolScale: resolvedToolScale,
        align: newAlign || prevExt.align || 'center',
        vAlign: newVAlign || prevExt.vAlign || 'middle',
        bold: newBold !== undefined ? newBold !== false : (prevExt.bold !== false),
        italic: newItalic !== undefined ? Boolean(newItalic) : Boolean(prevExt.italic),
        isNew: !finalize,
      };
      chart.overrideOverlay({
        id: overlay.id,
        extendData: ext,
        styles: {
          ...(overlay.styles || {}),
          text: {
            ...(overlay.styles?.text || {}),
            color: resolvedTextColor,
            borderColor: resolvedTextColor,
            size: resolvedFontSize,
          },
        },
      });
      overlay.extendData = ext;
      if (finalize) {
        overlay._editTrigger = null;
        chart._lfxSaveDrawings?.();
      }
      chart.adjustPaneViewport?.(false, true, true, true, true);
    } catch (e) {
      console.warn('handleApplyText error:', e);
    }
  };

  const handleQuickResize = (deltaScale, deltaFont, deltaLine) => {
    const prevExt = typeof overlay?.extendData === 'object' ? overlay.extendData : {};
    const curScale = Number(prevExt.toolScale) || 1;
    const curFont = Number(prevExt.fontSize) || 14;
    const nextScale = Math.min(2, Math.max(0.45, Number((curScale + deltaScale).toFixed(2))));
    const nextFont = Math.min(48, Math.max(6, Math.round(curFont + deltaFont)));
    const nextLineSize = Math.min(5, Math.max(0.5, Number(((Number(size) || 2) + deltaLine).toFixed(1))));

    updateOverlayTextData(
      {
        text: prevExt.text ?? (typeof overlay?.extendData === 'string' ? overlay.extendData : ''),
        color: prevExt.textColor || prevExt.color || color,
        textColor: prevExt.textColor || prevExt.color || color,
        fontSize: nextFont,
        toolScale: nextScale,
        align: prevExt.align || 'center',
        vAlign: prevExt.vAlign || 'middle',
        bold: prevExt.bold !== false,
        italic: Boolean(prevExt.italic),
      },
      true
    );
    applyOverlayStyle(color, nextLineSize, dashStyle);
  };

  const handleUpdatePointPrice = (pointIdx, newPrice) => {
    const chart = chartRef?.current;
    if (!chart || !overlay?.id || !Array.isArray(overlay.points)) return;
    try {
      const nextPoints = overlay.points.map((pt, i) => (i === pointIdx ? { ...pt, value: newPrice } : pt));
      chart.overrideOverlay({
        id: overlay.id,
        points: nextPoints,
      });
      overlay.points = nextPoints;
      chart.adjustPaneViewport?.(false, true, true, true, true);
      chart._lfxSaveDrawings?.();
    } catch (_) {}
  };

  const handleApplyText = (payload) => updateOverlayTextData(payload, true);
  const handleLiveTextChange = (payload) => updateOverlayTextData(payload, false);

  if (overlay.name === 'text' || overlay.name === 'stickerIcon') {
    const inlineEditor = overlay.name === 'text' ? (
      <TextAnnotationModal
        open={inlineTextModalOpen}
        onClose={() => setInlineTextModalOpen(false)}
        onCancelEmpty={() => onDelete?.(overlay)}
        currentText={typeof overlay.extendData === 'string' ? overlay.extendData : (overlay.extendData?.text || '')}
        currentAlign={overlay.extendData?.align || 'left'}
        currentVAlign={overlay.extendData?.vAlign || 'middle'}
        currentBold={overlay.extendData?.bold !== false}
        currentItalic={Boolean(overlay.extendData?.italic)}
        currentFontSize={overlay.extendData?.fontSize || 14}
        currentColor={overlay.extendData?.textColor || overlay.extendData?.color || overlay.styles?.text?.borderColor || color}
        anchorClientPos={overlay._clientPixel || null}
        onApply={handleApplyText}
        onLiveChange={handleLiveTextChange}
        isEn={isEn}
      />
    ) : null;
    return (
      <TextToolbar
        overlay={overlay}
        chartRef={chartRef}
        onDelete={onDelete}
        onDeselect={onDeselect}
        inlineEditorNode={inlineEditor}
      />
    );
  }

  const isDrawing = isOverlayDrawing(overlay);

  return (
    <div
      ref={selectedBarRef}
      {...selectedWrapperProps}
      className={`pointer-events-auto absolute top-2 left-1/2 z-40 flex flex-col items-center max-w-[calc(100vw-48px)] select-none ${className}`}
    >
      {/* Barre flottante façon TradingView (déplaçable à la souris ou au doigt) */}
      <div className="flex items-center gap-1.5 sm:gap-2 px-2 py-1.5 rounded-full bg-card/95 border border-primary/50 shadow-2xl backdrop-blur-md cursor-grab active:cursor-grabbing overflow-x-auto no-scrollbar max-w-full animate-in fade-in slide-in-from-top-2 duration-150">
        <button
          type="button"
          {...selectedHandleProps}
          className="flex items-center justify-center h-7 w-7 text-muted-foreground/75 hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
          title={isEn ? 'Move toolbar' : 'Déplacer la barre'}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="h-2 w-2 rounded-full bg-primary animate-pulse shrink-0" />
          <span className="text-xs font-semibold text-foreground max-w-[120px] sm:max-w-[200px] truncate">
            {label}
          </span>
        </div>

        {/* Pastille de couleur rapide */}
        <button
          type="button"
          onClick={() => {
            setTvModalTab('style');
            setTvModalOpen(true);
          }}
          className="h-3.5 w-3.5 rounded-full border border-white/40 shadow-xs shrink-0 cursor-pointer hover:scale-110 transition-transform"
          style={{ backgroundColor: color }}
          title={isEn ? `Color: ${color}` : `Couleur: ${color}`}
        />

        <div className="h-3.5 w-px bg-border mx-0.5" />

        {/* Bouton Terminer le tracé (si en cours de dessin) */}
        {isDrawing && (
          <Button
            size="sm"
            variant="outline"
            className="h-6 px-2 text-[11px] gap-1 text-emerald-400 border-emerald-500/50 hover:bg-emerald-500/10 cursor-pointer"
            onClick={handleFinishDrawing}
            title={isEn ? "Finish drawing (or double-click)" : "Terminer la trajectoire (ou double-clic)"}
          >
            <Check className="h-3 w-3" />
            <span>{isEn ? "Finish" : "Terminer"}</span>
          </Button>
        )}

        {/* Bouton Texte (T+) : ouvre l'onglet Text des paramètres TradingView pour les outils, ou la saisie directe pour Texte */}
        <Button
          size="sm"
          variant={overlay.name === 'text' ? 'default' : 'ghost'}
          className={`h-6 px-2 text-xs gap-1.5 cursor-pointer ${overlay.name === 'text' ? 'bg-primary text-primary-foreground font-bold shadow-sm' : 'hover:bg-muted text-muted-foreground hover:text-foreground'}`}
          onClick={() => {
            if (overlay.name === 'text') {
              setInlineTextModalOpen(true);
            } else {
              setTvModalTab('text');
              setTvModalOpen(true);
            }
          }}
          title={isEn ? "Add or edit text on this tool (TradingView style)" : "Écrire ou paramétrer le texte sur cet outil (Style TradingView)"}
        >
          <Type className="h-3.5 w-3.5" />
          <span>{overlay.extendData?.text ? (isEn ? "Text" : "Texte") : (isEn ? "+ Text" : "+ Texte")}</span>
        </Button>

        {/* Boutons rapides − / + pour diminuer ou agrandir la taille du texte et de l'outil sur Mobile & PC */}
        <div className="flex items-center rounded-md border border-border/70 bg-muted/40 overflow-hidden shrink-0">
          <button
            type="button"
            onClick={() => handleQuickResize(-0.15, -2, -0.5)}
            className="h-6 px-1.5 text-[11px] font-bold text-foreground hover:bg-muted active:bg-primary/20 transition-colors cursor-pointer"
            title={isEn ? 'Decrease tool & text size' : "Diminuer la taille du texte et de l'outil"}
          >
            A−
          </button>
          <span className="h-3.5 w-px bg-border/70" />
          <button
            type="button"
            onClick={() => handleQuickResize(0.15, 2, 0.5)}
            className="h-6 px-1.5 text-[11px] font-bold text-foreground hover:bg-muted active:bg-primary/20 transition-colors cursor-pointer"
            title={isEn ? 'Increase tool & text size' : "Augmenter la taille du texte et de l'outil"}
          >
            A+
          </button>
        </div>

        {/* Bouton Engrenage (Paramètres complets TradingView : Style | Text | Coordinates | Visibility) */}
        <Button
          size="sm"
          variant="ghost"
          className={`h-6 w-6 p-0 hover:bg-muted cursor-pointer transition-colors ${tvModalOpen ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
          onClick={() => {
            setTvModalTab('style');
            setTvModalOpen(true);
          }}
          title={isEn ? "Settings (Style, Text, Coordinates, Visibility)" : "Paramètres (Style, Texte, Coordonnées, Visibilité)"}
        >
          <Settings className="h-3.5 w-3.5" />
        </Button>

        {/* Bouton Supprimer */}
        <Button
          size="sm"
          variant="destructive"
          className="h-6 px-2.5 text-xs gap-1 shadow-xs hover:bg-destructive/90 cursor-pointer"
          onClick={() => onDelete?.(overlay)}
          title={isEn ? "Delete this tool (or Del / Backspace)" : "Supprimer cet outil (ou touche Suppr / Backspace)"}
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>{isEn ? "Delete" : "Supprimer"}</span>
        </Button>

        {/* Bouton Désélectionner */}
        <button
          type="button"
          onClick={onDeselect}
          className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          title={isEn ? "Deselect" : "Désélectionner"}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Zone de saisie directe sur le graphique (pour l'outil Texte / Annotation) */}
      <TextAnnotationModal
        open={inlineTextModalOpen}
        onClose={() => setInlineTextModalOpen(false)}
        onCancelEmpty={() => {
          if (overlay.name === 'text') {
            onDelete?.(overlay);
          }
        }}
        currentText={typeof overlay.extendData === 'string' ? overlay.extendData : (overlay.extendData?.text || '')}
        currentAlign={overlay.extendData?.align || 'left'}
        currentVAlign={overlay.extendData?.vAlign || 'middle'}
        currentBold={overlay.extendData?.bold !== false}
        currentItalic={Boolean(overlay.extendData?.italic)}
        currentFontSize={overlay.extendData?.fontSize || 18}
        currentColor={overlay.extendData?.textColor || overlay.extendData?.color || overlay.styles?.text?.borderColor || color}
        anchorClientPos={overlay._clientPixel || null}
        onApply={handleApplyText}
        onLiveChange={handleLiveTextChange}
        isEn={isEn}
      />

      {/* Modale complète TradingView (Style | Text | Coordinates | Visibility) */}
      <TradingViewToolSettingsModal
        open={tvModalOpen}
        initialTab={tvModalTab}
        overlay={overlay}
        toolLabel={label}
        lineColor={color}
        lineSize={size}
        lineStyle={dashStyle}
        onUpdateStyle={applyOverlayStyle}
        onUpdateText={updateOverlayTextData}
        onUpdatePoints={handleUpdatePointPrice}
        onClose={() => setTvModalOpen(false)}
        isEn={isEn}
      />
    </div>
  );
}

// Menu « Outils » : tous les outils de dessin regroupés avec gestionnaire de suppression
export function DrawToolsMenu({ chartRef, overlayManager }) {
  const [open, setOpen] = React.useState(false);

  const handleSelectTool = (name) => {
    const chart = chartRef.current;
    if (!chart) return;
    const extra = {};
    if (name === 'text') {
      extra.extendData = { isNew: true, text: '' };
    }
    if (overlayManager?.createDrawing) {
      overlayManager.createDrawing(name, extra);
    } else {
      chart.createOverlay({
        name,
        groupId: 'draw',
        ...extra,
        onSelected: ({ overlay }) => {
          overlayManager?.setSelectedOverlay?.(overlay);
          return true;
        },
        onClick: ({ overlay }) => {
          overlayManager?.setSelectedOverlay?.(overlay);
          return true;
        },
        onDoubleClick: ({ overlay }) => {
          overlayManager?.setSelectedOverlay?.(overlay);
          return true;
        },
        onRightClick: ({ overlay }) => {
          overlayManager?.setSelectedOverlay?.(overlay);
          return true;
        },
      });
    }
    setOpen(false);
  };

  const { language } = useLanguageStore();
  const isEn = language === 'en';

  // Groupes d'outils
  const groups = [
    { key: 'Lignes', label: isEn ? 'Lines' : 'Lignes' },
    { key: 'Formes', label: isEn ? 'Shapes' : 'Formes' },
    { key: 'Positions', label: isEn ? 'Positions & R:R' : 'Positions' },
    { key: 'Flèches', label: isEn ? 'Arrows' : 'Flèches' },
    { key: 'Elliott & Dessin', label: isEn ? 'Elliott & Freehand' : 'Elliott & Dessin' }
  ];

  const getToolDisplayName = (name, fallback) => {
    if (!isEn) return fallback;
    const enLabels = {
      segment: 'Trendline',
      path: 'Trajectory / Path (TradingView)',
      horizontalRayLine: 'Horizontal Ray',
      rayLine: 'Ray Line',
      horizontalStraightLine: 'Horizontal Line',
      verticalStraightLine: 'Vertical Line',
      priceLine: 'Price Line',
      priceAlertLine: 'Price Alert (TradingView)',
      parallelStraightLine: 'Parallel Channel',
      rect: 'Rectangle / Zone',
      fibonacciLine: 'Fibonacci Retracement',
      gannBox: 'Gann Box',
      positionLong: 'Long Position (Buy / R:R)',
      positionShort: 'Short Position (Sell / R:R)',
      arrow: 'Arrow',
      arrowMarker: 'Arrow Marker',
      arrowUp: 'Up Arrow (▲)',
      arrowDown: 'Down Arrow (▼)',
      elliottImpulse: 'Elliott Wave (1-2-3-4-5)',
      elliottCorrection: 'Elliott Correction (A-B-C)',
      brush: 'Brush (Freehand)',
      text: 'Text / Note',
    };
    return enLabels[name] || fallback;
  };

  return (
    <Dropdown
      open={open}
      setOpen={setOpen}
      width="w-64"
      trigger={
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1" onClick={() => setOpen((o) => !o)}>
          <Pencil className="h-3.5 w-3.5" /> <span className="hidden xs:inline">{isEn ? 'Tools' : 'Outils'}</span> <ChevronDown className="h-3 w-3" />
        </Button>
      }
    >
      <div className="p-1 max-h-80 overflow-y-auto">
        {overlayManager?.selectedOverlay && (
          <>
            <div className="p-1.5 mb-1 rounded bg-destructive/10 border border-destructive/20 flex items-center justify-between">
              <span className="text-[11px] font-medium text-destructive truncate pr-1">
                {getToolLabel(overlayManager.selectedOverlay.name)}
              </span>
              <button
                className="px-2 py-0.5 rounded bg-destructive text-destructive-foreground text-[11px] font-semibold flex items-center gap-1 hover:bg-destructive/90"
                onClick={() => {
                  overlayManager.deleteSelected();
                  setOpen(false);
                }}
              >
                <Trash2 className="h-3 w-3" /> {isEn ? 'Delete' : 'Supprimer'}
              </button>
            </div>
            <div className="border-t my-1" />
          </>
        )}
        {groups.map((grp) => {
          const tools = DRAW_TOOLS.filter((t) => t.group === grp.key);
          if (!tools.length) return null;
          return (
            <div key={grp.key} className="mb-1">
              <p className="px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{grp.label}</p>
              {tools.map(({ name, label, Icon }) => (
                <button
                  key={name}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted text-left"
                  onClick={() => handleSelectTool(name)}
                >
                  <Icon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">{getToolDisplayName(name, label)}</span>
                </button>
              ))}
            </div>
          );
        })}
        <div className="border-t my-1" />
        <button
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-destructive hover:bg-muted font-medium"
          onClick={() => {
            if (overlayManager?.deleteAllDrawings) {
              overlayManager.deleteAllDrawings();
            } else {
              chartRef.current?.removeOverlay({ groupId: 'draw' });
            }
            setOpen(false);
          }}
        >
          <Eraser className="h-3.5 w-3.5" /> {isEn ? 'Clear all drawings' : 'Effacer tous les dessins'}
        </button>
      </div>
    </Dropdown>
  );
}

// ---- Gestion du compte à rebours de clôture de bougie ----

export function getTimeframeSeconds(tf) {
  if (!tf) return 60;
  const upper = String(tf).trim().toUpperCase();
  if (upper === 'M1' || upper === '1M') return 60;
  if (upper === 'M5' || upper === '5M') return 300;
  if (upper === 'M15' || upper === '15M') return 900;
  if (upper === 'M30' || upper === '30M') return 1800;
  if (upper === 'H1' || upper === '1H') return 3600;
  if (upper === 'H2' || upper === '2H') return 7200;
  if (upper === 'H4' || upper === '4H') return 14400;
  if (upper === 'H6' || upper === '6H') return 21600;
  if (upper === 'H8' || upper === '8H') return 28800;
  if (upper === 'D1' || upper === '1D') return 86400;
  if (upper === 'W1' || upper === '1W') return 604800;
  if (upper === 'MN' || upper === '1MTH' || upper === '1MO') return 2592000;
  if (upper === '3M' || upper === '3MO' || upper === '3MTH') return 7776000;
  const num = parseInt(tf, 10);
  if (!isNaN(num) && num > 0) return num * 60;
  return 3600;
}

export function calculateCandleRemaining(timeframe, referenceTime = null) {
  const nowMs = referenceTime != null
    ? (typeof referenceTime === 'number' ? (referenceTime > 1e11 ? referenceTime : referenceTime * 1000) : new Date(referenceTime).getTime())
    : Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const durSec = getTimeframeSeconds(timeframe);
  const remSec = durSec - (nowSec % durSec);
  return Math.max(0, remSec);
}

export function formatCountdown(totalSec) {
  if (totalSec == null || totalSec <= 0) return '00:00';
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (d > 0) {
    return `${d}j ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function useCandleCountdown(timeframe, referenceTime = null) {
  const [remaining, setRemaining] = useState(() => calculateCandleRemaining(timeframe, referenceTime));

  useEffect(() => {
    setRemaining(calculateCandleRemaining(timeframe, referenceTime));
    if (referenceTime != null) return;

    const interval = setInterval(() => {
      setRemaining(calculateCandleRemaining(timeframe));
    }, 1000);
    return () => clearInterval(interval);
  }, [timeframe, referenceTime]);

  return {
    remainingSeconds: remaining,
    formatted: formatCountdown(remaining),
  };
}

export function CandleCountdownBadge({ timeframe, referenceTime = null, className = '' }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const { formatted, remainingSeconds } = useCandleCountdown(timeframe, referenceTime);
  const isUrgent = remainingSeconds <= 30;

  return (
    <div
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-mono border bg-background/90 shadow-2xs backdrop-blur-xs select-none ${
        isUrgent ? 'border-red-500/60 text-red-500 animate-pulse' : 'border-border/80 text-foreground'
      } ${className}`}
      title={isEn ? `Time remaining before candle close (${timeframe})` : `Temps restant avant la clôture de la bougie (${timeframe})`}
    >
      <Clock className="h-3 w-3 text-primary shrink-0" />
      <span className="text-[10px] uppercase font-semibold text-muted-foreground hidden sm:inline">{isEn ? 'Close:' : 'Clôture :'}</span>
      <span className="tabular-nums font-bold tracking-tight">{formatted}</span>
    </div>
  );
}

// Menu « Indicateurs » : activation/désactivation par cases cochables.
export function IndicatorsMenu({ chartRef, active, setActive, panesRef }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [open, setOpen] = React.useState(false);

  const getIndicatorDisplayName = (name) => {
    if (!isEn) return INDICATOR_LABELS[name] || name;
    const en = {
      MA: 'Moving Average (MA)',
      EMA: 'Exponential Moving Average (EMA)',
      BOLL: 'Bollinger Bands (BOLL)',
      ICT_KZ: 'ICT Kill Zones (Sessions)',
      RSI: 'RSI (Relative Strength Index)',
      MACD: 'MACD',
      KDJ: 'KDJ Oscillator',
    };
    return en[name] || INDICATOR_LABELS[name] || name;
  };

  const toggle = (name) => {
    const chart = chartRef.current;
    if (!chart) return;
    const isMain = MAIN_INDICATORS.includes(name);
    setActive((prev) => {
      const on = !prev[name];
      if (on) {
        const paneId = isMain
          ? (chart.createIndicator(name, true, { id: 'candle_pane' }), 'candle_pane')
          : chart.createIndicator(name);
        panesRef.current[name] = paneId;
      } else {
        chart.removeIndicator(panesRef.current[name], name);
        delete panesRef.current[name];
      }
      return { ...prev, [name]: on };
    });
  };
  const count = Object.values(active).filter(Boolean).length;
  const Row = ({ name }) => (
    <button
      className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-xs hover:bg-muted"
      onClick={() => toggle(name)}
    >
      <span className="truncate pr-1">{getIndicatorDisplayName(name)}</span>
      <span className={`h-3.5 w-3.5 rounded-sm border shrink-0 ${active[name] ? 'bg-primary border-primary' : 'border-muted-foreground/40'}`} />
    </button>
  );
  return (
    <Dropdown
      open={open}
      setOpen={setOpen}
      width="w-56"
      trigger={
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs gap-1" onClick={() => setOpen((o) => !o)}>
          <FunctionSquare className="h-3.5 w-3.5" /> <span className="hidden xs:inline">{isEn ? 'Indicators' : 'Indicateurs'}</span>{count ? ` (${count})` : ''} <ChevronDown className="h-3 w-3" />
        </Button>
      }
    >
      <div className="p-1">
        <p className="px-2 py-1 text-[10px] uppercase font-semibold text-muted-foreground">{isEn ? 'On price' : 'Sur le prix'}</p>
        {MAIN_INDICATORS.map((n) => <Row key={n} name={n} />)}
        <p className="px-2 py-1 text-[10px] uppercase font-semibold text-muted-foreground border-t mt-1 pt-1">{isEn ? 'Sub-chart' : 'Sous-graphique'}</p>
        {SUB_INDICATORS.map((n) => <Row key={n} name={n} />)}
      </div>
    </Dropdown>
  );
}

// Sélecteur de marché (paires par catégorie) + unité de temps, dans l'entête du graphique.
const CATEGORY_LABELS = { forex: 'Forex', metal: 'Métaux', indice: 'Indices', crypto: 'Crypto', synthetic: 'Synthétiques' };

export function MarketPicker({ symbols, timeframes, symbol, timeframe, onSelectSymbol, onSelectTimeframe }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [open, setOpen] = React.useState(false);
  const [cat, setCat] = React.useState(null);
  const current = (symbols || []).find((s) => s.symbol === symbol);
  const categories = React.useMemo(() => {
    const out = [];
    for (const s of symbols || []) {
      const c = s.category || 'forex';
      if (!out.includes(c)) out.push(c);
    }
    return out;
  }, [symbols]);
  const activeCat = cat || current?.category || categories[0];
  const catLabels = {
    forex: 'Forex',
    metal: isEn ? 'Metals' : 'Métaux',
    indice: 'Indices',
    crypto: 'Crypto',
    synthetic: isEn ? 'Synthetics' : 'Synthétiques',
  };
  return (
    <Dropdown
      open={open}
      setOpen={setOpen}
      width="w-72"
      trigger={
        <button
          className="pointer-events-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-muted/70"
          onClick={() => setOpen((o) => !o)}
          title={isEn ? "Change market / timeframe" : "Changer de marché / unité de temps"}
        >
          <span className="text-xs font-semibold text-primary">{current?.name || symbol}</span>
          <span className="text-xs font-semibold">{timeframe}</span>
          <ChevronDown className="h-3 w-3 text-muted-foreground" />
        </button>
      }
    >
      <div className="p-2 space-y-2">
        {/* Onglets catégories */}
        <div className="flex flex-wrap gap-1">
          {categories.map((c) => (
            <Button
              key={c} size="sm" variant={activeCat === c ? 'default' : 'ghost'}
              className="h-6 px-2 text-xs" onClick={() => setCat(c)}
            >
              {catLabels[c] || c}
            </Button>
          ))}
        </div>
        {/* Paires de la catégorie */}
        <div className="max-h-52 overflow-y-auto">
          {(symbols || []).filter((s) => (s.category || 'forex') === activeCat).map((s) => (
            <button
              key={s.symbol}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted ${s.symbol === symbol ? 'bg-muted font-medium' : ''}`}
              onClick={() => { onSelectSymbol(s.symbol); setOpen(false); }}
            >
              {s.name}
              {s.symbol === symbol && <span className="text-primary text-xs">●</span>}
            </button>
          ))}
        </div>
        {/* Unités de temps */}
        <div className="border-t pt-2">
          <p className="px-1 pb-1 text-[11px] uppercase text-muted-foreground">{isEn ? 'Timeframe' : 'Unité de temps'}</p>
          <div className="flex flex-wrap gap-1">
            {(timeframes || []).map((t) => (
              <Button
                key={t.key} size="sm" variant={timeframe === t.key ? 'default' : 'outline'}
                className="h-6 px-2 text-xs"
                onClick={() => { onSelectTimeframe(t.key); setOpen(false); }}
              >
                {t.key}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Dropdown>
  );
}

// Logo de marque fixé dans le coin inférieur gauche (au-dessus de l'axe des temps),
// sans fond blanc (transparent directement sur le graphique comme TradingView).
export function ChartWatermark({ bgColor: bgColorProp, compact = false } = {}) {
  const [liveBg, setLiveBg] = React.useState(() => bgColorProp || getStoredChartStyles()?.bgColor || '#ffffff');

  React.useEffect(() => {
    if (bgColorProp) setLiveBg(bgColorProp);
  }, [bgColorProp]);

  React.useEffect(() => {
    const onStylesUpdated = (e) => {
      if (e?.detail?.bgColor) setLiveBg(e.detail.bgColor);
    };
    window.addEventListener('lfx-chart-styles-updated', onStylesUpdated);
    return () => window.removeEventListener('lfx-chart-styles-updated', onStylesUpdated);
  }, []);

  const isDarkBg = colorBrightness(liveBg, 255) < 140;
  const logoSrc = isDarkBg ? '/chart-logo-dark.png' : '/chart-logo.png';

  const handleImgError = (e) => {
    if (!e.target.dataset.fallbackApplied) {
      e.target.dataset.fallbackApplied = '1';
      e.target.src = '/logo.png';
    }
  };

  return (
    <div
      data-chart-watermark
      className={`absolute pointer-events-none z-20 select-none opacity-90 ${
        compact ? 'bottom-6 left-2' : 'bottom-7 sm:bottom-8 left-2.5 sm:left-4'
      }`}
    >
      <img
        src={logoSrc}
        alt="LiveFX"
        className={
          compact
            ? 'h-[18px] w-[78px] object-fill'
            : 'h-[24px] w-[104px] sm:h-[28px] sm:w-[122px] md:h-[32px] md:w-[140px] lg:h-[36px] lg:w-[158px] object-fill'
        }
        onError={handleImgError}
      />
    </div>
  );
}

// ---- Redimensionnement vertical et horizontal fluide façon MT4 / MT5 & TradingView ----

// Étire ou compresse l'axe des prix Y avec un facteur multiplicateur
export function zoomPriceY(chart, factor = 1.15) {
  if (!chart) return;
  try {
    const pane = chart.getDrawPaneById?.('candle_pane');
    const yAxis = pane?.getAxisComponent?.();
    if (!yAxis) return;
    const range = yAxis.getRange?.();
    if (!range || !range.range) return;

    const newRange = Math.max(range.range * factor, range.range * 0.02);
    const difRange = (newRange - range.range) / 2;
    const newFrom = range.from - difRange;
    const newTo = range.to + difRange;
    const newRealFrom = yAxis.convertToRealValue(newFrom);
    const newRealTo = yAxis.convertToRealValue(newTo);

    yAxis.setRange({
      from: newFrom,
      to: newTo,
      range: newRange,
      realFrom: newRealFrom,
      realTo: newRealTo,
      realRange: newRealTo - newRealFrom,
    });
    chart.adjustPaneViewport?.(false, true, true, true);
  } catch (err) {
    console.warn('zoomPriceY error:', err);
  }
}

// Réinitialise l'axe des prix Y à l'échelle automatique
export function resetPriceY(chart) {
  if (!chart) return;
  try {
    const pane = chart.getDrawPaneById?.('candle_pane');
    const yAxis = pane?.getAxisComponent?.();
    if (!yAxis) return;
    yAxis.setAutoCalcTickFlag?.(true);
    chart.adjustPaneViewport?.(false, true, true, true);
  } catch (err) {
    console.warn('resetPriceY error:', err);
  }
}

// Attache des écouteurs Pointer / Touch / Wheel sur le conteneur de l'axe des prix Y
// pour un étirement vertical fluide, fiable et instantané sur tous les appareils (PC, mobile, tactile)
export function setupYAxisDrag(chart) {
  if (!chart) return () => {};

  let cleanupListeners = () => {};

  const initDrag = () => {
    try {
      const yAxisDom = chart.getDom?.('candle_pane', 'yAxis');
      const mainDom = chart.getDom?.('candle_pane', 'main');
      const xAxisDom = chart.getDom?.('x_axis', 'main') || chart.getDom?.('candle_pane', 'xAxis');
      if (!yAxisDom && !mainDom) return;

      const cleanups = [];

      if (xAxisDom) {
        xAxisDom.style.touchAction = 'none';
      }

      if (yAxisDom) {
        yAxisDom.style.touchAction = 'none';
        yAxisDom.style.cursor = 'ns-resize';
        yAxisDom.style.userSelect = 'none';
        yAxisDom.style.webkitUserSelect = 'none';

        let isDragging = false;
        let startY = 0;
        let initialRange = null;

        const onPointerDown = (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          const pane = chart.getDrawPaneById?.('candle_pane');
          const yAxis = pane?.getAxisComponent?.();
          if (!yAxis) return;

          const currentRange = yAxis.getRange?.();
          if (!currentRange || !currentRange.range) return;

          isDragging = true;
          startY = e.clientY;
          initialRange = { ...currentRange };
          yAxis.setAutoCalcTickFlag?.(false);

          e.preventDefault();
          e.stopPropagation();

          try {
            e.target?.setPointerCapture?.(e.pointerId);
          } catch (_) {}

          const onPointerMove = (ev) => {
            if (!isDragging || !initialRange) return;
            ev.preventDefault();
            ev.stopPropagation();

            const deltaY = ev.clientY - startY;
            const scale = Math.exp(deltaY * 0.005);
            const newRange = Math.max(initialRange.range * scale, initialRange.range * 0.02);
            const difRange = (newRange - initialRange.range) / 2;
            const newFrom = initialRange.from - difRange;
            const newTo = initialRange.to + difRange;
            const newRealFrom = yAxis.convertToRealValue(newFrom);
            const newRealTo = yAxis.convertToRealValue(newTo);

            yAxis.setAutoCalcTickFlag?.(false);
            yAxis.setRange({
              from: newFrom,
              to: newTo,
              range: newRange,
              realFrom: newRealFrom,
              realTo: newRealTo,
              realRange: newRealTo - newRealFrom,
            });
            chart.adjustPaneViewport?.(false, true, true, true);
          };

          const onPointerUp = (ev) => {
            if (!isDragging) return;
            isDragging = false;
            initialRange = null;
            ev.stopPropagation();
            try {
              ev.target?.releasePointerCapture?.(ev.pointerId);
            } catch (_) {}
            window.removeEventListener('pointermove', onPointerMove, true);
            window.removeEventListener('pointerup', onPointerUp, true);
            window.removeEventListener('pointercancel', onPointerUp, true);
          };

          window.addEventListener('pointermove', onPointerMove, { capture: true, passive: false });
          window.addEventListener('pointerup', onPointerUp, { capture: true });
          window.addEventListener('pointercancel', onPointerUp, { capture: true });
        };

        const onDblClick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          resetPriceY(chart);
        };

        const onWheel = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const factor = e.deltaY < 0 ? 0.90 : 1.10;
          zoomPriceY(chart, factor);
        };

        yAxisDom.addEventListener('pointerdown', onPointerDown, { passive: false });
        yAxisDom.addEventListener('dblclick', onDblClick);
        yAxisDom.addEventListener('wheel', onWheel, { passive: false });

        cleanups.push(() => {
          yAxisDom.removeEventListener('pointerdown', onPointerDown);
          yAxisDom.removeEventListener('dblclick', onDblClick);
          yAxisDom.removeEventListener('wheel', onWheel);
        });
      }

      if (mainDom) {
        mainDom.style.touchAction = 'none';
        mainDom.style.overscrollBehavior = 'contain';

        // 1) Empêcher le navigateur de zoomer la page sur Ctrl+Molette / Pinch trackpad : seul le graphique zoome
        const onMainWheel = (e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            e.stopPropagation();
            const rect = mainDom.getBoundingClientRect();
            const coord = { x: e.clientX - rect.left, y: e.clientY - rect.top };
            chart.zoomAtCoordinate?.(e.deltaY < 0 ? 0.1 : -0.1, coord);
          }
        };

        // 2) Empêcher le pinch multi-doigts de zoomer toute la page sur mobile/tablette
        const onMultiTouch = (e) => {
          if (e.touches && e.touches.length >= 2) {
            e.preventDefault();
          }
        };

        // 3) Déplacement 2D libre et fluide (Haut, Bas, Gauche, Droite, Diagonal) style TradingView sur mobile, tablette et PC
        let panActive = false;
        let panStartX = 0;
        let panPrevX = 0;
        let panStartY = 0;
        let panInitialRange = null;
        let panWasAutoCalc = true;
        let panPointerType = 'mouse';
        let panPointerId = null;

        const onPanPointerDown = (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          if (!e.isPrimary) {
            panActive = false;
            return;
          }
          if (chart._lfxIsOverlayActive) {
            panActive = false;
            return;
          }
          const pane = chart.getDrawPaneById?.('candle_pane');
          const yAxis = pane?.getAxisComponent?.();
          if (!yAxis) return;
          panWasAutoCalc = Boolean(yAxis.getAutoCalcTickFlag?.());
          const r = yAxis.getRange?.();
          if (!r || !r.range) return;
          panActive = true;
          panPointerType = e.pointerType || 'mouse';
          panPointerId = e.pointerId;
          panStartX = e.clientX;
          panPrevX = e.clientX;
          panStartY = e.clientY;
          panInitialRange = { ...r };
        };

        const onPanPointerMove = (e) => {
          if (!panActive || !panInitialRange || !e.isPrimary) return;
          if (panPointerId != null && e.pointerId !== panPointerId) return;
          if (chart._lfxIsOverlayActive) {
            panActive = false;
            return;
          }

          const deltaY = e.clientY - panStartY;
          const deltaXTotal = e.clientX - panStartX;
          const dxStep = e.clientX - panPrevX;
          panPrevX = e.clientX;

          // Sur tactile : toujours gérer le pan vertical (KLineCharts ne le gère que à la souris).
          // Sur souris : débloquer et gérer dès le premier glissement vertical si l'axe était en mode auto.
          const shouldPanY = panPointerType !== 'mouse' || panWasAutoCalc;
          if (!shouldPanY) return;
          if (panWasAutoCalc && Math.abs(deltaY) < 4) return;

          const pane = chart.getDrawPaneById?.('candle_pane');
          const yAxis = pane?.getAxisComponent?.();
          if (!yAxis) return;

          yAxis.setAutoCalcTickFlag?.(false);
          const bounding = pane?.getBounding?.();
          const h = bounding?.height || mainDom.clientHeight || 400;
          const scale = (yAxis.isReverse?.() ? -deltaY : deltaY) / h;
          const difRange = panInitialRange.range * scale;
          const newFrom = panInitialRange.from + difRange;
          const newTo = panInitialRange.to + difRange;
          const newRealFrom = yAxis.convertToRealValue(newFrom);
          const newRealTo = yAxis.convertToRealValue(newTo);
          yAxis.setRange({
            from: newFrom,
            to: newTo,
            range: newTo - newFrom,
            realFrom: newRealFrom,
            realTo: newRealTo,
            realRange: newRealTo - newRealFrom,
          });

          // Sur tactile vers le haut, KLineCharts ignore parfois le scroll horizontal ; on assure la continuité 2D diagonale
          if (panPointerType !== 'mouse' && (-deltaY) >= Math.abs(deltaXTotal) && Math.abs(dxStep) > 0) {
            try {
              chart.scrollByDistance?.(dxStep);
            } catch (_) {}
          }

          chart.adjustPaneViewport?.(false, true, true, true);
        };

        const onPanPointerUp = () => {
          panActive = false;
          panInitialRange = null;
          panPointerId = null;
        };

        mainDom.addEventListener('wheel', onMainWheel, { passive: false });
        mainDom.addEventListener('touchstart', onMultiTouch, { passive: false });
        mainDom.addEventListener('touchmove', onMultiTouch, { passive: false });
        mainDom.addEventListener('pointerdown', onPanPointerDown, { passive: true });
        window.addEventListener('pointermove', onPanPointerMove, { passive: true });
        window.addEventListener('pointerup', onPanPointerUp);
        window.addEventListener('pointercancel', onPanPointerUp);

        cleanups.push(() => {
          mainDom.removeEventListener('wheel', onMainWheel);
          mainDom.removeEventListener('touchstart', onMultiTouch);
          mainDom.removeEventListener('touchmove', onMultiTouch);
          mainDom.removeEventListener('pointerdown', onPanPointerDown);
          window.removeEventListener('pointermove', onPanPointerMove);
          window.removeEventListener('pointerup', onPanPointerUp);
          window.removeEventListener('pointercancel', onPanPointerUp);
        });
      }

      cleanupListeners = () => {
        cleanups.forEach((fn) => {
          try { fn(); } catch (_) {}
        });
      };
    } catch (err) {
      console.warn('setupYAxisDrag error:', err);
    }
  };

  const timer = setTimeout(initDrag, 50);

  return () => {
    clearTimeout(timer);
    cleanupListeners();
  };
}

// Configuration de KLineCharts pour une flexibilité et fluidité totale façon MT4 / MT5 :
// - Étirement vertical de l'axe des prix (glisser sur l'axe Y à droite pour compresser/étirer les bougies)
// - Étirement horizontal de l'axe des temps (glisser sur l'axe X)
// - Zoom/dézoom molette et pinch tactile
export function configureMT4Chart(chart) {
  if (!chart) return () => {};
  try {
    chart.setZoomEnabled?.(true);
    chart.setScrollEnabled?.(true);
    chart.setPaneOptions?.({
      id: 'candle_pane',
      axisOptions: {
        scrollZoomEnabled: true,
      },
      gap: { top: 0.12, bottom: 0.08 },
    });
    chart.setPaneOptions?.({
      id: 'x_axis',
      axisOptions: {
        scrollZoomEnabled: true,
      },
    });
  } catch (e) {
    console.warn('configureMT4Chart:', e);
  }

  return setupYAxisDrag(chart);
}

// Empêche le navigateur (mobile, tablette, trackpad PC) de zoomer toute la page sur les vues graphiques :
// seul le canvas du graphique reçoit les gestes de zoom.
export function useChartOnlyZoom() {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const meta = document.querySelector('meta[name="viewport"]');
    const prevContent = meta ? meta.getAttribute('content') : null;
    if (meta) {
      meta.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
    }
    const blockGesture = (e) => e.preventDefault();
    const blockDocCtrlWheel = (e) => {
      if (e.ctrlKey || e.metaKey) e.preventDefault();
    };
    const blockMultiTouchPageZoom = (e) => {
      if (e.touches && e.touches.length >= 2) {
        e.preventDefault();
      }
    };
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('wheel', blockDocCtrlWheel, { passive: false });
    document.addEventListener('touchmove', blockMultiTouchPageZoom, { passive: false });
    return () => {
      if (meta && prevContent !== null) {
        meta.setAttribute('content', prevContent);
      }
      document.removeEventListener('gesturestart', blockGesture);
      document.removeEventListener('gesturechange', blockGesture);
      document.removeEventListener('wheel', blockDocCtrlWheel);
      document.removeEventListener('touchmove', blockMultiTouchPageZoom);
    };
  }, []);
}

export function ChartZoomControls({ chartRef, className = '' }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';

  const handleZoomIn = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const space = chart.getBarSpace?.() || 6;
      chart.setBarSpace?.(Math.min(space + 2, 45));
    } catch (_) {
      chart.zoomAtCoordinate?.(0.25);
    }
  };

  const handleZoomOut = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      const space = chart.getBarSpace?.() || 6;
      chart.setBarSpace?.(Math.max(space - 2, 2));
    } catch (_) {
      chart.zoomAtCoordinate?.(-0.25);
    }
  };

  const handleStretchY = () => {
    zoomPriceY(chartRef.current, 0.85);
  };

  const handleCompressY = () => {
    zoomPriceY(chartRef.current, 1.18);
  };

  const handleReset = () => {
    const chart = chartRef.current;
    if (!chart) return;
    try {
      chart.setBarSpace?.(6);
      chart.scrollToRealTime?.();
      resetPriceY(chart);
    } catch (_) {}
  };

  return (
    <div className={`inline-flex items-center gap-0.5 rounded-md border bg-card/90 p-0.5 shadow-sm ${className}`}>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 w-6 p-0 hover:bg-muted"
        onClick={handleZoomIn}
        title={isEn ? "Horizontal zoom in (+)" : "Zoom horizontal avant (+)"}
      >
        <span className="font-bold text-xs leading-none">+</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 w-6 p-0 hover:bg-muted"
        onClick={handleZoomOut}
        title={isEn ? "Horizontal zoom out (−)" : "Zoom horizontal arrière (−)"}
      >
        <span className="font-bold text-xs leading-none">−</span>
      </Button>
      <div className="h-3 w-[1px] bg-border mx-0.5" />
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-1 text-[11px] font-semibold hover:bg-muted"
        onClick={handleStretchY}
        title={isEn ? "Stretch price axis vertically (taller candles)" : "Étirer verticalement l'axe des prix (bougies plus hautes)"}
      >
        ↕+
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-1 text-[11px] font-semibold hover:bg-muted"
        onClick={handleCompressY}
        title={isEn ? "Compress price axis vertically (flatter candles)" : "Compresser verticalement l'axe des prix (bougies plus plates)"}
      >
        ↕−
      </Button>
      <div className="h-3 w-[1px] bg-border mx-0.5" />
      <Button
        size="sm"
        variant="ghost"
        className="h-6 px-1.5 text-[10px] font-semibold hover:bg-muted"
        onClick={handleReset}
        title={isEn ? "Auto X and Y scale / Reset" : "Échelle automatique X et Y / Réinitialiser"}
      >
        Auto
      </Button>
    </div>
  );
}

// Barre flottante TradingView en bas au centre du graphique (Zoom Out, Zoom In, Scroll Left, Scroll Right, Reset chart view)
// Apparaît uniquement au survol de la souris dans la zone basse du graphique et disparaît dès qu'elle quitte cette zone.
export function ChartHoverNavBar({ chartRef, containerRef, className = '' }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const host = containerRef?.current?.parentElement || containerRef?.current;
    if (!host) return;

    const handleMouseMove = (e) => {
      const rect = host.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const inBottomZone = y >= Math.max(0, rect.height - 108) && y <= rect.height;
      const inCenterZone = Math.abs(x - rect.width / 2) <= Math.min(230, rect.width * 0.45);
      setVisible(inBottomZone && inCenterZone);
    };

    const handleMouseLeave = () => {
      setVisible(false);
    };

    host.addEventListener('mousemove', handleMouseMove);
    host.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      host.removeEventListener('mousemove', handleMouseMove);
      host.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [containerRef]);

  const handleZoomOut = (e) => {
    e.stopPropagation();
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      if (typeof chart.zoomAtCoordinate === 'function') {
        chart.zoomAtCoordinate(0.82);
      } else {
        const space = chart.getBarSpace?.() || 6;
        chart.setBarSpace?.(Math.max(space * 0.82, 1.5));
      }
    } catch (_) {}
  };

  const handleZoomIn = (e) => {
    e.stopPropagation();
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      if (typeof chart.zoomAtCoordinate === 'function') {
        chart.zoomAtCoordinate(1.22);
      } else {
        const space = chart.getBarSpace?.() || 6;
        chart.setBarSpace?.(Math.min(space * 1.22, 50));
      }
    } catch (_) {}
  };

  const handleScrollLeft = (e) => {
    e.stopPropagation();
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      chart.scrollByDistance?.(180, 120);
    } catch (_) {}
  };

  const handleScrollRight = (e) => {
    e.stopPropagation();
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      chart.scrollByDistance?.(-180, 120);
    } catch (_) {}
  };

  const handleResetView = (e) => {
    e.stopPropagation();
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      chart.setBarSpace?.(6);
      chart.scrollToRealTime?.(150);
      resetPriceY(chart);
    } catch (_) {}
  };

  const btnCls =
    'flex items-center justify-center w-7 h-7 rounded-md bg-white/95 dark:bg-slate-800/95 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-[0_2px_6px_rgba(0,0,0,0.12)] active:scale-95 transition-all cursor-pointer';

  return (
    <div
      data-chart-toolbar
      onMouseEnter={() => setVisible(true)}
      onMouseDown={(e) => e.stopPropagation()}
      className={`absolute bottom-9 left-1/2 -translate-x-1/2 z-30 flex items-center select-none transition-all duration-150 ${
        visible ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 translate-y-1 pointer-events-none'
      } ${className}`}
    >
      {/* Groupe Zoom : Zoom out / Zoom in */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleZoomOut}
          className={btnCls}
          title={isEn ? 'Zoom Out' : 'Zoom Out (Dézoomer)'}
          aria-label="Zoom Out"
        >
          <Minus className="w-4 h-4 stroke-[2.2]" />
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          className={btnCls}
          title={isEn ? 'Zoom In' : 'Zoom In (Zoomer)'}
          aria-label="Zoom In"
        >
          <Plus className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* Groupe Scroll : Scroll to the left / Scroll to the right */}
      <div className="flex items-center gap-1.5 ml-3">
        <button
          type="button"
          onClick={handleScrollLeft}
          className={btnCls}
          title={isEn ? 'Scroll to the left' : 'Scroll to the left (Défiler à gauche)'}
          aria-label="Scroll to the left"
        >
          <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
        </button>
        <button
          type="button"
          onClick={handleScrollRight}
          className={btnCls}
          title={isEn ? 'Scroll to the right' : 'Scroll to the right (Défiler à droite)'}
          aria-label="Scroll to the right"
        >
          <ChevronRight className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* Reset chart view */}
      <div className="ml-3">
        <button
          type="button"
          onClick={handleResetView}
          className={btnCls}
          title={isEn ? 'Reset chart view' : 'Reset chart view (Réinitialiser la vue)'}
          aria-label="Reset chart view"
        >
          <RotateCcw className="w-3.5 h-3.5 stroke-[2.2]" />
        </button>
      </div>
    </div>
  );
}

// ---- SYSTÈME D'ALERTES DE PRIX (façon TradingView & MT5) ----

/**
 * Joue un carillon harmonique doux et cristallin (Web Audio API natif, sans fichier audio externe).
 */
export const playAlertSound = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    const now = ctx.currentTime;
    const playNote = (freq, start, dur, vol) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    playNote(987.77, now, 0.35, 0.3);         // B5
    playNote(1318.51, now + 0.08, 0.5, 0.35); // E6
    playNote(1975.53, now + 0.16, 0.7, 0.25); // B6
  } catch (err) {
    console.warn('[Audio Alert] Error playing sound:', err);
  }
};

/**
 * Extrait tous les niveaux de Stop Loss (SL) et Take Profit (TP) présents sur le graphique :
 * - Outils Position Long / Position Short (positionLong, positionShort)
 * - Lignes d'ordres SL / TP (backtestSlLine, backtestTpLine)
 * - Tracés annotés "SL" / "Stop Loss" ou "TP" / "Take Profit"
 * - Positions ouvertes et ordres en attente (Trading Démo & Replay)
 */
export function extractChartSlTpLevels(chart, positions = [], orders = [], symbol = null) {
  const slLevels = [];
  const tpLevels = [];
  const zones = [];

  const addOverlayData = (ov) => {
    if (!ov || !Array.isArray(ov.points) || ov.points.length === 0) return;
    if (ov.name === 'positionLong') {
      const pEntry = Number(ov.points[0]?.value);
      const pTp = Number(ov.points[1]?.value);
      const pSl = ov.points[2]?.value != null
        ? Number(ov.points[2].value)
        : (Number.isFinite(pEntry) && Number.isFinite(pTp) ? pEntry - Math.abs(pTp - pEntry) * 0.5 : NaN);
      if (Number.isFinite(pTp) && pTp > 0) tpLevels.push(pTp);
      if (Number.isFinite(pSl) && pSl > 0) slLevels.push(pSl);
      if (Number.isFinite(pEntry) && pEntry > 0) {
        zones.push({ entryPrice: pEntry, tpPrice: Number.isFinite(pTp) ? pTp : null, slPrice: Number.isFinite(pSl) ? pSl : null });
      }
    } else if (ov.name === 'positionShort') {
      const pEntry = Number(ov.points[0]?.value);
      const pTp = Number(ov.points[1]?.value);
      const pSl = ov.points[2]?.value != null
        ? Number(ov.points[2].value)
        : (Number.isFinite(pEntry) && Number.isFinite(pTp) ? pEntry + Math.abs(pEntry - pTp) * 0.5 : NaN);
      if (Number.isFinite(pTp) && pTp > 0) tpLevels.push(pTp);
      if (Number.isFinite(pSl) && pSl > 0) slLevels.push(pSl);
      if (Number.isFinite(pEntry) && pEntry > 0) {
        zones.push({ entryPrice: pEntry, tpPrice: Number.isFinite(pTp) ? pTp : null, slPrice: Number.isFinite(pSl) ? pSl : null });
      }
    } else if (ov.name === 'backtestSlLine') {
      const v = Number(ov.points[0]?.value);
      if (Number.isFinite(v) && v > 0) slLevels.push(v);
    } else if (ov.name === 'backtestTpLine') {
      const v = Number(ov.points[0]?.value);
      if (Number.isFinite(v) && v > 0) tpLevels.push(v);
    } else {
      const txt = typeof ov.extendData === 'string' ? ov.extendData : (ov.extendData?.text || '');
      if (txt) {
        if (/(\b(sl)\b|stop\s*[-_]?\s*loss)/i.test(txt)) {
          ov.points.forEach((pt) => {
            const v = Number(pt?.value);
            if (Number.isFinite(v) && v > 0) slLevels.push(v);
          });
        } else if (/(\b(tp)\b|take\s*[-_]?\s*profit)/i.test(txt)) {
          ov.points.forEach((pt) => {
            const v = Number(pt?.value);
            if (Number.isFinite(v) && v > 0) tpLevels.push(v);
          });
        }
      }
    }
  };

  if (chart) {
    try {
      const seenIds = new Set();
      if (chart._lfxActiveOverlayIds && typeof chart._lfxActiveOverlayIds.forEach === 'function') {
        chart._lfxActiveOverlayIds.forEach((id) => {
          try {
            const ov = chart.getOverlayById?.(id);
            if (ov) {
              seenIds.add(ov.id);
              addOverlayData(ov);
            }
          } catch (_) {}
        });
      }
      const names = ['positionLong', 'positionShort', 'backtestSlLine', 'backtestTpLine'];
      names.forEach((name) => {
        try {
          const list = chart.getOverlayList?.({ name }) || [];
          list.forEach((ov) => {
            if (ov && !seenIds.has(ov.id)) {
              seenIds.add(ov.id);
              addOverlayData(ov);
            }
          });
        } catch (_) {}
      });
    } catch (_) {}
  }

  // Fallback sur les dessins sauvegardés dans localStorage pour ce symbole
  if (symbol && typeof window !== 'undefined') {
    try {
      const cleanSym = String(symbol).toUpperCase().replace(/[\/\s_-]/g, '');
      let uid = 'guest';
      try { uid = useAuthStore.getState().user?.id || 'guest'; } catch (_) {}
      const raw = localStorage.getItem(`lfx_chart_drawings_${uid}_${cleanSym}`);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          list.forEach((item) => addOverlayData(item));
        }
      }
    } catch (_) {}
  }

  // Positions et ordres actifs (Trading Démo ou Replay)
  const cleanTargetSym = symbol ? String(symbol).replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase() : null;
  const allTradeItems = [...(Array.isArray(positions) ? positions : []), ...(Array.isArray(orders) ? orders : [])];
  allTradeItems.forEach((item) => {
    if (!item) return;
    if (cleanTargetSym && item.symbol) {
      const itemSym = String(item.symbol).replace(/^frx/i, '').replace(/[\/\s_-]/g, '').toUpperCase();
      if (itemSym && itemSym !== cleanTargetSym) return;
    }
    const sl = Number(item.stop_loss ?? item.sl);
    const tp = Number(item.take_profit ?? item.tp);
    const entry = Number(item.entry_price ?? item.entryPrice ?? item.price);
    if (Number.isFinite(sl) && sl > 0) slLevels.push(sl);
    if (Number.isFinite(tp) && tp > 0) tpLevels.push(tp);
    if (Number.isFinite(entry) && entry > 0 && (Number.isFinite(sl) || Number.isFinite(tp))) {
      zones.push({
        entryPrice: entry,
        slPrice: Number.isFinite(sl) && sl > 0 ? sl : null,
        tpPrice: Number.isFinite(tp) && tp > 0 ? tp : null,
      });
    }
  });

  return { slLevels, tpLevels, zones };
}

/**
 * Détecte automatiquement si un prix d'alerte est placé sur un Stop Loss ('sl') ou un Take Profit ('tp').
 */
export function detectSlTpContext(chart, targetPrice, positions = [], orders = [], note = '', explicitLevelType = null, symbol = null) {
  if (explicitLevelType === 'sl' || explicitLevelType === 'tp') return explicitLevelType;
  const cleanNote = String(note || '').trim();
  if (/(\b(sl)\b|stop\s*[-_]?\s*loss)/i.test(cleanNote)) return 'sl';
  if (/(\b(tp)\b|take\s*[-_]?\s*profit)/i.test(cleanNote)) return 'tp';

  const price = Number(targetPrice);
  if (!Number.isFinite(price) || price <= 0) return 'price';

  const { slLevels, tpLevels, zones } = extractChartSlTpLevels(chart, positions, orders, symbol);
  if (slLevels.length === 0 && tpLevels.length === 0 && zones.length === 0) return 'price';

  const getPixelY = (val) => {
    if (!chart) return null;
    try {
      const pane = chart.getDrawPaneById?.('candle_pane');
      const yAxis = pane?.getAxisComponent?.();
      if (yAxis?.convertToPixel) {
        const py = yAxis.convertToPixel(val);
        if (typeof py === 'number' && Number.isFinite(py)) return py;
      }
    } catch (_) {}
    try {
      const res = chart.convertToPixel?.({ value: val }, { paneId: 'candle_pane' });
      if (res && typeof res.y === 'number' && Number.isFinite(res.y)) return res.y;
    } catch (_) {}
    return null;
  };

  const targetY = getPixelY(price);

  let bestSlDiff = Infinity;
  let slMatched = false;
  for (const sl of slLevels) {
    const relDiff = Math.abs(price - sl) / Math.max(Math.abs(sl), 1e-9);
    const slY = getPixelY(sl);
    const pxDiff = (targetY != null && slY != null) ? Math.abs(targetY - slY) : Infinity;
    if (pxDiff <= 24 || relDiff <= 0.0025) {
      slMatched = true;
      if (relDiff < bestSlDiff) bestSlDiff = relDiff;
    }
  }

  let bestTpDiff = Infinity;
  let tpMatched = false;
  for (const tp of tpLevels) {
    const relDiff = Math.abs(price - tp) / Math.max(Math.abs(tp), 1e-9);
    const tpY = getPixelY(tp);
    const pxDiff = (targetY != null && tpY != null) ? Math.abs(targetY - tpY) : Infinity;
    if (pxDiff <= 24 || relDiff <= 0.0025) {
      tpMatched = true;
      if (relDiff < bestTpDiff) bestTpDiff = relDiff;
    }
  }

  if (slMatched && tpMatched) {
    return bestSlDiff <= bestTpDiff ? 'sl' : 'tp';
  }
  if (slMatched) return 'sl';
  if (tpMatched) return 'tp';

  // Vérification si l'alerte a été placée dans la zone Stop Loss (rouge) ou Take Profit (verte) d'un outil Position Long/Short
  for (const z of zones) {
    if (z.entryPrice > 0 && z.slPrice != null && z.slPrice > 0) {
      const span = Math.abs(z.entryPrice - z.slPrice);
      if (span > 0) {
        if (z.slPrice < z.entryPrice) {
          // Position Long : SL sous l'entrée
          if (price <= z.entryPrice - span * 0.15 && price >= z.slPrice - span * 0.45) return 'sl';
        } else {
          // Position Short : SL au-dessus de l'entrée
          if (price >= z.entryPrice + span * 0.15 && price <= z.slPrice + span * 0.45) return 'sl';
        }
      }
    }
    if (z.entryPrice > 0 && z.tpPrice != null && z.tpPrice > 0) {
      const span = Math.abs(z.entryPrice - z.tpPrice);
      if (span > 0) {
        if (z.tpPrice > z.entryPrice) {
          // Position Long : TP au-dessus de l'entrée
          if (price >= z.entryPrice + span * 0.15 && price <= z.tpPrice + span * 0.45) return 'tp';
        } else {
          // Position Short : TP sous l'entrée
          if (price <= z.entryPrice - span * 0.15 && price >= z.tpPrice - span * 0.45) return 'tp';
        }
      }
    }
  }

  return 'price';
}

/**
 * Formate le message de notification lorsqu'une alerte est déclenchée.
 * Mentionne explicitement si le Stop Loss ou le Take Profit a été atteint par l'alerte placée.
 */
export function formatAlertNotificationMessage(alert, symbolLabel = 'Instrument', isEnglish = false, extraSuffix = '') {
  const levelType = alert?.levelType || (/(\b(sl)\b|stop\s*[-_]?\s*loss)/i.test(alert?.note || '') ? 'sl' : /(\b(tp)\b|take\s*[-_]?\s*profit)/i.test(alert?.note || '') ? 'tp' : 'price');
  const priceStr = alert?.targetPrice ?? alert?.triggeredPrice ?? '';

  if (levelType === 'sl') {
    return isEnglish
      ? `🛑 STOP LOSS ALERT: The Stop Loss (${priceStr}) on ${symbolLabel} has been reached by the placed alert!${extraSuffix}`
      : `🛑 ALERTE STOP LOSS : Le Stop Loss (${priceStr}) sur ${symbolLabel} a été atteint par l'alerte placée !${extraSuffix}`;
  }
  if (levelType === 'tp') {
    return isEnglish
      ? `🎯 TAKE PROFIT ALERT: The Take Profit (${priceStr}) on ${symbolLabel} has been reached by the placed alert!${extraSuffix}`
      : `🎯 ALERTE TAKE PROFIT : Le Take Profit (${priceStr}) sur ${symbolLabel} a été atteint par l'alerte placée !${extraSuffix}`;
  }

  const notePart = alert?.note ? ` (${alert.note})` : '';
  return isEnglish
    ? `🔔 ALERT: ${symbolLabel} reached ${priceStr}${notePart}!${extraSuffix}`
    : `🔔 ALERTE : ${symbolLabel} a atteint ${priceStr}${notePart} !${extraSuffix}`;
}

/**
 * Hook de gestion des alertes de prix par symbole / instrument.
 * Synchronise les lignes d'alerte sur le graphique KlineCharts, surveille les franchissements,
 * envoie la notification (avec mention Stop Loss / Take Profit si applicable) et retire immédiatement
 * l'alerte du graphique dès qu'elle est déclenchée.
 */
export function usePriceAlerts(symbol = 'DEFAULT', chartRef, options = {}) {
  const token = useAuthStore((s) => s.token);
  const storageKey = `livefx_chart_alerts_${symbol}`;
  const [alerts, setAlerts] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      // Ne jamais conserver d'anciennes alertes déjà déclenchées sur le graphique
      return Array.isArray(parsed) ? parsed.filter((a) => a && !a.triggered && a.status !== 'triggered') : [];
    } catch (_) {
      return [];
    }
  });

  const alertsRef = useRef(alerts);
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);

  const lastCheckedPriceRef = useRef(null);
  const triggeredIdsRef = useRef(new Set());
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  // Supprimer immédiatement les overlays d'alerte déclenchés du graphique
  const syncOverlaysOnChart = useCallback((listToRender) => {
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      chart.removeOverlay({ groupId: 'alerts' });
    } catch (_) {}
    try {
      chart.removeOverlay({ name: 'priceAlertLine' });
    } catch (_) {}

    const activeList = (listToRender || []).filter((a) => a && !a.triggered && a.status !== 'triggered' && !triggeredIdsRef.current.has(String(a.id)));
    activeList.forEach((alert) => {
      try {
        const resolvedType = detectSlTpContext(
          chart,
          alert.targetPrice,
          optionsRef.current?.positions,
          optionsRef.current?.orders,
          alert.note,
          alert.levelType,
          symbol
        );
        chart.createOverlay({
          name: 'priceAlertLine',
          id: `alert_${alert.id}`,
          groupId: 'alerts',
          points: [{ value: Number(alert.targetPrice) }],
          extendData: {
            id: alert.id,
            note: alert.note || '',
            levelType: resolvedType,
            triggered: false,
          },
          onPressedMoveEnd: ({ overlay }) => {
            const newPrice = Number(overlay?.points?.[0]?.value);
            if (Number.isFinite(newPrice) && newPrice > 0) {
              const newLevelType = detectSlTpContext(
                chart,
                newPrice,
                optionsRef.current?.positions,
                optionsRef.current?.orders,
                alert.note,
                null,
                symbol
              );
              setAlerts((prev) =>
                prev.map((item) =>
                  String(item.id) === String(alert.id)
                    ? { ...item, targetPrice: newPrice, levelType: newLevelType }
                    : item
                )
              );
            }
            return true;
          },
          onRightClick: () => {
            removeAlert(alert.id);
            return true;
          },
        });
      } catch (_) {}
    });
  }, [chartRef, symbol]);

  // Charger depuis le backend dès que connecté ou sur changement d'appareil / symbole
  useEffect(() => {
    const activeToken = token || getAuthToken();
    if (!activeToken || !symbol || symbol === 'DEFAULT') return;

    let mounted = true;
    // Chargement initial : uniquement les alertes actives (les alertes déclenchées ne reviennent plus)
    demoApi.alerts(symbol).then((remoteAlerts) => {
      if (!mounted || !Array.isArray(remoteAlerts)) return;
      const activeRemote = remoteAlerts.filter((a) => a && !a.triggered && a.status !== 'triggered' && !triggeredIdsRef.current.has(String(a.id)));
      setAlerts((local) => {
        const map = new Map();
        activeRemote.forEach((a) => map.set(String(a.id), a));
        local.forEach((a) => {
          if (a && !a.triggered && a.status !== 'triggered' && String(a.id).includes('_') && !map.has(String(a.id)) && !triggeredIdsRef.current.has(String(a.id))) {
            map.set(String(a.id), a);
          }
        });
        const next = Array.from(map.values());
        alertsRef.current = next;
        return next;
      });
    }).catch((err) => {
      console.warn('Sync alerte backend get:', err?.message || err);
    });

    // Surveillance périodique allégée pour détecter si le serveur (alertWatcher) a déclenché une alerte
    let alertPollTick = 0;
    const pollInterval = setInterval(() => {
      if (!mounted) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      alertPollTick += 1;
      // Si aucune alerte locale n'existe, ne synchroniser que toutes les 60 s (au lieu de 20 s)
      if (alertsRef.current.length === 0 && alertPollTick % 3 !== 0) return;
      demoApi.alerts(symbol, { include_recent_triggered: '1' }).then((remoteList) => {
        if (!mounted || !Array.isArray(remoteList)) return;
        const serverTriggered = [];
        remoteList.forEach((rAlert) => {
          if (rAlert && (rAlert.triggered || rAlert.status === 'triggered')) {
            const idStr = String(rAlert.id);
            const wasActiveLocally = alertsRef.current.some((localA) => String(localA.id) === idStr);
            if (wasActiveLocally && !triggeredIdsRef.current.has(idStr)) {
              triggeredIdsRef.current.add(idStr);
              const resolvedType = detectSlTpContext(
                chartRef?.current,
                rAlert.targetPrice,
                optionsRef.current?.positions,
                optionsRef.current?.orders,
                rAlert.note,
                rAlert.levelType,
                symbol
              );
              serverTriggered.push({ ...rAlert, levelType: resolvedType });
            }
            demoApi.deleteAlert(rAlert.id).catch(() => {});
          }
        });

        const activeRemote = remoteList.filter((a) => a && !a.triggered && a.status !== 'triggered' && !triggeredIdsRef.current.has(String(a.id)));
        setAlerts((local) => {
          const map = new Map();
          activeRemote.forEach((a) => map.set(String(a.id), a));
          local.forEach((a) => {
            if (a && !a.triggered && a.status !== 'triggered' && String(a.id).includes('_') && !map.has(String(a.id)) && !triggeredIdsRef.current.has(String(a.id))) {
              map.set(String(a.id), a);
            }
          });
          const next = Array.from(map.values());
          alertsRef.current = next;
          return next;
        });

        if (serverTriggered.length > 0) {
          playAlertSound();
          if (typeof optionsRef.current?.onServerAlertTriggered === 'function') {
            serverTriggered.forEach((al) => optionsRef.current.onServerAlertTriggered(al));
          }
        }
      }).catch(() => {});
    }, 20000);

    return () => {
      mounted = false;
      clearInterval(pollInterval);
    };
  }, [symbol, token, chartRef]);

  // Sauvegarder uniquement les alertes actives dans le localStorage
  useEffect(() => {
    try {
      const activeOnly = alerts.filter((a) => a && !a.triggered && a.status !== 'triggered');
      localStorage.setItem(storageKey, JSON.stringify(activeOnly));
    } catch (_) {}
  }, [alerts, storageKey]);

  // Synchroniser les overlays priceAlertLine sur KlineCharts
  useEffect(() => {
    syncOverlaysOnChart(alerts);
  }, [alerts, syncOverlaysOnChart]);

  // Ajouter une alerte
  const addAlert = useCallback(({ targetPrice, condition = 'crossing', levelType = null, triggerFrequency = 'once', expiresAt = null, note = '', notifyEmail = true }) => {
    const numPrice = parseFloat(targetPrice);
    if (!numPrice || isNaN(numPrice)) return null;

    const chart = chartRef?.current;
    const resolvedLevelType = detectSlTpContext(
      chart,
      numPrice,
      optionsRef.current?.positions,
      optionsRef.current?.orders,
      note,
      levelType,
      symbol
    );

    const defaultNote = (note || '').trim() || (resolvedLevelType === 'sl' ? 'Stop Loss (SL)' : resolvedLevelType === 'tp' ? 'Take Profit (TP)' : '');
    const refPrice = lastCheckedPriceRef.current ?? getChartLatestPrice(symbol) ?? null;

    const tempId = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newAlert = {
      id: tempId,
      symbol,
      targetPrice: numPrice,
      condition,
      levelType: resolvedLevelType,
      triggerFrequency: 'once',
      expiresAt: expiresAt || null,
      note: defaultNote,
      notifyEmail: notifyEmail !== false,
      createdPrice: refPrice,
      triggered: false,
      status: 'active',
      createdAt: new Date().toISOString(),
    };

    const nextList = [newAlert, ...alertsRef.current.filter((a) => !a.triggered && a.status !== 'triggered')];
    alertsRef.current = nextList;
    setAlerts(nextList);

    // Synchronisation backend (pour surveillance serveur + synchronisation multi-appareils + notification email)
    const activeToken = token || getAuthToken();
    if (activeToken) {
      demoApi.createAlert({
        symbol,
        target_price: numPrice,
        condition,
        level_type: resolvedLevelType,
        trigger_frequency: 'once',
        expires_at: expiresAt,
        note: defaultNote,
        notify_email: notifyEmail !== false,
        created_price: refPrice,
      }).then((saved) => {
        if (saved && saved.id) {
          if (triggeredIdsRef.current.has(tempId)) {
            // Déjà déclenchée localement pendant la requête réseau : déclencher l'email et supprimer côté serveur
            triggeredIdsRef.current.add(String(saved.id));
            if (demoApi.triggerAlert) {
              demoApi.triggerAlert(saved.id, { triggered_price: numPrice, level_type: resolvedLevelType }).catch(() => {});
            } else {
              demoApi.deleteAlert(saved.id).catch(() => {});
            }
            return;
          }
          setAlerts((prev) => {
            const updated = prev
              .filter((a) => !a.triggered && a.status !== 'triggered' && !triggeredIdsRef.current.has(String(a.id)))
              .map((a) => (a.id === tempId ? { ...a, ...saved, levelType: resolvedLevelType, triggered: false, status: 'active' } : a));
            alertsRef.current = updated;
            return updated;
          });
        }
      }).catch((err) => {
        console.warn('Sync alerte backend:', err.message);
      });
    }

    return newAlert;
  }, [chartRef, symbol, token]);

  // Supprimer une alerte
  const removeAlert = useCallback((id) => {
    const idStr = String(id);
    triggeredIdsRef.current.add(idStr);
    const next = alertsRef.current.filter((a) => String(a.id) !== idStr);
    alertsRef.current = next;
    setAlerts(next);

    const activeToken = token || getAuthToken();
    if (activeToken && id && !idStr.includes('_')) {
      demoApi.deleteAlert(id).catch(() => {});
    }
    const chart = chartRef?.current;
    if (chart) {
      try {
        chart.removeOverlay({ id: `alert_${id}` });
      } catch (_) {}
      syncOverlaysOnChart(next);
    }
  }, [chartRef, syncOverlaysOnChart, token]);

  // Réinitialiser / basculer le statut d'une alerte
  const toggleAlert = useCallback((id) => {
    removeAlert(id);
  }, [removeAlert]);

  // Supprimer toutes les alertes
  const clearAlerts = useCallback(() => {
    alertsRef.current = [];
    setAlerts([]);
    try {
      localStorage.removeItem(storageKey);
    } catch (_) {}
    const activeToken = token || getAuthToken();
    if (activeToken) {
      demoApi.clearAlerts(symbol).catch(() => {});
    }
    const chart = chartRef?.current;
    if (chart) {
      try {
        chart.removeOverlay({ groupId: 'alerts' });
      } catch (_) {}
      try {
        chart.removeOverlay({ name: 'priceAlertLine' });
      } catch (_) {}
    }
  }, [chartRef, storageKey, symbol, token]);

  // Vérifier les alertes en temps réel sur un tick / prix direct (Trading Démo)
  const checkLivePrice = useCallback((currentPrice) => {
    if (!currentPrice || typeof currentPrice !== 'number') return [];
    const prev = lastCheckedPriceRef.current;
    lastCheckedPriceRef.current = currentPrice;

    const currentAlerts = alertsRef.current;
    if (!currentAlerts || currentAlerts.length === 0) return [];

    const triggeredList = [];
    const remainingAlerts = [];
    const chart = chartRef?.current;

    for (const alert of currentAlerts) {
      if (!alert || alert.triggered || alert.status === 'triggered' || triggeredIdsRef.current.has(String(alert.id))) {
        continue;
      }

      const tp = Number(alert.targetPrice);
      if (!Number.isFinite(tp) || tp <= 0) {
        remainingAlerts.push(alert);
        continue;
      }

      const refPrice = prev ?? (alert.createdPrice != null ? Number(alert.createdPrice) : null);
      if (refPrice == null) {
        remainingAlerts.push({ ...alert, createdPrice: currentPrice });
        continue;
      }

      let isHit = false;
      if (alert.condition === 'above') {
        isHit = currentPrice >= tp && (refPrice <= tp || (alert.createdPrice != null && Number(alert.createdPrice) <= tp));
      } else if (alert.condition === 'below') {
        isHit = currentPrice <= tp && (refPrice >= tp || (alert.createdPrice != null && Number(alert.createdPrice) >= tp));
      } else {
        // 'crossing'
        const crossedFromPrev = (refPrice <= tp && currentPrice >= tp) || (refPrice >= tp && currentPrice <= tp);
        const crossedFromCreated = alert.createdPrice != null && (
          (Number(alert.createdPrice) <= tp && currentPrice >= tp) ||
          (Number(alert.createdPrice) >= tp && currentPrice <= tp)
        );
        const exactTouch = Math.abs(currentPrice - tp) <= Math.abs(tp) * 0.00005;
        isHit = crossedFromPrev || crossedFromCreated || exactTouch;
      }

      if (isHit) {
        const idStr = String(alert.id);
        triggeredIdsRef.current.add(idStr);
        const resolvedLevelType = detectSlTpContext(
          chart,
          tp,
          optionsRef.current?.positions,
          optionsRef.current?.orders,
          alert.note,
          alert.levelType,
          symbol
        );
        triggeredList.push({
          ...alert,
          levelType: resolvedLevelType,
          triggered: true,
          triggeredPrice: currentPrice,
          triggeredAt: new Date().toISOString(),
        });
      } else {
        remainingAlerts.push(alert);
      }
    }

    if (triggeredList.length > 0) {
      // 1. Retirer immédiatement l'alerte de l'état, du localStorage et du graphique
      alertsRef.current = remainingAlerts;
      setAlerts(remainingAlerts);
      try {
        localStorage.setItem(storageKey, JSON.stringify(remainingAlerts));
      } catch (_) {}

      if (chart) {
        triggeredList.forEach((al) => {
          try { chart.removeOverlay({ id: `alert_${al.id}` }); } catch (_) {}
        });
        syncOverlaysOnChart(remainingAlerts);
      }

      // 2. Son d'alerte
      playAlertSound();

      // 3. Notification serveur (envoi email + suppression définitive en base)
      const activeToken = token || getAuthToken();
      if (activeToken && demoApi.triggerAlert) {
        triggeredList.forEach((al) => {
          if (al.id && !String(al.id).includes('_')) {
            demoApi.triggerAlert(al.id, {
              triggered_price: currentPrice,
              level_type: al.levelType || 'price',
            }).catch(() => {});
          }
        });
      }
    }

    return triggeredList;
  }, [chartRef, storageKey, symbol, syncOverlaysOnChart, token]);

  // Vérifier les alertes sur une bougie de Replay (Backtesting)
  const checkCandle = useCallback((candle, prevClose) => {
    if (!candle) return [];
    const currentAlerts = alertsRef.current;
    if (!currentAlerts || currentAlerts.length === 0) return [];

    const triggeredList = [];
    const remainingAlerts = [];
    const high = candle.high ?? candle.close;
    const low = candle.low ?? candle.close;
    const close = candle.close;
    const chart = chartRef?.current;

    for (const alert of currentAlerts) {
      if (!alert || alert.triggered || alert.status === 'triggered' || triggeredIdsRef.current.has(String(alert.id))) {
        continue;
      }

      const tp = Number(alert.targetPrice);
      if (!Number.isFinite(tp) || tp <= 0) {
        remainingAlerts.push(alert);
        continue;
      }

      let isHit = false;
      if (alert.condition === 'above') {
        isHit = high >= tp;
      } else if (alert.condition === 'below') {
        isHit = low <= tp;
      } else {
        isHit =
          (low <= tp && high >= tp) ||
          (prevClose !== undefined &&
            ((prevClose <= tp && close >= tp) || (prevClose >= tp && close <= tp)));
      }

      if (isHit) {
        const idStr = String(alert.id);
        triggeredIdsRef.current.add(idStr);
        const resolvedLevelType = detectSlTpContext(
          chart,
          tp,
          optionsRef.current?.positions,
          optionsRef.current?.orders,
          alert.note,
          alert.levelType,
          symbol
        );
        triggeredList.push({
          ...alert,
          levelType: resolvedLevelType,
          triggered: true,
          triggeredPrice: close,
          triggeredAt: new Date().toISOString(),
        });
      } else {
        remainingAlerts.push(alert);
      }
    }

    if (triggeredList.length > 0) {
      // 1. Retirer immédiatement l'alerte de l'état, du localStorage et du graphique
      alertsRef.current = remainingAlerts;
      setAlerts(remainingAlerts);
      try {
        localStorage.setItem(storageKey, JSON.stringify(remainingAlerts));
      } catch (_) {}

      if (chart) {
        triggeredList.forEach((al) => {
          try { chart.removeOverlay({ id: `alert_${al.id}` }); } catch (_) {}
        });
        syncOverlaysOnChart(remainingAlerts);
      }

      // 2. Son d'alerte
      playAlertSound();

      // 3. Notification serveur (envoi email + suppression définitive en base)
      const activeToken = token || getAuthToken();
      if (activeToken && demoApi.triggerAlert) {
        triggeredList.forEach((al) => {
          if (al.id && !String(al.id).includes('_')) {
            demoApi.triggerAlert(al.id, {
              triggered_price: close,
              level_type: al.levelType || 'price',
            }).catch(() => {});
          }
        });
      }
    }

    return triggeredList;
  }, [chartRef, storageKey, symbol, syncOverlaysOnChart, token]);

  const activeAlerts = useMemo(
    () => alerts.filter((a) => a && !a.triggered && a.status !== 'triggered'),
    [alerts]
  );

  const apiObj = useMemo(() => ({
    alerts: activeAlerts,
    activeCount: activeAlerts.length,
    addAlert,
    createAlert: async (data) => addAlert(data),
    removeAlert,
    toggleAlert,
    clearAlerts,
    checkLivePrice,
    checkCandle,
    chartRef,
    getChartSlTpLevels: () => extractChartSlTpLevels(chartRef?.current, optionsRef.current?.positions, optionsRef.current?.orders, symbol),
    detectLevelType: (price, note, explicit) => detectSlTpContext(chartRef?.current, price, optionsRef.current?.positions, optionsRef.current?.orders, note, explicit, symbol),
  }), [activeAlerts, addAlert, removeAlert, toggleAlert, clearAlerts, checkLivePrice, checkCandle, chartRef, symbol]);

  useEffect(() => {
    if (chartRef?.current) {
      chartRef.current._lfxAlertsManager = apiObj;
    }
  }, [chartRef, apiObj]);

  return apiObj;
}


/**
 * Menu Déroulant / Modal d'Alertes de Prix intégré dans la barre d'outils du graphique.
 */
export function ChartAlertsMenu({ alertsManager, currentPrice, symbol = 'Instrument', isEnglish = false }) {
  const [open, setOpen] = useState(false);
  const [targetPrice, setTargetPrice] = useState('');
  const [condition, setCondition] = useState('crossing');
  const [levelType, setLevelType] = useState('price'); // 'price' | 'sl' | 'tp'
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);

  const { alerts, activeCount, addAlert, removeAlert, clearAlerts } = alertsManager;

  useEffect(() => {
    if (open && currentPrice && !targetPrice) {
      setTargetPrice(String(currentPrice));
    }
  }, [open, currentPrice, targetPrice]);

  // Détection automatique SL/TP quand le prix ou la note change
  const detectedType = useMemo(() => {
    if (levelType === 'sl' || levelType === 'tp') return levelType;
    if (alertsManager?.detectLevelType && targetPrice) {
      return alertsManager.detectLevelType(targetPrice, note, null);
    }
    return 'price';
  }, [alertsManager, levelType, targetPrice, note]);

  const handleSelectLevelType = (type) => {
    setLevelType(type);
    if ((type === 'sl' || type === 'tp') && alertsManager?.getChartSlTpLevels) {
      const { slLevels, tpLevels } = alertsManager.getChartSlTpLevels();
      if (type === 'sl' && slLevels.length > 0) {
        setTargetPrice(String(slLevels[slLevels.length - 1]));
      } else if (type === 'tp' && tpLevels.length > 0) {
        setTargetPrice(String(tpLevels[tpLevels.length - 1]));
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!targetPrice) return;
    const effectiveType = levelType !== 'price' ? levelType : detectedType;
    const added = addAlert({
      targetPrice,
      condition,
      levelType: effectiveType,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      note: note || (effectiveType === 'sl' ? 'Stop Loss (SL)' : effectiveType === 'tp' ? 'Take Profit (TP)' : ''),
      notifyEmail,
    });
    if (added) {
      setTargetPrice('');
      setNote('');
      setLevelType('price');
      setExpiresAt('');
    }
  };

  return (
    <Dropdown
      open={open}
      setOpen={setOpen}
      align="right"
      width="w-80 sm:w-96"
      trigger={
        <Button
          size="sm"
          variant="outline"
          onClick={() => setOpen((o) => !o)}
          className="h-8 px-2 sm:px-2.5 text-xs font-medium gap-1.5 border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-amber-300"
          title={isEnglish ? 'Price Alerts (TradingView / MT5)' : 'Alertes de Prix (TradingView / MT5)'}
        >
          <Bell className={`w-3.5 h-3.5 ${activeCount > 0 ? 'text-amber-400 animate-pulse' : 'text-slate-400'}`} />
          <span className="hidden sm:inline">{isEnglish ? 'Alerts' : 'Alertes'}</span>
          {activeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px] leading-none">
              {activeCount}
            </span>
          )}
        </Button>
      }
    >
      <div className="p-3 space-y-3 bg-slate-900 border border-slate-800 text-slate-100 rounded-lg shadow-2xl text-xs">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div className="flex items-center gap-1.5 font-bold text-amber-400 text-sm">
            <BellRing className="w-4 h-4" />
            <span>{isEnglish ? 'Price Alerts' : 'Alertes de Prix'}</span>
            <span className="text-slate-400 font-normal text-xs">({symbol})</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={playAlertSound}
              title={isEnglish ? 'Test alert sound' : 'Tester le son de cloche'}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-amber-300"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Formulaire de création */}
        <form onSubmit={handleSubmit} className="space-y-2.5 bg-slate-950/60 p-2.5 rounded border border-slate-800">
          <div className="font-semibold text-slate-300 text-[11px] uppercase tracking-wider">
            {isEnglish ? 'New Alert' : 'Nouvelle Alerte'}
          </div>

          {/* Type de cible : Prix standard | Stop Loss (SL) | Take Profit (TP) */}
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              {isEnglish ? 'Alert Target Level' : "Cible de l'alerte"}
            </label>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => handleSelectLevelType('price')}
                className={`py-1 px-1.5 rounded text-[11px] font-semibold border transition-colors ${
                  (levelType === 'price' && detectedType === 'price')
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {isEnglish ? '🔔 Price' : '🔔 Prix'}
              </button>
              <button
                type="button"
                onClick={() => handleSelectLevelType('sl')}
                className={`py-1 px-1.5 rounded text-[11px] font-semibold border transition-colors ${
                  (levelType === 'sl' || detectedType === 'sl')
                    ? 'bg-red-500/25 border-red-500 text-red-300'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-red-300'
                }`}
              >
                🛑 Stop Loss
              </button>
              <button
                type="button"
                onClick={() => handleSelectLevelType('tp')}
                className={`py-1 px-1.5 rounded text-[11px] font-semibold border transition-colors ${
                  (levelType === 'tp' || detectedType === 'tp')
                    ? 'bg-emerald-500/25 border-emerald-500 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-emerald-300'
                }`}
              >
                🎯 Take Profit
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-400 mb-0.5">
                {isEnglish ? 'Target Price' : 'Prix Cible'}
              </label>
              <input
                type="number"
                step="any"
                required
                value={targetPrice}
                onChange={(e) => setTargetPrice(e.target.value)}
                placeholder={currentPrice ? String(currentPrice) : '1.08500'}
                className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 focus:outline-none focus:border-amber-400 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-0.5">
                {isEnglish ? 'Condition' : 'Condition'}
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 focus:outline-none focus:border-amber-400 text-xs"
              >
                <option value="crossing">{isEnglish ? 'Crossing (Croisement)' : 'Croisement'}</option>
                <option value="above">{isEnglish ? 'Crossing Up (Haussier ≥)' : 'Croisement haussier (≥)'}</option>
                <option value="below">{isEnglish ? 'Crossing Down (Baissier ≤)' : 'Croisement baissier (≤)'}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-0.5">
              {isEnglish ? 'Message / Note (optional)' : 'Message / Note (optionnel)'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isEnglish ? 'e.g. Stop Loss, Take Profit, Key level' : 'ex: Stop Loss, Take Profit, Niveau clé'}
              className="w-full px-2 py-1 bg-slate-900 border border-slate-700 rounded text-slate-100 focus:outline-none focus:border-amber-400 text-xs"
            />
          </div>

          {/* Option notification par email */}
          <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] text-slate-300 py-1">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900 text-amber-500 focus:ring-0 w-3.5 h-3.5 accent-amber-500"
            />
            <Mail className="w-3.5 h-3.5 text-amber-400" />
            <span>{isEnglish ? 'Receive notification by email' : 'Recevoir une notification par email'}</span>
          </label>

          <Button
            type="submit"
            size="sm"
            className="w-full h-7 bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold gap-1 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            {isEnglish ? 'Add Alert' : "Ajouter l'alerte"}
          </Button>
        </form>

        {/* Liste des alertes actives uniquement */}
        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 uppercase font-semibold">
            <span>{isEnglish ? 'Active Alerts' : 'Alertes actives'} ({alerts.length})</span>
            {alerts.length > 0 && (
              <button
                type="button"
                onClick={clearAlerts}
                className="text-red-400 hover:underline hover:text-red-300 text-[10px]"
              >
                {isEnglish ? 'Clear all' : 'Tout effacer'}
              </button>
            )}
          </div>

          {alerts.length === 0 ? (
            <div className="text-center py-4 text-slate-500 text-xs italic">
              {isEnglish ? 'No active alert on this chart.' : 'Aucune alerte active sur ce graphique.'}
            </div>
          ) : (
            alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between p-2 rounded border bg-slate-950/80 border-slate-700/80 text-slate-200"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <span
                    className={`w-2 h-2 rounded-full flex-shrink-0 animate-pulse ${
                      a.levelType === 'sl' ? 'bg-red-500' : a.levelType === 'tp' ? 'bg-emerald-500' : 'bg-amber-400'
                    }`}
                  />
                  <div className="truncate">
                    <div className="font-mono font-bold text-xs flex items-center gap-1.5">
                      <span>{a.targetPrice}</span>
                      {a.levelType === 'sl' && (
                        <span className="text-[10px] font-bold text-red-300 px-1 py-0.2 bg-red-500/20 rounded">
                          🛑 SL
                        </span>
                      )}
                      {a.levelType === 'tp' && (
                        <span className="text-[10px] font-bold text-emerald-300 px-1 py-0.2 bg-emerald-500/20 rounded">
                          🎯 TP
                        </span>
                      )}
                      <span className="text-[10px] font-normal text-amber-400/90 px-1 py-0.2 bg-amber-500/10 rounded">
                        {a.condition === 'above' ? '≥' : a.condition === 'below' ? '≤' : '✕'}
                      </span>
                      {a.notifyEmail && (
                        <span title={isEnglish ? 'Email notification enabled' : 'Notification email activée'} className="text-amber-400">
                          <Mail className="w-3 h-3 inline-block" />
                        </span>
                      )}
                    </div>
                    {a.note && <div className="text-[10px] text-slate-400 truncate">{a.note}</div>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => removeAlert(a.id)}
                  title={isEnglish ? 'Delete alert' : "Supprimer l'alerte"}
                  className="p-1 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded transition-colors ml-2 flex-shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </Dropdown>
  );
}

/**
 * Boîte de dialogue modale de création d'alerte (déclenchée par clic sur '+' ou clic droit TradingView).
 */
export function CreatePriceAlertDialog({
  open,
  onClose,
  targetPrice,
  initialPrice,
  symbol = 'Instrument',
  currentPrice,
  alertsManager,
  onCreateAlert,
  isEnglish = false,
}) {
  const [condition, setCondition] = useState('crossing');
  const [levelType, setLevelType] = useState('price'); // 'price' | 'sl' | 'tp'
  const [expiresAt, setExpiresAt] = useState('');
  const [note, setNote] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [priceInput, setPriceInput] = useState('');

  const effectivePrice = targetPrice ?? initialPrice;

  useEffect(() => {
    if (open) {
      const initP = (effectivePrice != null && effectivePrice !== '')
        ? String(effectivePrice)
        : (currentPrice != null && currentPrice !== '' ? String(currentPrice) : '');
      setPriceInput(initP);
      // Auto-détecter si le clic a été fait sur un Stop Loss ou un Take Profit du graphique
      if (alertsManager?.detectLevelType && initP) {
        const autoType = alertsManager.detectLevelType(initP, '', null);
        setLevelType(autoType);
        if (autoType === 'sl') setNote('Stop Loss (SL)');
        else if (autoType === 'tp') setNote('Take Profit (TP)');
        else setNote('');
      } else {
        setLevelType('price');
        setNote('');
      }
    }
  }, [open, effectivePrice, currentPrice, alertsManager]);

  if (!open) return null;

  const detectedType = levelType !== 'price'
    ? levelType
    : (alertsManager?.detectLevelType && priceInput ? alertsManager.detectLevelType(priceInput, note, null) : 'price');

  const handleSelectLevelType = (type) => {
    setLevelType(type);
    if (type === 'sl') {
      if (!note || note === 'Take Profit (TP)') setNote('Stop Loss (SL)');
      if (alertsManager?.getChartSlTpLevels) {
        const { slLevels } = alertsManager.getChartSlTpLevels();
        if (slLevels.length > 0) setPriceInput(String(slLevels[slLevels.length - 1]));
      }
    } else if (type === 'tp') {
      if (!note || note === 'Stop Loss (SL)') setNote('Take Profit (TP)');
      if (alertsManager?.getChartSlTpLevels) {
        const { tpLevels } = alertsManager.getChartSlTpLevels();
        if (tpLevels.length > 0) setPriceInput(String(tpLevels[tpLevels.length - 1]));
      }
    } else {
      if (note === 'Stop Loss (SL)' || note === 'Take Profit (TP)') setNote('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!priceInput) return;
    const finalType = levelType !== 'price' ? levelType : detectedType;
    const alertData = {
      targetPrice: priceInput,
      condition,
      levelType: finalType,
      triggerFrequency: 'once',
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      note: note || (finalType === 'sl' ? 'Stop Loss (SL)' : finalType === 'tp' ? 'Take Profit (TP)' : ''),
      notifyEmail,
    };
    try {
      if (alertsManager && typeof alertsManager.addAlert === 'function') {
        alertsManager.addAlert(alertData);
      } else if (typeof onCreateAlert === 'function') {
        await onCreateAlert(alertData);
      }
    } catch (err) {
      console.warn('Création alerte:', err?.message || err);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3">
      <div className="relative w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 text-slate-100 shadow-2xl p-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg ${
              detectedType === 'sl'
                ? 'bg-red-500/15 text-red-400'
                : detectedType === 'tp'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/10 text-amber-400'
            }`}>
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-slate-100">
                {detectedType === 'sl'
                  ? (isEnglish ? `Stop Loss Alert on ${symbol}` : `Alerte Stop Loss sur ${symbol}`)
                  : detectedType === 'tp'
                  ? (isEnglish ? `Take Profit Alert on ${symbol}` : `Alerte Take Profit sur ${symbol}`)
                  : (isEnglish ? `Add Alert on ${symbol}` : `Ajouter une alerte sur ${symbol}`)}
              </h3>
              <p className="text-xs text-slate-400">
                {isEnglish ? `Target price: ${priceInput}` : `Prix cible : ${priceInput}`}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-slate-800 text-slate-400 hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {/* Cible de l'alerte : Prix | Stop Loss (SL) | Take Profit (TP) */}
          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              {isEnglish ? 'Alert Type / Level' : "Niveau ciblé par l'alerte"}
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSelectLevelType('price')}
                className={`py-1.5 px-2 rounded-lg font-semibold border transition-colors ${
                  detectedType === 'price'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                {isEnglish ? '🔔 Price' : '🔔 Prix'}
              </button>
              <button
                type="button"
                onClick={() => handleSelectLevelType('sl')}
                className={`py-1.5 px-2 rounded-lg font-semibold border transition-colors ${
                  detectedType === 'sl'
                    ? 'bg-red-500/25 border-red-500 text-red-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-red-300'
                }`}
              >
                🛑 Stop Loss (SL)
              </button>
              <button
                type="button"
                onClick={() => handleSelectLevelType('tp')}
                className={`py-1.5 px-2 rounded-lg font-semibold border transition-colors ${
                  detectedType === 'tp'
                    ? 'bg-emerald-500/25 border-emerald-500 text-emerald-300'
                    : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-emerald-300'
                }`}
              >
                🎯 Take Profit (TP)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                {isEnglish ? 'Target Price' : 'Prix Cible'}
              </label>
              <input
                type="number"
                step="any"
                required
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-slate-100 focus:outline-none focus:border-amber-400 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-300 mb-1">
                {isEnglish ? 'Condition' : 'Condition'}
              </label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-slate-100 focus:outline-none focus:border-amber-400 text-xs"
              >
                <option value="crossing">{isEnglish ? 'Crossing (Croisement)' : 'Croisement'}</option>
                <option value="above">{isEnglish ? 'Crossing Up (Haussier ≥)' : 'Croisement haussier (≥)'}</option>
                <option value="below">{isEnglish ? 'Crossing Down (Baissier ≤)' : 'Croisement baissier (≤)'}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-300 mb-1">
              {isEnglish ? 'Message / Note (optional)' : 'Message / Note (optionnel)'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isEnglish ? 'e.g. Stop Loss, Take Profit, Key signal' : 'ex: Stop Loss, Take Profit, Signal clé'}
              className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-700 rounded text-slate-100 focus:outline-none focus:border-amber-400 text-xs"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] text-slate-300 pt-1">
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-0 w-3.5 h-3.5 accent-amber-500"
            />
            <Mail className="w-3.5 h-3.5 text-amber-400" />
            <span>{isEnglish ? 'Receive notification by email' : 'Recevoir une notification par email'}</span>
          </label>

          <div className="flex gap-2 pt-3 border-t border-slate-800">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="flex-1 border-slate-700 text-slate-300 hover:bg-slate-800 text-xs"
            >
              {isEnglish ? 'Cancel' : 'Annuler'}
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs"
            >
              {isEnglish ? 'Create Alert' : "Créer l'alerte"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Modal Table View (vue tabulaire OHLCV TradingView des bougies du graphique)
 */
export function ChartTableViewModal({ open, onClose, candles = [], symbol = '', digits = 5, isEnglish = false }) {
  if (!open) return null;
  const rows = Array.isArray(candles) ? [...candles].slice(-250).reverse() : [];

  const handleExportCsv = () => {
    try {
      const header = 'Time,Open,High,Low,Close,Volume\n';
      const body = rows.map((c) => {
        const ts = c.timestamp || (c.time ? c.time * 1000 : 0);
        const dt = ts ? new Date(ts).toISOString() : '';
        return `${dt},${c.open},${c.high},${c.low},${c.close},${c.volume ?? 0}`;
      }).join('\n');
      const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${String(symbol || 'chart').replace(/[^a-zA-Z0-9_-]/g, '_')}_table.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (_) {}
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 backdrop-blur-xs p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-xl border bg-popover text-popover-foreground shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-primary" />
            <span className="text-sm font-bold">
              {isEnglish ? `Table view — ${symbol}` : `Vue tableau — ${symbol}`}
            </span>
            <span className="text-xs text-muted-foreground">({rows.length} {isEnglish ? 'bars' : 'bougies'})</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={handleExportCsv}>
              CSV
            </Button>
            <button type="button" onClick={onClose} className="p-1 rounded hover:bg-muted">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto">
          <table className="w-full text-xs font-mono border-collapse">
            <thead className="sticky top-0 bg-muted/95 backdrop-blur border-b text-left text-[11px] text-muted-foreground">
              <tr>
                <th className="py-2 px-3">{isEnglish ? 'Date / Time' : 'Date / Heure'}</th>
                <th className="py-2 px-2 text-right">Open</th>
                <th className="py-2 px-2 text-right">High</th>
                <th className="py-2 px-2 text-right">Low</th>
                <th className="py-2 px-2 text-right">Close</th>
                <th className="py-2 px-3 text-right">Vol</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c, idx) => {
                const ts = c.timestamp || (c.time ? c.time * 1000 : 0);
                const isUp = Number(c.close) >= Number(c.open);
                return (
                  <tr key={`${ts}-${idx}`} className="border-b border-border/40 hover:bg-muted/40">
                    <td className="py-1.5 px-3 text-muted-foreground whitespace-nowrap">
                      {ts ? new Date(ts).toLocaleString(isEnglish ? 'en-US' : 'fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                    </td>
                    <td className="py-1.5 px-2 text-right">{Number(c.open).toFixed(digits)}</td>
                    <td className="py-1.5 px-2 text-right text-emerald-500">{Number(c.high).toFixed(digits)}</td>
                    <td className="py-1.5 px-2 text-right text-red-500">{Number(c.low).toFixed(digits)}</td>
                    <td className={`py-1.5 px-2 text-right font-bold ${isUp ? 'text-emerald-500' : 'text-red-500'}`}>
                      {Number(c.close).toFixed(digits)}
                    </td>
                    <td className="py-1.5 px-3 text-right text-muted-foreground">{Math.round(c.volume || 0)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * Dialogue rapide d'ordre pré-rempli depuis le clic droit ("Add order on SYMBOL at PRICE...")
 */
export function ChartQuickOrderModal({
  open,
  onClose,
  symbol = '',
  initialPrice = null,
  currentPrice = null,
  digits = 5,
  onSubmitOrder,
  isEnglish = false,
}) {
  const [side, setSide] = useState('BUY');
  const [orderKind, setOrderKind] = useState('limit'); // 'limit' | 'stop' | 'market'
  const [price, setPrice] = useState('');
  const [volume, setVolume] = useState('1');
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const pNum = Number(initialPrice);
    const curNum = Number(currentPrice);
    if (Number.isFinite(pNum) && pNum > 0) {
      setPrice(pNum.toFixed(digits));
      if (Number.isFinite(curNum) && curNum > 0) {
        if (pNum < curNum) {
          setSide('BUY');
          setOrderKind('limit');
        } else {
          setSide('SELL');
          setOrderKind('limit');
        }
      }
    }
    setSl('');
    setTp('');
  }, [open, initialPrice, currentPrice, digits]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const vol = Math.max(0.01, Number(volume) || 1);
    const targetP = Number(price);
    if (orderKind !== 'market' && (!Number.isFinite(targetP) || targetP <= 0)) return;
    setSubmitting(true);
    try {
      const pendingType = orderKind === 'market'
        ? null
        : `${side}_${orderKind.toUpperCase()}`; // BUY_LIMIT / BUY_STOP / SELL_LIMIT / SELL_STOP
      await onSubmitOrder?.({
        mode: orderKind === 'market' ? 'market' : 'pending',
        side: side.toLowerCase(),
        pendingType,
        volume: vol,
        price: targetP,
        sl: sl ? Number(sl) : null,
        tp: tp ? Number(tp) : null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 backdrop-blur-xs p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border bg-popover text-popover-foreground shadow-2xl p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-2">
          <span className="text-sm font-bold">
            {isEnglish ? `New Order — ${symbol}` : `Nouvel ordre — ${symbol}`}
          </span>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-muted">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`h-8 rounded-md font-bold transition-colors ${side === 'BUY' ? 'bg-emerald-600 text-white' : 'border hover:bg-muted'}`}
            >
              Buy
            </button>
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`h-8 rounded-md font-bold transition-colors ${side === 'SELL' ? 'bg-red-600 text-white' : 'border hover:bg-muted'}`}
            >
              Sell
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {['limit', 'stop', 'market'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setOrderKind(k)}
                className={`h-7 rounded-md font-semibold capitalize ${orderKind === k ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted'}`}
              >
                {k === 'market' ? (isEnglish ? 'Market' : 'Marché') : k}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {orderKind !== 'market' && (
              <div>
                <label className="text-[11px] text-muted-foreground block mb-1">{isEnglish ? 'Price' : 'Prix'}</label>
                <input
                  type="number"
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full h-8 rounded-md border bg-background px-2 font-mono"
                />
              </div>
            )}
            <div className={orderKind === 'market' ? 'col-span-2' : ''}>
              <label className="text-[11px] text-muted-foreground block mb-1">{isEnglish ? 'Units / Lots' : 'Volume (Lot)'}</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                className="w-full h-8 rounded-md border bg-background px-2 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-red-500 block mb-1">Stop Loss</label>
              <input
                type="number"
                step="any"
                value={sl}
                onChange={(e) => setSl(e.target.value)}
                placeholder={isEnglish ? 'Optional' : 'Optionnel'}
                className="w-full h-8 rounded-md border border-red-500/40 bg-background px-2 font-mono"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-emerald-500 block mb-1">Take Profit</label>
              <input
                type="number"
                step="any"
                value={tp}
                onChange={(e) => setTp(e.target.value)}
                placeholder={isEnglish ? 'Optional' : 'Optionnel'}
                className="w-full h-8 rounded-md border border-emerald-500/40 bg-background px-2 font-mono"
              />
            </div>
          </div>
          <Button type="submit" disabled={submitting} className="w-full h-9 font-bold">
            {side} {volume} {symbol} {orderKind !== 'market' ? `@ ${price} ${orderKind}` : ''}
          </Button>
        </form>
      </div>
    </div>
  );
}

/**
 * Menu contextuel TradingView exact au clic droit sur le graphique.
 * Contient toutes les actions : Reset chart view, Copy price, Paste, Add alert, Buy limit/stop, Sell stop/limit,
 * Add order, Lock vertical cursor line by time, Table view, Object tree, Chart template >, Remove N drawings, Settings...
 */
export function ChartContextMenu({
  menu,
  onClose,
  chartRef,
  overlayManager,
  currentPrice,
  onAddAlert,
  onPlaceQuickOrder,
  onOpenOrderDialog,
  onOpenTableView,
  onOpenObjectTree,
  onOpenSettings,
  lockCursorTime = false,
  onToggleLockCursorTime,
  chartColors,
  onApplyStyles,
  onApplyPreset,
  onResetStyles,
  isEnglish = false,
}) {
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [savedTemplates, setSavedTemplates] = useState(() => {
    try {
      const raw = localStorage.getItem('lfx_chart_templates_v1');
      return raw ? JSON.parse(raw) : [];
    } catch (_) { return []; }
  });

  useEffect(() => {
    if (!menu?.visible) setTemplateMenuOpen(false);
  }, [menu?.visible]);

  if (!menu || !menu.visible) return null;

  const shortSym = String(menu.symbol || 'CHART').replace(/\s*\/\s*/g, '').replace(/^frx/i, '').replace(/^cry/i, '').toUpperCase();
  const formattedPrice = menu.formattedPrice || (menu.price != null ? String(menu.price) : '0.00');
  const priceNum = Number(menu.price);
  const marketNum = Number(currentPrice);
  const hasMarket = Number.isFinite(marketNum) && marketNum > 0 && Number.isFinite(priceNum);

  const buyOrderKind = hasMarket ? (priceNum < marketNum ? 'limit' : 'stop') : 'limit';
  const sellOrderKind = hasMarket ? (priceNum > marketNum ? 'limit' : 'stop') : 'stop';
  const drawingsCount = overlayManager?.drawingCount ?? 0;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const menuLeft = Math.max(8, Math.min(menu.x, vw - 295));
  const menuTop = Math.max(8, Math.min(menu.y, vh - 460));
  const subMenuOnLeft = menuLeft + 295 + 195 > vw;

  const itemCls =
    'flex w-full items-center justify-between gap-3 px-3 py-1.5 text-[12.5px] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 text-left transition-colors cursor-pointer';

  const handleResetView = () => {
    const chart = chartRef?.current;
    if (chart) {
      try {
        chart.setBarSpace?.(6);
        chart.scrollToRealTime?.(150);
        resetPriceY(chart);
      } catch (_) {}
    }
    onClose();
  };

  const handleCopyPrice = () => {
    try {
      localStorage.setItem('lfx_copied_price_v1', formattedPrice);
      navigator.clipboard?.writeText?.(formattedPrice).catch(() => {});
      toast.success(isEnglish ? `Copied price ${formattedPrice}` : `Prix copié : ${formattedPrice}`);
    } catch (_) {}
    onClose();
  };

  const handlePaste = () => {
    const pasted = overlayManager?.pasteCopiedOverlay?.(menu.point || (menu.price != null ? { value: menu.price } : null));
    if (pasted) {
      toast.success(isEnglish ? 'Drawing pasted on chart' : 'Outil collé sur le graphique');
    } else {
      const copiedPrice = localStorage.getItem('lfx_copied_price_v1');
      if (copiedPrice) {
        toast.info(isEnglish ? `Copied price: ${copiedPrice}` : `Prix dans le presse-papier : ${copiedPrice}`);
      } else {
        toast.info(isEnglish ? 'Clipboard is empty' : 'Le presse-papier est vide');
      }
    }
    onClose();
  };

  const handleSaveChartTemplate = () => {
    const name = window.prompt(isEnglish ? 'Chart template name:' : 'Nom du modèle de graphique :', `Template ${savedTemplates.length + 1}`);
    if (!name?.trim()) return;
    const next = [...savedTemplates, { id: String(Date.now()), name: name.trim(), styles: chartColors }];
    setSavedTemplates(next);
    try { localStorage.setItem('lfx_chart_templates_v1', JSON.stringify(next)); } catch (_) {}
    toast.success(isEnglish ? 'Chart template saved' : 'Modèle de graphique enregistré');
    onClose();
  };

  return (
    <div
      data-chart-dropdown
      className="fixed z-[125] w-[286px] max-h-[86vh] overflow-visible rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.16)] py-1.5 select-none animate-in fade-in zoom-in-95 duration-75"
      style={{ top: `${menuTop}px`, left: `${menuLeft}px` }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 1. Reset chart view */}
      <button type="button" onClick={handleResetView} className={itemCls}>
        <span className="flex items-center gap-2.5">
          <RotateCcw className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
          <span>Reset chart view</span>
        </span>
        <span className="text-[11px] text-slate-400">Alt + R</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      {/* 2. Copy price & Paste */}
      <button type="button" onClick={handleCopyPrice} className={itemCls}>
        <span className="flex items-center gap-2.5">
          <span className="w-4 shrink-0" />
          <span className="font-normal">Copy price <span className="font-mono">{formattedPrice}</span></span>
        </span>
      </button>

      <button type="button" onClick={handlePaste} className={itemCls}>
        <span className="flex items-center gap-2.5">
          <span className="w-4 shrink-0" />
          <span>Paste</span>
        </span>
        <span className="text-[11px] text-slate-400">Ctrl + V</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      {/* 3. Alert & Trading Order shortcuts */}
      <button
        type="button"
        onClick={() => { onAddAlert?.(menu.price); onClose(); }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <BellRing className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0" />
          <span className="truncate">Add alert on {shortSym} at {formattedPrice}...</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Alt + A</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onPlaceQuickOrder?.({
            side: 'BUY',
            orderKind: buyOrderKind,
            pendingType: buyOrderKind === 'limit' ? 'BUY_LIMIT' : 'BUY_STOP',
            volume: 1,
            price: menu.price,
          });
          onClose();
        }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <ChevronUp className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0" />
          <span className="truncate">Buy 1 {shortSym} @ {formattedPrice} {buyOrderKind}</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Alt + Shift + B</span>
      </button>

      <button
        type="button"
        onClick={() => {
          onPlaceQuickOrder?.({
            side: 'SELL',
            orderKind: sellOrderKind,
            pendingType: sellOrderKind === 'limit' ? 'SELL_LIMIT' : 'SELL_STOP',
            volume: 1,
            price: menu.price,
          });
          onClose();
        }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <ChevronDown className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0" />
          <span className="truncate">Sell 1 {shortSym} @ {formattedPrice} {sellOrderKind}</span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => { onOpenOrderDialog?.(menu.price); onClose(); }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <TrendingUp className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0" />
          <span className="truncate">Add order on {shortSym} at {formattedPrice}...</span>
        </span>
        <span className="text-[11px] text-slate-400 shrink-0">Shift + T</span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      {/* 4. Lock vertical cursor line by time */}
      <button
        type="button"
        onClick={() => { onToggleLockCursorTime?.(menu); onClose(); }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5">
          {lockCursorTime ? (
            <Check className="w-4 h-4 text-primary shrink-0" />
          ) : (
            <span className="w-4 shrink-0" />
          )}
          <span className={lockCursorTime ? 'font-semibold text-primary' : ''}>Lock vertical cursor line by time</span>
        </span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      {/* 5. Table view, Object tree, Chart template > */}
      <button
        type="button"
        onClick={() => { onOpenTableView?.(); onClose(); }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5">
          <span className="w-4 shrink-0" />
          <span>Table view</span>
        </span>
      </button>

      <button
        type="button"
        onClick={() => { onOpenObjectTree?.(); onClose(); }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5">
          <span className="w-4 shrink-0" />
          <span>Object tree</span>
        </span>
      </button>

      <div
        className="relative"
        onMouseEnter={() => setTemplateMenuOpen(true)}
        onMouseLeave={() => setTemplateMenuOpen(false)}
      >
        <button
          type="button"
          onClick={() => setTemplateMenuOpen((v) => !v)}
          className={itemCls}
        >
          <span className="flex items-center gap-2.5">
            <span className="w-4 shrink-0" />
            <span>Chart template</span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-500" />
        </button>

        {templateMenuOpen && (
          <div
            className={`absolute top-0 ${subMenuOnLeft ? 'right-full mr-1' : 'left-full ml-1'} w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 z-[130]`}
          >
            <button
              type="button"
              onClick={handleSaveChartTemplate}
              className="flex w-full items-center px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium"
            >
              Save As...
            </button>
            <button
              type="button"
              onClick={() => { onResetStyles?.(); toast.success(isEnglish ? 'Default template applied' : 'Modèle par défaut appliqué'); onClose(); }}
              className="flex w-full items-center px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
            >
              Apply Default
            </button>
            <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
            {Array.isArray(DEFAULT_CHART_PRESETS) && DEFAULT_CHART_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onApplyPreset?.(preset.id);
                  toast.success(preset.name);
                  onClose();
                }}
                className="flex w-full items-center justify-between px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left truncate"
              >
                <span className="truncate">{preset.name}</span>
              </button>
            ))}
            {savedTemplates.length > 0 && (
              <>
                <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
                {savedTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      if (tpl.styles) onApplyStyles?.(tpl.styles);
                      toast.success(tpl.name);
                      onClose();
                    }}
                    className="flex w-full items-center px-3 py-1.5 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-medium text-primary truncate"
                  >
                    {tpl.name}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      {/* 6. Remove N drawings */}
      <button
        type="button"
        onClick={() => {
          overlayManager?.deleteAllDrawings?.();
          onClose();
        }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5">
          <span className="w-4 shrink-0" />
          <span>{drawingsCount > 0 ? `Remove ${drawingsCount} ${drawingsCount === 1 ? 'drawing' : 'drawings'}` : 'Remove drawings'}</span>
        </span>
      </button>

      <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

      {/* 7. Settings... */}
      <button
        type="button"
        onClick={() => { onOpenSettings?.(); onClose(); }}
        className={itemCls}
      >
        <span className="flex items-center gap-2.5">
          <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
          <span>Settings...</span>
        </span>
      </button>
    </div>
  );
}
