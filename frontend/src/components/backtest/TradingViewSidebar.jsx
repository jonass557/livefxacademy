import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Crosshair, Slash, AlignJustify, TrendingUp, Paintbrush, Type, Heart,
  Sparkles, Ruler, ZoomIn, Magnet, Lock, Unlock, Eye, EyeOff, Trash2,
  ChevronRight, Eraser, MousePointer, Circle, Check, Star, GripVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguageStore } from '../../store/languageStore';
import { useDraggableToolbar } from './useDraggableToolbar';

// ---- Données complètes : Icônes, Emojis & Stickers TradingView ----
const TV_ICONS_DATA = {
  'GESTURES & SMILEYS': ['👍', '👎', '☝️', '👇', '👈', '👉', '👤', '✊', '👊', '☺', '😐', '☹', '🚶'],
  'SYMBOLS & FLAGS': [
    '🏳', '🏁', '⚑', '♥', '★', '☆', '☑', '✔', '✖',
    '⏻', '📶', '🔄', '↻', '◎', '📍', '✔', '➕', '➖',
    '✖', '❓', '✔', 'ℹ', '🎯', '⊗', '⊘', '🚫', '✚',
    '—', '✱', '❗', '⚠', '👁', '🙈', '💬', '♡', '✹',
    '🗯', '◌', '●', '★', '➤', '⭕', '?', 'i', '!',
    '◎', '🐙', '🐧', '🍏',
  ],
  'NATURE': ['🍃', '☀', '🌙', '🐞', '⚡', '🔥', '💧', '❄', '🌈'],
  'CURRENCY': ['€', '£', '$', '₹', '¥', '₽', '₩', '₺', '₿'],
  'OBJECTS': ['🍸', '🔍', '🔎', '🏠', '🕒', '📷', '⚙', '💧', '🎁', '✈', '⏸', '📊', '🔔', '✏', '📣', '🔒', '🔑', '📌'],
};

const TV_EMOJIS_DATA = {
  'SMILES & PEOPLE': [
    '😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊',
    '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗',
    '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐',
    '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟',
    '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢',
    '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶',
    '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫',
    '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧',
    '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴',
    '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈',
    '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽',
    '👾', '🤖', '🎃', '😺', '😸', '😹', '😻', '😼', '😽',
    '🙀', '😿', '😾', '👋', '🤚', '🖐️', '✋', '🖖', '👌',
    '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆',
    '👇', '☝️', '👍', '👎', '✊', '👊', '👏', '🙌', '🙏',
  ],
  'TRADING & OBJECTS': [
    '📈', '📉', '💹', '💰', '💵', '💴', '💶', '💷', '💸',
    '💳', '🪙', '💎', '🏦', '🚀', '🛸', '🎯', '🏆', '🥇',
    '⚡', '🔥', '💥', '⭐', '🌟', '✨', '🔔', '⏰', '📌',
    '📍', '🔑', '🔒', '🔓', '⚠️', '✅', '❌', '🛑', '🚩',
    '🏁', '🏴', '🏳️', '🐂', '🐻', '🐋', '🦈', '🦅', '🦁',
  ],
};

const TV_STICKERS_DATA = [
  { id: 'elon_rocket', text: '🚀 MOON', bg: '#2563eb' },
  { id: 'btc_king', text: '₿ KING', bg: '#f59e0b' },
  { id: 'doge_fly', text: '🐕 FLY', bg: '#ea580c' },
  { id: 'money_skull', text: '💀 $.$', bg: '#db2777' },
  { id: 'yolo', text: '🏆 YOLO', bg: '#16a34a' },
  { id: 'whale', text: '🐋 Whale', bg: '#0284c7' },
  { id: 'wagmi', text: '💎 WAGMI', bg: '#0d9488' },
  { id: 'tendies', text: '🍗 Tendies', bg: '#dc2626' },
  { id: 'short', text: '⚖️ Short', bg: '#e11d48' },
  { id: 'rugged', text: '💸 Rugged', bg: '#7c3aed' },
  { id: 'shill', text: '🐴 SHILL', bg: '#65a30d' },
  { id: 'rekt', text: '☠️ REKT', bg: '#b91c1c' },
  { id: 'no_sell', text: '🚫 SELL', bg: '#ca8a04' },
  { id: 'paper_hand', text: '🧻 HANDS', bg: '#ec4899' },
  { id: 'og', text: '🛡 OG', bg: '#6d28d9' },
  { id: 'hodl', text: '💎 HODL', bg: '#1d4ed8' },
  { id: 'bullish', text: '🐂 BULL', bg: '#15803d' },
  { id: 'bearish', text: '🐻 BEAR', bg: '#991b1b' },
];

// Définition des groupes et outils exacts de la sidebar TradingView
const SIDEBAR_GROUPS = [
  {
    id: 'cursor',
    label: 'Cross',
    sections: [
      {
        title: null,
        items: [
          { id: 'cross', label: 'Cross', type: 'cursor' },
          { id: 'dot', label: 'Dot', type: 'cursor' },
          { id: 'arrow_cursor', label: 'Arrow', type: 'cursor' },
          { id: 'demonstration', label: 'Demonstration', type: 'cursor' },
          { id: 'eraser', label: 'Eraser', shortcut: 'Alt + E', type: 'eraser' },
        ],
      },
    ],
  },
  {
    id: 'trendline',
    label: 'Trendline tools',
    sections: [
      {
        title: 'LINES',
        items: [
          { id: 'segment', label: 'Trendline', shortcut: 'Alt + T', overlay: 'segment' },
          { id: 'rayLine', label: 'Ray', overlay: 'rayLine' },
          { id: 'infoLine', label: 'Info line', overlay: 'infoLine' },
          { id: 'extendedLine', label: 'Extended line', overlay: 'extendedLine' },
          { id: 'trendAngle', label: 'Trend angle', overlay: 'infoLine' },
          { id: 'horizontalStraightLine', label: 'Horizontal line', shortcut: 'Alt + H', overlay: 'horizontalStraightLine' },
          { id: 'horizontalRayLine', label: 'Horizontal ray', shortcut: 'Alt + J', overlay: 'horizontalRayLine' },
          { id: 'verticalStraightLine', label: 'Vertical line', shortcut: 'Alt + V', overlay: 'verticalStraightLine' },
          { id: 'crossLine', label: 'Crossline', shortcut: 'Alt + C', overlay: 'crossLine' },
        ],
      },
      {
        title: 'CHANNELS',
        items: [
          { id: 'parallelStraightLine', label: 'Parallel channel', overlay: 'parallelStraightLine' },
          { id: 'regressionTrend', label: 'Regression trend', overlay: 'parallelStraightLine' },
          { id: 'flatTopBottom', label: 'Flat top/bottom', overlay: 'parallelStraightLine' },
          { id: 'disjointChannel', label: 'Disjoint channel', overlay: 'parallelStraightLine' },
        ],
      },
      {
        title: 'PITCHFORKS',
        items: [
          { id: 'pitchfork', label: 'Pitchfork', overlay: 'pitchfork' },
          { id: 'schiffPitchfork', label: 'Schiff pitchfork', overlay: 'pitchfork' },
          { id: 'modSchiffPitchfork', label: 'Modified Schiff pitchfork', overlay: 'pitchfork' },
          { id: 'insidePitchfork', label: 'Inside pitchfork', overlay: 'pitchfork' },
        ],
      },
    ],
  },
  {
    id: 'fib',
    label: 'Gann and Fibonacci tools',
    sections: [
      {
        title: 'FIBONACCI',
        items: [
          { id: 'fibonacciLine', label: 'Fib retracement', shortcut: 'Alt + F', overlay: 'fibonacciLine' },
          { id: 'fibExtension', label: 'Trend-based fib extension', overlay: 'fibonacciLine' },
          { id: 'fibChannel', label: 'Fib channel', overlay: 'parallelStraightLine' },
          { id: 'fibTimeZone', label: 'Fib time zone', overlay: 'fibonacciLine' },
          { id: 'fibFan', label: 'Fib speed resistance fan', overlay: 'pitchfork' },
          { id: 'fibTime', label: 'Trend-based fib time', overlay: 'fibonacciLine' },
          { id: 'fibCircles', label: 'Fib circles', overlay: 'circleOverlay' },
          { id: 'fibSpiral', label: 'Fib spiral', overlay: 'circleOverlay' },
          { id: 'fibArcs', label: 'Fib speed resistance arcs', overlay: 'circleOverlay' },
          { id: 'fibWedge', label: 'Fib wedge', overlay: 'triangleShape' },
          { id: 'pitchfan', label: 'Pitchfan', overlay: 'pitchfork' },
        ],
      },
      {
        title: 'GANN',
        items: [
          { id: 'gannBox', label: 'Gann box', overlay: 'gannBox' },
          { id: 'gannSquareFixed', label: 'Gann square fixed', overlay: 'gannBox' },
          { id: 'gannSquare', label: 'Gann square', overlay: 'gannBox' },
          { id: 'gannFan', label: 'Gann fan', overlay: 'pitchfork' },
        ],
      },
    ],
  },
  {
    id: 'patterns',
    label: 'Patterns & Elliott',
    sections: [
      {
        title: 'CHART PATTERNS',
        items: [
          { id: 'xabcdPattern', label: 'XABCD pattern', overlay: 'xabcdPattern', extendData: { labels: ['X', 'A', 'B', 'C', 'D'] } },
          { id: 'cypherPattern', label: 'Cypher pattern', overlay: 'xabcdPattern', extendData: { labels: ['X', 'A', 'B', 'C', 'D'] } },
          { id: 'headAndShoulders', label: 'Head and shoulders', overlay: 'xabcdPattern', extendData: { labels: ['LS', 'N1', 'H', 'N2', 'RS'] } },
          { id: 'abcdPattern', label: 'ABCD pattern', overlay: 'xabcdPattern', extendData: { labels: ['A', 'B', 'C', 'D'] } },
          { id: 'trianglePattern', label: 'Triangle pattern', overlay: 'triangleShape' },
          { id: 'threeDrives', label: 'Three drives pattern', overlay: 'xabcdPattern', extendData: { labels: ['0', '1', '2', '3', '4'] } },
        ],
      },
      {
        title: 'ELLIOTT WAVES',
        items: [
          { id: 'elliottImpulse', label: 'Elliott impulse wave (1·2·3·4·5)', overlay: 'elliottImpulse' },
          { id: 'elliottCorrection', label: 'Elliott correction wave (A·B·C)', overlay: 'elliottCorrection' },
          { id: 'elliottTriangle', label: 'Elliott triangle wave (A·B·C·D·E)', overlay: 'xabcdPattern', extendData: { labels: ['A', 'B', 'C', 'D', 'E'] } },
          { id: 'elliottDoubleCombo', label: 'Elliott double combo wave (W·X·Y)', overlay: 'elliottCorrection' },
          { id: 'elliottTripleCombo', label: 'Elliott triple combo wave (W·X·Y·X·Z)', overlay: 'xabcdPattern', extendData: { labels: ['W', 'X', 'Y', 'X', 'Z'] } },
        ],
      },
      {
        title: 'CYCLES',
        items: [
          { id: 'cyclicLines', label: 'Cyclic lines', overlay: 'verticalStraightLine' },
          { id: 'timeCycles', label: 'Time cycles', overlay: 'circleOverlay' },
          { id: 'sineLine', label: 'Sine line', overlay: 'path' },
        ],
      },
    ],
  },
  {
    id: 'forecast',
    label: 'Forecasting & Measurement',
    sections: [
      {
        title: 'FORECASTING',
        items: [
          { id: 'positionLong', label: 'Long position', shortcut: 'Alt + L', overlay: 'positionLong' },
          { id: 'positionShort', label: 'Short position', shortcut: 'Alt + S', overlay: 'positionShort' },
          { id: 'positionForecast', label: 'Position forecast', overlay: 'positionLong' },
          { id: 'barsPattern', label: 'Bars pattern', overlay: 'rect' },
          { id: 'ghostFeed', label: 'Ghost feed', overlay: 'path' },
          { id: 'sector', label: 'Sector', overlay: 'circleOverlay' },
        ],
      },
      {
        title: 'VOLUME-BASED',
        items: [
          { id: 'anchoredVwap', label: 'Anchored VWAP', overlay: 'rayLine' },
          { id: 'fixedRangeVp', label: 'Fixed range volume profile', overlay: 'rect' },
          { id: 'anchoredVp', label: 'Anchored volume profile', overlay: 'rect' },
        ],
      },
      {
        title: 'MEASURERS',
        items: [
          { id: 'priceRange', label: 'Price range', overlay: 'measureRange' },
          { id: 'dateRange', label: 'Date range', overlay: 'measureRange' },
          { id: 'datePriceRange', label: 'Date and price range', overlay: 'measureRange' },
        ],
      },
    ],
  },
  {
    id: 'brush',
    label: 'Brushes & Shapes',
    sections: [
      {
        title: 'BRUSHES',
        items: [
          { id: 'brush', label: 'Brush', shortcut: 'Alt + B', overlay: 'brush' },
          { id: 'highlighter', label: 'Highlighter', shortcut: 'Alt + G', overlay: 'highlighter' },
        ],
      },
      {
        title: 'ARROWS',
        items: [
          { id: 'arrowMarker', label: 'Arrow marker', overlay: 'arrowMarker' },
          { id: 'arrow', label: 'Arrow', overlay: 'arrow' },
          { id: 'arrowUp', label: 'Arrow mark up', overlay: 'arrowUp' },
          { id: 'arrowDown', label: 'Arrow mark down', overlay: 'arrowDown' },
        ],
      },
      {
        title: 'SHAPES',
        items: [
          { id: 'rect', label: 'Rectangle', shortcut: 'Alt + R', overlay: 'rect' },
          { id: 'rotatedRect', label: 'Rotated rectangle', overlay: 'rect' },
          { id: 'path', label: 'Path', shortcut: 'Alt + P', overlay: 'path' },
          { id: 'circleOverlay', label: 'Circle', overlay: 'circleOverlay' },
          { id: 'ellipse', label: 'Ellipse', overlay: 'circleOverlay' },
          { id: 'polyline', label: 'Polyline', overlay: 'path' },
          { id: 'triangleShape', label: 'Triangle', overlay: 'triangleShape' },
          { id: 'arc', label: 'Arc', overlay: 'segment' },
        ],
      },
    ],
  },
  {
    id: 'text',
    label: 'Annotation tools',
    sections: [
      {
        title: 'TEXT AND NOTES',
        items: [
          { id: 'text', label: 'Text', shortcut: 'Alt + X', overlay: 'text', extendData: { isNew: true, text: '' } },
          { id: 'note', label: 'Note', overlay: 'text', extendData: { isNew: true, text: 'Note' } },
          { id: 'priceNote', label: 'Price note', overlay: 'priceLine' },
          { id: 'pin', label: 'Pin', overlay: 'arrowMarker' },
          { id: 'table', label: 'Table', overlay: 'rect' },
          { id: 'callout', label: 'Callout', overlay: 'text', extendData: { isNew: true, text: 'Callout' } },
          { id: 'comment', label: 'Comment', overlay: 'text', extendData: { isNew: true, text: 'Comment' } },
          { id: 'priceLabel', label: 'Price label', overlay: 'priceLine' },
          { id: 'signpost', label: 'Signpost', overlay: 'text', extendData: { isNew: true, text: '★' } },
          { id: 'flagMark', label: 'Flag mark', overlay: 'stickerIcon', extendData: { icon: '🚩', fontSize: 22 } },
        ],
      },
      {
        title: 'CONTENT',
        items: [
          { id: 'image', label: 'Image', overlay: 'stickerIcon', extendData: { icon: '🖼', fontSize: 24 } },
          { id: 'post', label: 'Post', overlay: 'text', extendData: { isNew: true, text: 'Post' } },
          { id: 'idea', label: 'Idea', overlay: 'stickerIcon', extendData: { icon: '💡', fontSize: 24 } },
        ],
      },
    ],
  },
];

// ---- Icônes SVG TradingView exactes pour chaque outil des sous-menus ----
function ToolMenuIcon({ id }) {
  const props = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round', className: 'shrink-0 opacity-85' };
  switch (id) {
    // Cursor
    case 'cross':
      return <svg {...props}><path d="M12 3v6M12 15v6M3 12h6M15 12h6" /></svg>;
    case 'dot':
      return <svg {...props}><circle cx="12" cy="12" r="2.5" fill="currentColor" /></svg>;
    case 'arrow_cursor':
      return <svg {...props}><path d="M5 3l14 9-6 1.5-2.5 5.5z" /></svg>;
    case 'demonstration':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M9.5 8.5l7 3.5-4.5 1.5-1.5 4.5z" /></svg>;
    case 'eraser':
      return <svg {...props}><path d="M20 20H7L3 16c-.6-.6-.6-1.5 0-2.1l10-10c.6-.6 1.5-.6 2.1 0l5.9 5.9c.6.6.6 1.5 0 2.1L14 19" /><path d="M9 10l5 5" /></svg>;

    // Lines
    case 'segment':
      return <svg {...props}><line x1="5" y1="19" x2="19" y2="5" /><circle cx="5" cy="19" r="2" fill="var(--background, #fff)" /><circle cx="19" cy="5" r="2" fill="var(--background, #fff)" /></svg>;
    case 'rayLine':
      return <svg {...props}><line x1="4" y1="20" x2="20" y2="4" /><circle cx="5" cy="19" r="2" fill="var(--background, #fff)" /><circle cx="12" cy="12" r="2" fill="var(--background, #fff)" /></svg>;
    case 'infoLine':
      return <svg {...props}><line x1="4" y1="18" x2="16" y2="6" /><circle cx="5" cy="17" r="1.8" fill="var(--background, #fff)" /><circle cx="15" cy="7" r="1.8" fill="var(--background, #fff)" /><rect x="13" y="14" width="7" height="5" rx="1" /></svg>;
    case 'extendedLine':
      return <svg {...props}><line x1="3" y1="21" x2="21" y2="3" /><circle cx="9" cy="15" r="1.8" fill="var(--background, #fff)" /><circle cx="15" cy="9" r="1.8" fill="var(--background, #fff)" /></svg>;
    case 'trendAngle':
      return <svg {...props}><line x1="4" y1="18" x2="20" y2="18" /><line x1="4" y1="18" x2="17" y2="6" /><path d="M11 18a7 7 0 0 0-2.2-5" /><circle cx="17" cy="6" r="1.8" fill="var(--background, #fff)" /></svg>;
    case 'horizontalStraightLine':
      return <svg {...props}><line x1="3" y1="12" x2="21" y2="12" /><circle cx="12" cy="12" r="2" fill="var(--background, #fff)" /></svg>;
    case 'horizontalRayLine':
      return <svg {...props}><line x1="6" y1="12" x2="21" y2="12" /><circle cx="5" cy="12" r="2" fill="var(--background, #fff)" /></svg>;
    case 'verticalStraightLine':
      return <svg {...props}><line x1="12" y1="3" x2="12" y2="21" /><circle cx="12" cy="12" r="2" fill="var(--background, #fff)" /></svg>;
    case 'crossLine':
      return <svg {...props}><line x1="3" y1="12" x2="21" y2="12" /><line x1="12" y1="3" x2="12" y2="21" /><circle cx="12" cy="12" r="2" fill="var(--background, #fff)" /></svg>;

    // Channels
    case 'parallelStraightLine':
      return <svg {...props}><line x1="4" y1="15" x2="16" y2="4" /><line x1="8" y1="20" x2="20" y2="9" /><circle cx="7" cy="12" r="1.5" /><circle cx="14" cy="14" r="1.5" /></svg>;
    case 'regressionTrend':
      return <svg {...props}><line x1="4" y1="14" x2="17" y2="4" /><line x1="7" y1="20" x2="20" y2="10" /><line x1="5" y1="17" x2="19" y2="7" strokeDasharray="2 2" /></svg>;
    case 'flatTopBottom':
      return <svg {...props}><line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="18" x2="20" y2="12" /><circle cx="5" cy="7" r="1.5" /><circle cx="5" cy="18" r="1.5" /></svg>;
    case 'disjointChannel':
      return <svg {...props}><line x1="4" y1="9" x2="20" y2="5" /><line x1="4" y1="15" x2="20" y2="19" /><circle cx="5" cy="9" r="1.5" /><circle cx="5" cy="15" r="1.5" /></svg>;

    // Pitchforks
    case 'pitchfork':
    case 'schiffPitchfork':
    case 'modSchiffPitchfork':
    case 'insidePitchfork':
      return <svg {...props}><line x1="4" y1="20" x2="18" y2="6" /><line x1="6" y1="12" x2="16" y2="3" /><line x1="12" y1="18" x2="21" y2="9" /><line x1="6" y1="12" x2="12" y2="18" /></svg>;

    // Fibonacci & Gann
    case 'fibonacciLine':
    case 'fibExtension':
    case 'fibTime':
      return <svg {...props}><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="11" x2="21" y2="11" /><line x1="3" y1="16" x2="21" y2="16" /><line x1="3" y1="20" x2="21" y2="20" /><circle cx="17" cy="6" r="1.5" fill="var(--background, #fff)" /><circle cx="7" cy="20" r="1.5" fill="var(--background, #fff)" /></svg>;
    case 'fibChannel':
      return <svg {...props}><line x1="4" y1="12" x2="16" y2="4" /><line x1="6" y1="16" x2="18" y2="8" /><line x1="8" y1="20" x2="20" y2="12" /></svg>;
    case 'fibTimeZone':
      return <svg {...props}><line x1="5" y1="4" x2="5" y2="20" /><line x1="9" y1="4" x2="9" y2="20" /><line x1="14" y1="4" x2="14" y2="20" /><line x1="20" y1="4" x2="20" y2="20" /></svg>;
    case 'fibFan':
    case 'gannFan':
    case 'pitchfan':
      return <svg {...props}><line x1="4" y1="19" x2="19" y2="5" /><line x1="4" y1="19" x2="20" y2="10" /><line x1="4" y1="19" x2="20" y2="16" /><line x1="4" y1="19" x2="12" y2="4" /></svg>;
    case 'fibCircles':
    case 'fibArcs':
    case 'timeCycles':
      return <svg {...props}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></svg>;
    case 'fibSpiral':
      return <svg {...props}><path d="M12 12c0-1.5 1.5-2.5 3-2 2 .7 2.5 3.5 1 5.5-2 2.5-6 2.5-8.5 0-3-3-2.5-8.5 1.5-11" /></svg>;
    case 'fibWedge':
      return <svg {...props}><path d="M4 18L19 6M4 18L20 17" /><path d="M11 12.5a8 8 0 0 1 2 5" /></svg>;
    case 'gannBox':
    case 'gannSquareFixed':
    case 'gannSquare':
      return <svg {...props}><rect x="4" y="4" width="16" height="16" /><line x1="4" y1="4" x2="20" y2="20" /><line x1="4" y1="20" x2="20" y2="4" /><line x1="12" y1="4" x2="12" y2="20" /><line x1="4" y1="12" x2="20" y2="12" /></svg>;

    // Patterns & Elliott
    case 'xabcdPattern':
    case 'cypherPattern':
    case 'headAndShoulders':
    case 'abcdPattern':
    case 'threeDrives':
      return <svg {...props}><polyline points="3,17 8,7 12,13 17,5 21,15" /><circle cx="8" cy="7" r="1.5" /><circle cx="12" cy="13" r="1.5" /><circle cx="17" cy="5" r="1.5" /></svg>;
    case 'trianglePattern':
    case 'triangleShape':
      return <svg {...props}><polygon points="12,5 20,19 4,19" /></svg>;
    case 'elliottImpulse':
    case 'elliottCorrection':
    case 'elliottTriangle':
    case 'elliottDoubleCombo':
    case 'elliottTripleCombo':
      return <svg {...props}><polyline points="3,18 7,9 11,14 16,5 21,12" /></svg>;
    case 'cyclicLines':
      return <svg {...props}><line x1="6" y1="4" x2="6" y2="20" /><line x1="12" y1="4" x2="12" y2="20" /><line x1="18" y1="4" x2="18" y2="20" /></svg>;
    case 'sineLine':
      return <svg {...props}><path d="M3 12c2.5-7 6-7 9 0s6.5 7 9 0" /></svg>;

    // Forecasting & Volume & Measurers
    case 'positionLong':
      return <svg {...props}><rect x="4" y="5" width="16" height="7" fill="currentColor" fillOpacity="0.18" /><rect x="4" y="12" width="16" height="7" /><line x1="4" y1="12" x2="20" y2="12" /></svg>;
    case 'positionShort':
      return <svg {...props}><rect x="4" y="5" width="16" height="7" /><rect x="4" y="12" width="16" height="7" fill="currentColor" fillOpacity="0.18" /><line x1="4" y1="12" x2="20" y2="12" /></svg>;
    case 'positionForecast':
      return <svg {...props}><polyline points="4,17 10,11 14,13 20,6" /><polyline points="15,6 20,6 20,11" /></svg>;
    case 'barsPattern':
    case 'ghostFeed':
      return <svg {...props}><path d="M6 17V9M12 15V6M18 18v-8" /><rect x="4" y="11" width="4" height="4" /><rect x="10" y="8" width="4" height="5" /><rect x="16" y="11" width="4" height="4" /></svg>;
    case 'sector':
      return <svg {...props}><path d="M12 12L12 4A8 8 0 0 1 19 15z" /></svg>;
    case 'anchoredVwap':
      return <svg {...props}><path d="M4 16c4-2 8-8 16-10" /><circle cx="4" cy="16" r="2" /></svg>;
    case 'fixedRangeVp':
    case 'anchoredVp':
      return <svg {...props}><line x1="5" y1="4" x2="5" y2="20" /><rect x="5" y="6" width="8" height="2.5" /><rect x="5" y="10.5" width="14" height="2.5" /><rect x="5" y="15" width="10" height="2.5" /></svg>;
    case 'priceRange':
      return <svg {...props}><rect x="6" y="5" width="12" height="14" /><path d="M12 7v10M9 10l3-3 3 3" /></svg>;
    case 'dateRange':
      return <svg {...props}><rect x="4" y="6" width="16" height="12" /><path d="M7 12h10M14 9l3 3-3 3" /></svg>;
    case 'datePriceRange':
      return <svg {...props}><rect x="4" y="4" width="16" height="16" /><path d="M7 17L17 7M13 7h4v4" /></svg>;

    // Brush & Shapes
    case 'brush':
      return <svg {...props}><path d="M9.06 11.9l8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" /><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" /></svg>;
    case 'highlighter':
      return <svg {...props}><path d="M9 11l-6 6v3h9l3-3" /><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" /></svg>;
    case 'arrowMarker':
      return <svg {...props}><path d="M5 12h13M13 6l6 6-6 6" /></svg>;
    case 'arrow':
      return <svg {...props}><line x1="5" y1="19" x2="19" y2="5" /><polyline points="11,5 19,5 19,13" /></svg>;
    case 'arrowUp':
      return <svg {...props}><path d="M12 19V5M6 11l6-6 6 6" /></svg>;
    case 'arrowDown':
      return <svg {...props}><path d="M12 5v14M6 13l6 6 6-6" /></svg>;
    case 'rect':
      return <svg {...props}><rect x="4" y="6" width="16" height="12" rx="1" /></svg>;
    case 'rotatedRect':
      return <svg {...props}><polygon points="12,3 21,12 12,21 3,12" /></svg>;
    case 'path':
    case 'polyline':
      return <svg {...props}><polyline points="4,16 9,8 15,14 20,6" /><circle cx="4" cy="16" r="1.5" /><circle cx="9" cy="8" r="1.5" /><circle cx="15" cy="14" r="1.5" /><circle cx="20" cy="6" r="1.5" /></svg>;
    case 'circleOverlay':
      return <svg {...props}><circle cx="12" cy="12" r="8" /></svg>;
    case 'ellipse':
      return <svg {...props}><ellipse cx="12" cy="12" rx="9" ry="6" /></svg>;
    case 'arc':
      return <svg {...props}><path d="M4 17a9 9 0 0 1 16 0" /></svg>;

    // Text & Content
    case 'text':
      return <svg {...props}><path d="M5 6h14M12 6v13M9 19h6" /></svg>;
    case 'note':
      return <svg {...props}><path d="M15 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14,3 14,8 20,8" /></svg>;
    case 'priceNote':
    case 'priceLabel':
      return <svg {...props}><path d="M3 12l5-5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8z" /><circle cx="9" cy="12" r="1.3" /></svg>;
    case 'pin':
      return <svg {...props}><path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z" /><circle cx="12" cy="11" r="2" /></svg>;
    case 'table':
      return <svg {...props}><rect x="3" y="5" width="18" height="14" rx="1" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="9" y1="5" x2="9" y2="19" /><line x1="15" y1="5" x2="15" y2="19" /></svg>;
    case 'callout':
    case 'comment':
      return <svg {...props}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    case 'signpost':
      return <svg {...props}><path d="M12 3v18M6 6h10l2 2.5-2 2.5H6z" /></svg>;
    case 'flagMark':
      return <svg {...props}><path d="M5 21V4m0 0h12l-2.5 4L17 12H5" /></svg>;
    case 'image':
      return <svg {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.5" /><polyline points="21,15 16,10 5,20" /></svg>;
    case 'post':
      return <svg {...props}><rect x="4" y="4" width="16" height="16" rx="2" /><line x1="8" y1="9" x2="16" y2="9" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="12" y2="17" /></svg>;
    case 'idea':
      return <svg {...props}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.5 1 2.5h6c0-1 .4-1.9 1-2.5A6 6 0 0 0 12 3z" /></svg>;

    default:
      return <svg {...props}><line x1="5" y1="19" x2="19" y2="5" /><circle cx="5" cy="19" r="2" /><circle cx="19" cy="5" r="2" /></svg>;
  }
}

export default function TradingViewSidebar({
  chartRef,
  overlayManager,
  activeIndicators = {},
  setActiveIndicators,
  panesRef,
  onToggleHidePositions,
  className = '',
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';

  const [openMenu, setOpenMenu] = useState(null); // id du sous-menu ouvert
  const [activeSlot, setActiveSlot] = useState('cursor');
  const [activeTools, setActiveTools] = useState(() => {
    const map = {};
    SIDEBAR_GROUPS.forEach((g) => {
      const first = g.sections?.[0]?.items?.[0];
      if (first) map[g.id] = first;
    });
    return map;
  });
  const [cursorStyle, setCursorStyle] = useState('crosshair'); // 'crosshair' | 'dot' | 'default' | 'eraser'
  const [longPressTooltip, setLongPressTooltip] = useState(true);
  const [aiRangeActive, setAiRangeActive] = useState(false);
  const [snapToIndicators, setSnapToIndicators] = useState(false);
  const [alwaysRemoveDrawings, setAlwaysRemoveDrawings] = useState(false);
  const [indicatorsLocked, setIndicatorsLocked] = useState(false);
  const [indicatorsHidden, setIndicatorsHidden] = useState(false);
  const [positionsHidden, setPositionsHidden] = useState(false);

  // État du sélecteur Icons / Emojis / Stickers
  const [iconTab, setIconTab] = useState('icons'); // 'emojis' | 'stickers' | 'icons'
  const [recentlyUsedIcons, setRecentlyUsedIcons] = useState(() => {
    try {
      const raw = localStorage.getItem('lfx_recent_icons_v1');
      return raw ? JSON.parse(raw) : ['$'];
    } catch (_) { return ['$']; }
  });

  const sidebarRef = useRef(null);
  const favBarRef = useRef(null);
  const { handleProps: favHandleProps, wrapperProps: favWrapperProps } = useDraggableToolbar(favBarRef);

  const DEFAULT_FAV_TOOLS = ['segment', 'horizontalStraightLine', 'rect', 'fibonacciLine', 'positionLong', 'positionShort', 'brush', 'path', 'text'];
  const [favToolIds, setFavToolIds] = useState(() => {
    try {
      const raw = localStorage.getItem('lfx_fav_drawing_tools_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return DEFAULT_FAV_TOOLS;
  });
  const [showFavBar, setShowFavBar] = useState(() => {
    try {
      const v = localStorage.getItem('lfx_show_fav_tools_bar_v1');
      return v === null ? true : v === '1';
    } catch (_) { return true; }
  });

  const allToolItemsMap = React.useMemo(() => {
    const map = new Map();
    SIDEBAR_GROUPS.forEach((g) => {
      g.sections?.forEach((sec) => {
        sec.items?.forEach((it) => map.set(it.id, { item: it, groupId: g.id }));
      });
    });
    return map;
  }, []);

  const toggleFavTool = (toolId, e) => {
    e?.stopPropagation?.();
    setFavToolIds((prev) => {
      const exists = prev.includes(toolId);
      const next = exists ? prev.filter((id) => id !== toolId) : [...prev, toolId];
      try { localStorage.setItem('lfx_fav_drawing_tools_v1', JSON.stringify(next)); } catch (_) {}
      return next;
    });
  };

  const toggleShowFavBar = () => {
    setShowFavBar((prev) => {
      const next = !prev;
      try { localStorage.setItem('lfx_show_fav_tools_bar_v1', next ? '1' : '0'); } catch (_) {}
      return next;
    });
  };

  useEffect(() => {
    const onDocClick = (e) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const onDrawingFinished = () => {
      if (!overlayManager?.keepDrawing) {
        setActiveSlot('cursor');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('lfx-drawing-finished', onDrawingFinished);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('lfx-drawing-finished', onDrawingFinished);
    };
  }, [overlayManager?.keepDrawing]);

  const handleSelectToolRef = useRef(null);

  // Raccourcis clavier style TradingView (Alt+T, Alt+H, Alt+J, Alt+V, Alt+C, Alt+F, Alt+R, Alt+B, Alt+G, Alt+P, Alt+L, Alt+S, Alt+X, Alt+M, Alt+E, Esc, Ctrl+Z/Y)
  useEffect(() => {
    const SHORTCUT_MAP = {
      t: 'segment',
      h: 'horizontalStraightLine',
      j: 'horizontalRayLine',
      v: 'verticalStraightLine',
      c: 'crossLine',
      f: 'fibonacciLine',
      r: 'rect',
      b: 'brush',
      g: 'highlighter',
      p: 'path',
      l: 'positionLong',
      s: 'positionShort',
      x: 'text',
      e: 'eraser',
    };
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
      const key = String(e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (key === 'z' && !e.shiftKey) {
          if (overlayManager?.undoDrawing?.()) e.preventDefault();
          return;
        }
        if (key === 'y' || (key === 'z' && e.shiftKey)) {
          if (overlayManager?.redoDrawing?.()) e.preventDefault();
          return;
        }
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (key === 'm') {
          e.preventDefault();
          overlayManager?.setEraserMode?.(false);
          overlayManager?.createDrawing?.('measureRange');
          toast.info(isEn ? 'Measure (Alt+M)' : 'Mesure (Alt+M)');
          return;
        }
        const toolId = SHORTCUT_MAP[key];
        if (toolId) {
          const entry = allToolItemsMap.get(toolId);
          if (entry) {
            e.preventDefault();
            handleSelectToolRef.current?.(entry.item, entry.groupId);
          }
        }
      } else if (key === 'escape') {
        setOpenMenu(null);
        setActiveSlot('cursor');
        overlayManager?.setEraserMode?.(false);
        overlayManager?.cancelPendingDrawing?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allToolItemsMap, overlayManager, isEn]);

  const handleSelectTool = (item, slotId = null) => {
    setOpenMenu(null);
    if (slotId) {
      setActiveSlot(slotId);
      setActiveTools((prev) => ({ ...prev, [slotId]: item }));
    } else {
      const foundGroup = SIDEBAR_GROUPS.find((g) =>
        g.sections?.some((sec) => sec.items?.some((it) => it.id === item.id))
      );
      if (foundGroup) {
        setActiveSlot(foundGroup.id);
        setActiveTools((prev) => ({ ...prev, [foundGroup.id]: item }));
      }
    }
    if (item.type === 'eraser') {
      const next = !overlayManager?.eraserMode;
      overlayManager?.setEraserMode?.(next);
      setCursorStyle(next ? 'eraser' : 'crosshair');
      toast.info(next ? (isEn ? 'Eraser active: click any drawing to remove' : 'Gomme active : cliquez sur un tracé pour le supprimer') : (isEn ? 'Eraser off' : 'Gomme désactivée'));
      return;
    }
    if (item.type === 'cursor') {
      overlayManager?.setEraserMode?.(false);
      overlayManager?.cancelPendingDrawing?.();
      setCursorStyle(item.id === 'arrow_cursor' ? 'default' : item.id);
      return;
    }
    if (item.overlay) {
      overlayManager?.setEraserMode?.(false);
      overlayManager?.createDrawing?.(item.overlay, item.extendData ? { extendData: item.extendData } : {});
      if (item.overlay === 'brush' || item.overlay === 'highlighter') {
        toast.info(`${item.label} — ${isEn ? 'Hold left click & drag to draw, release to stop' : 'Maintenez clic gauche et glissez pour dessiner, relâchez pour arrêter'}`);
      } else if (item.overlay === 'path') {
        toast.info(`${item.label} — ${isEn ? 'Click to place points, double-click to finish' : 'Cliquez pour placer les points, double-cliquez pour terminer'}`);
      } else {
        toast.info(`${item.label} ${isEn ? 'active — click & drag on chart' : 'activé — cliquez sur le graphique pour placer'}`);
      }
    }
  };
  handleSelectToolRef.current = handleSelectTool;

  const handlePlaceIconOrEmoji = (iconChar, isSticker = false, bgColor = '#2563eb') => {
    setOpenMenu(null);
    overlayManager?.setEraserMode?.(false);
    overlayManager?.createDrawing?.('stickerIcon', {
      extendData: { icon: iconChar, isSticker, bgColor, fontSize: isSticker ? 24 : 26 },
    });
    const nextRecent = [iconChar, ...recentlyUsedIcons.filter((x) => x !== iconChar)].slice(0, 12);
    setRecentlyUsedIcons(nextRecent);
    try { localStorage.setItem('lfx_recent_icons_v1', JSON.stringify(nextRecent)); } catch (_) {}
    toast.info(`${iconChar} — ${isEn ? 'Click on chart to place' : 'Cliquez sur le graphique pour placer'}`);
  };

  // AI Range : trace automatiquement les niveaux haut/bas récents (résistance/support) sur le graphique
  const handleToggleAiRange = () => {
    const chart = chartRef?.current;
    if (!chart) return;
    if (aiRangeActive) {
      try { chart.removeOverlay({ groupId: 'ai_range' }); } catch (_) {}
      setAiRangeActive(false);
      toast.info(isEn ? 'AI Range cleared' : 'AI Range désactivé');
      return;
    }
    try {
      const dataList = chart.getDataList?.() || [];
      const slice = dataList.slice(-80);
      if (!slice.length) return;
      let hi = -Infinity;
      let lo = Infinity;
      let hiTs = slice[0].timestamp;
      let loTs = slice[0].timestamp;
      slice.forEach((b) => {
        if (b.high > hi) { hi = b.high; hiTs = b.timestamp; }
        if (b.low < lo) { lo = b.low; loTs = b.timestamp; }
      });
      const firstTs = slice[0].timestamp;
      const lastTs = slice[slice.length - 1].timestamp;
      const mid = (hi + lo) / 2;
      [
        { val: hi, color: '#ef4444' },
        { val: mid, color: '#3b82f6' },
        { val: lo, color: '#22c55e' },
      ].forEach((lvl) => {
        chart.createOverlay({
          name: 'segment',
          groupId: 'ai_range',
          lock: true,
          points: [{ timestamp: firstTs, value: lvl.val }, { timestamp: lastTs, value: lvl.val }],
          styles: { line: { color: lvl.color, size: 1.5, style: 'dashed', dashedValue: [6, 4] } },
        });
      });
      setAiRangeActive(true);
      toast.success(isEn ? 'AI Range levels detected (High / Mid / Low)' : 'Niveaux AI Range tracés (Haut / Milieu / Bas)');
    } catch (_) {}
  };

  const handleZoomIn = () => {
    const chart = chartRef?.current;
    if (!chart) return;
    try {
      const cur = chart.getBarSpace?.() || 9;
      chart.setBarSpace?.(Math.min(40, cur * 1.25));
    } catch (_) {}
  };

  const indCount = Object.values(activeIndicators || {}).filter(Boolean).length;
  const drawCount = overlayManager?.drawingCount || 0;

  const removeAllIndicators = () => {
    const chart = chartRef?.current;
    if (!chart) return;
    Object.keys(activeIndicators).forEach((name) => {
      if (activeIndicators[name]) {
        try {
          chart.removeIndicator('candle_pane', name);
          const paneId = panesRef?.current?.[name];
          if (paneId) chart.removeIndicator(paneId, name);
        } catch (_) {}
      }
    });
    setActiveIndicators?.({});
  };

  return (
    <div
      ref={sidebarRef}
      data-chart-sidebar
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      className={`relative z-40 flex flex-col flex-nowrap items-center w-11 sm:w-12 h-full max-h-full overflow-y-auto overflow-x-hidden no-scrollbar touch-pan-y bg-card/95 border-r border-border/70 py-2 gap-1 select-none shrink-0 ${className}`}
    >
      {/* 1. Cross / Cursor */}
      <SidebarBtn
        active={activeSlot === 'cursor' || openMenu === 'cursor' || overlayManager?.eraserMode}
        onClick={() => handleSelectTool(activeTools.cursor, 'cursor')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'cursor' ? null : 'cursor')}
        title={activeTools.cursor?.label || (isEn ? 'Cross / Cursor / Eraser' : 'Curseur / Gomme')}
      >
        {overlayManager?.eraserMode ? <Eraser className="h-5 w-5 text-destructive" /> : cursorStyle === 'default' ? <MousePointer className="h-5 w-5" /> : <Crosshair className="h-5 w-5" />}
      </SidebarBtn>

      {/* 2. Trendline (clic direct active l'outil ; clic sur flèche ouvre la liste) */}
      <SidebarBtn
        active={activeSlot === 'trendline' || openMenu === 'trendline'}
        onClick={() => handleSelectTool(activeTools.trendline, 'trendline')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'trendline' ? null : 'trendline')}
        title={activeTools.trendline?.label || 'Trendline'}
      >
        <ToolMenuIcon id={activeTools.trendline?.id || 'segment'} />
      </SidebarBtn>

      {/* 3. Fib Retracement & Gann */}
      <SidebarBtn
        active={activeSlot === 'fib' || openMenu === 'fib'}
        onClick={() => handleSelectTool(activeTools.fib, 'fib')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'fib' ? null : 'fib')}
        title={activeTools.fib?.label || 'Fib retracement'}
      >
        <ToolMenuIcon id={activeTools.fib?.id || 'fibonacciLine'} />
      </SidebarBtn>

      {/* 4. XABCD Pattern & Elliott */}
      <SidebarBtn
        active={activeSlot === 'patterns' || openMenu === 'patterns'}
        onClick={() => handleSelectTool(activeTools.patterns, 'patterns')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'patterns' ? null : 'patterns')}
        title={activeTools.patterns?.label || 'Patterns'}
      >
        <ToolMenuIcon id={activeTools.patterns?.id || 'xabcdPattern'} />
      </SidebarBtn>

      {/* 5. Long / Short Position & Forecasting */}
      <SidebarBtn
        active={activeSlot === 'forecast' || openMenu === 'forecast'}
        onClick={() => handleSelectTool(activeTools.forecast, 'forecast')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'forecast' ? null : 'forecast')}
        title={activeTools.forecast?.label || 'Long/Short Position'}
      >
        {activeTools.forecast?.id === 'positionLong' || activeTools.forecast?.id === 'positionShort' ? (
          <span className="text-xs font-extrabold leading-none border-y-2 border-current px-0.5 py-0.5">
            {activeTools.forecast?.id === 'positionShort' ? 'S' : 'L'}
          </span>
        ) : (
          <ToolMenuIcon id={activeTools.forecast?.id || 'positionLong'} />
        )}
      </SidebarBtn>

      {/* 6. Brush & Shapes */}
      <SidebarBtn
        active={activeSlot === 'brush' || openMenu === 'brush'}
        onClick={() => handleSelectTool(activeTools.brush, 'brush')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'brush' ? null : 'brush')}
        title={activeTools.brush?.label || 'Brush & Shapes'}
      >
        <ToolMenuIcon id={activeTools.brush?.id || 'brush'} />
      </SidebarBtn>

      {/* 7. Text & Annotations */}
      <SidebarBtn
        active={activeSlot === 'text' || openMenu === 'text'}
        onClick={() => handleSelectTool(activeTools.text, 'text')}
        onOpenSubmenu={() => setOpenMenu(openMenu === 'text' ? null : 'text')}
        title={activeTools.text?.label || 'Text'}
      >
        {activeTools.text?.id === 'text' ? <Type className="h-5 w-5" /> : <ToolMenuIcon id={activeTools.text?.id || 'text'} />}
      </SidebarBtn>

      {/* 8. Icons, Emojis & Stickers */}
      <SidebarBtn active={openMenu === 'icons'} onClick={() => setOpenMenu(openMenu === 'icons' ? null : 'icons')} title="Icons, Emojis & Stickers">
        <Heart className="h-5 w-5" />
      </SidebarBtn>

      <div className="w-6 h-px bg-border/70 my-0.5" />

      {/* 9. AI Range */}
      <SidebarBtn active={aiRangeActive} onClick={handleToggleAiRange} title="AI Range (Auto Support/Resistance)">
        <Sparkles className={`h-5 w-5 ${aiRangeActive ? 'text-primary' : ''}`} />
      </SidebarBtn>

      {/* 10. Measure */}
      <SidebarBtn
        onClick={() => {
          setOpenMenu(null);
          overlayManager?.createDrawing?.('measureRange');
          toast.info(isEn ? 'Measure tool: click & drag on chart' : 'Outil Mesure : cliquez et glissez sur le graphique');
        }}
        title="Measure"
      >
        <Ruler className="h-5 w-5" />
      </SidebarBtn>

      {/* 11. Zoom In */}
      <SidebarBtn onClick={handleZoomIn} title="Zoom In">
        <ZoomIn className="h-5 w-5" />
      </SidebarBtn>

      <div className="w-6 h-px bg-border/70 my-0.5" />

      {/* 12. Magnet */}
      <SidebarBtn
        active={openMenu === 'magnet' || (overlayManager?.magnetMode && overlayManager.magnetMode !== 'off')}
        onClick={() => setOpenMenu(openMenu === 'magnet' ? null : 'magnet')}
        title="Magnet Mode (Weak / Strong)"
      >
        <Magnet className={`h-5 w-5 ${overlayManager?.magnetMode && overlayManager.magnetMode !== 'off' ? 'text-primary' : ''}`} />
      </SidebarBtn>

      {/* 13. Keep Drawing */}
      <SidebarBtn
        active={Boolean(overlayManager?.keepDrawing)}
        onClick={() => {
          const next = !overlayManager?.keepDrawing;
          overlayManager?.setKeepDrawing?.(next);
          toast.info(next ? (isEn ? 'Stay in Drawing Mode ON' : 'Mode dessin continu activé') : (isEn ? 'Stay in Drawing Mode OFF' : 'Mode dessin continu désactivé'));
        }}
        title="Stay in Drawing Mode (Keep drawing)"
      >
        <div className="relative">
          <Paintbrush className="h-4 w-4" />
          <Lock className="h-3 w-3 absolute -bottom-1 -right-1" />
        </div>
      </SidebarBtn>

      {/* 14. Lock Drawings & Indicators */}
      <SidebarBtn
        active={openMenu === 'lock' || Boolean(overlayManager?.drawingsLocked)}
        onClick={() => setOpenMenu(openMenu === 'lock' ? null : 'lock')}
        title="Lock All Drawings & Indicators"
      >
        {overlayManager?.drawingsLocked ? <Lock className="h-5 w-5 text-amber-500" /> : <Unlock className="h-5 w-5" />}
      </SidebarBtn>

      {/* 15. Hide All Drawings */}
      <SidebarBtn
        active={openMenu === 'hide' || Boolean(overlayManager?.drawingsHidden)}
        onClick={() => setOpenMenu(openMenu === 'hide' ? null : 'hide')}
        title="Hide Drawings / Indicators / Positions"
      >
        {overlayManager?.drawingsHidden ? <EyeOff className="h-5 w-5 text-amber-500" /> : <Eye className="h-5 w-5" />}
      </SidebarBtn>

      <div className="w-6 h-px bg-border/70 my-0.5" />

      {/* 16. Remove */}
      <SidebarBtn
        active={openMenu === 'remove'}
        onClick={() => setOpenMenu(openMenu === 'remove' ? null : 'remove')}
        title="Remove Drawings & Indicators"
      >
        <Trash2 className="h-5 w-5" />
      </SidebarBtn>

      {/* 17. Barre de raccourcis d'outils favoris (Étoile TradingView) */}
      <SidebarBtn
        active={showFavBar && favToolIds.length > 0}
        onClick={toggleShowFavBar}
        title={isEn ? 'Show/Hide Favorite Drawing Tools Bar' : 'Afficher/Masquer la barre de raccourcis d’outils favoris'}
      >
        <Star className={`h-4 w-4 ${showFavBar && favToolIds.length > 0 ? 'fill-amber-400 text-amber-400' : ''}`} />
      </SidebarBtn>

      {/* ==================== POPOVERS DES SOUS-MENUS ==================== */}
      {/* Popover Groupes 1 à 7 */}
      {SIDEBAR_GROUPS.map((grp) => openMenu === grp.id && (
        <div
          key={grp.id}
          data-chart-dropdown
          className="fixed left-[46px] sm:left-[50px] top-[50px] z-[120] w-60 max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          {grp.sections.map((sec, sIdx) => (
            <div key={sIdx} className={sIdx > 0 ? 'mt-1.5 pt-1.5 border-t border-border/60' : ''}>
              {sec.title && (
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {sec.title}
                </div>
              )}
              {sec.items.map((item) => {
                const isFav = favToolIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="w-full flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg hover:bg-muted transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTool(item, grp.id)}
                      className="flex-1 flex items-center justify-between gap-2 px-1 py-0.5 text-left min-w-0 cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <ToolMenuIcon id={item.id} />
                        <span className="font-medium truncate">{item.label}</span>
                      </span>
                      {item.shortcut && <span className="text-[10px] text-muted-foreground font-mono shrink-0">{item.shortcut}</span>}
                    </button>
                    {item.overlay && (
                      <button
                        type="button"
                        onClick={(e) => toggleFavTool(item.id, e)}
                        title={isFav ? (isEn ? 'Remove from shortcuts bar' : 'Retirer des raccourcis') : (isEn ? 'Add to shortcuts bar' : 'Ajouter aux raccourcis')}
                        className="p-1 rounded hover:bg-background/70 shrink-0 cursor-pointer"
                      >
                        <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/60 hover:text-amber-400'}`} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          {grp.id === 'cursor' && (
            <div className="mt-1.5 pt-1.5 border-t border-border/60 flex items-center justify-between px-2.5 py-1.5">
              <span className="text-[11px] font-medium">Values tooltip on long press</span>
              <button
                type="button"
                onClick={() => setLongPressTooltip((v) => !v)}
                className={`w-8 h-4.5 rounded-full p-0.5 transition-colors ${longPressTooltip ? 'bg-foreground' : 'bg-muted'}`}
              >
                <span className={`block w-3.5 h-3.5 rounded-full bg-background transition-transform ${longPressTooltip ? 'translate-x-3.5' : ''}`} />
              </button>
            </div>
          )}
        </div>
      ))}

      {/* Popover 8 : Icons, Emojis & Stickers */}
      {openMenu === 'icons' && (
        <div
          data-chart-dropdown
          className="fixed left-[46px] sm:left-[50px] top-[50px] z-[120] w-72 rounded-xl border bg-popover text-popover-foreground shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-64px)] animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-2.5 overflow-y-auto flex-1 space-y-2.5 text-xs">
            {iconTab === 'icons' && (
              <>
                <div className="text-[10px] font-bold uppercase text-muted-foreground">RECENTLY USED</div>
                <div className="flex flex-wrap gap-1.5">
                  {recentlyUsedIcons.map((ic, idx) => (
                    <button key={idx} type="button" onClick={() => handlePlaceIconOrEmoji(ic, false)} className="h-8 w-8 rounded-lg hover:bg-muted flex items-center justify-center text-base">
                      {ic}
                    </button>
                  ))}
                </div>
                {Object.entries(TV_ICONS_DATA).map(([cat, list]) => (
                  <div key={cat} className="pt-1 border-t border-border/50">
                    <div className="text-[10px] font-bold uppercase text-muted-foreground mb-1">{cat}</div>
                    <div className="grid grid-cols-7 gap-1">
                      {list.map((ic, i) => (
                        <button key={i} type="button" onClick={() => handlePlaceIconOrEmoji(ic, false)} className="h-8 w-8 rounded-lg hover:bg-muted flex items-center justify-center text-base cursor-pointer">
                          {ic}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}

            {iconTab === 'emojis' && (
              <>
                {Object.entries(TV_EMOJIS_DATA).map(([cat, list]) => (
                  <div key={cat}>
                    <div className="text-[10px] font-bold uppercase text-muted-foreground mb-1">{cat}</div>
                    <div className="grid grid-cols-7 gap-1">
                      {list.map((em, i) => (
                        <button key={i} type="button" onClick={() => handlePlaceIconOrEmoji(em, false)} className="h-8 w-8 rounded-lg hover:bg-muted flex items-center justify-center text-lg cursor-pointer">
                          {em}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}

            {iconTab === 'stickers' && (
              <>
                <div className="text-[10px] font-bold uppercase text-muted-foreground mb-1">TRADINGVIEW STICKERS</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {TV_STICKERS_DATA.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => handlePlaceIconOrEmoji(st.text, true, st.bg)}
                      className="rounded-xl p-2 text-center text-[11px] font-extrabold text-white shadow-sm hover:scale-105 transition-transform cursor-pointer"
                      style={{ backgroundColor: st.bg }}
                    >
                      {st.text}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Onglets Emojis | Stickers | Icons en bas */}
          <div className="grid grid-cols-3 border-t border-border/70 bg-muted/30 text-xs font-semibold">
            {[
              { id: 'emojis', label: 'Emojis' },
              { id: 'stickers', label: 'Stickers' },
              { id: 'icons', label: 'Icons' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setIconTab(t.id)}
                className={`py-2 text-center border-b-2 transition-colors ${
                  iconTab === t.id ? 'border-primary text-primary font-bold' : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Popover 12 : Magnet */}
      {openMenu === 'magnet' && (
        <div
          data-chart-dropdown
          className="fixed left-[46px] sm:left-[50px] bottom-16 z-[120] w-56 max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              const next = overlayManager?.magnetMode === 'weak' ? 'off' : 'weak';
              overlayManager?.setMagnetMode?.(next);
              setOpenMenu(null);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted ${overlayManager?.magnetMode === 'weak' ? 'bg-muted font-bold' : ''}`}
          >
            <span className="flex items-center gap-2.5"><Magnet className="h-4 w-4 opacity-75" /><span>Weak magnet</span></span>
            {overlayManager?.magnetMode === 'weak' && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = overlayManager?.magnetMode === 'strong' ? 'off' : 'strong';
              overlayManager?.setMagnetMode?.(next);
              setOpenMenu(null);
            }}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted ${overlayManager?.magnetMode === 'strong' ? 'bg-muted font-bold' : ''}`}
          >
            <span className="flex items-center gap-2.5"><Magnet className="h-4 w-4 text-primary" /><span>Strong magnet</span></span>
            {overlayManager?.magnetMode === 'strong' && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <div className="my-1 border-t border-border/60" />
          <div className="flex items-center justify-between px-3 py-1.5">
            <span className="text-muted-foreground">Snap to indicators</span>
            <button
              type="button"
              onClick={() => setSnapToIndicators((v) => !v)}
              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors ${snapToIndicators ? 'bg-foreground' : 'bg-muted'}`}
            >
              <span className={`block w-3.5 h-3.5 rounded-full bg-background transition-transform ${snapToIndicators ? 'translate-x-3.5' : ''}`} />
            </button>
          </div>
        </div>
      )}

      {/* Popover 14 : Lock Drawings & Indicators */}
      {openMenu === 'lock' && (
        <div
          data-chart-dropdown
          className="fixed left-[46px] sm:left-[50px] bottom-12 z-[120] w-52 max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              const next = !overlayManager?.drawingsLocked;
              overlayManager?.setDrawingsLocked?.(next);
              setOpenMenu(null);
              toast.info(next ? 'Drawings locked' : 'Drawings unlocked');
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><Lock className="h-4 w-4 opacity-80" /><span>Lock drawings</span></span>
            {overlayManager?.drawingsLocked && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setIndicatorsLocked((v) => !v);
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><TrendingUp className="h-4 w-4 opacity-80" /><span>Lock indicators</span></span>
            {indicatorsLocked && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !(overlayManager?.drawingsLocked && indicatorsLocked);
              overlayManager?.setDrawingsLocked?.(next);
              setIndicatorsLocked(next);
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><Lock className="h-4 w-4 opacity-80" /><span>Lock all</span></span>
            {overlayManager?.drawingsLocked && indicatorsLocked && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        </div>
      )}

      {/* Popover 15 : Hide Drawings / Indicators / Positions */}
      {openMenu === 'hide' && (
        <div
          data-chart-dropdown
          className="fixed left-[46px] sm:left-[50px] bottom-8 z-[120] w-56 max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              const nextVisible = Boolean(overlayManager?.drawingsHidden);
              overlayManager?.setDrawingsVisible?.(nextVisible);
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><EyeOff className="h-4 w-4 opacity-80" /><span>Hide drawings</span></span>
            {overlayManager?.drawingsHidden && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setIndicatorsHidden((v) => !v);
              if (!indicatorsHidden) removeAllIndicators();
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><TrendingUp className="h-4 w-4 opacity-80" /><span>Hide indicators</span></span>
            {indicatorsHidden && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !positionsHidden;
              setPositionsHidden(next);
              onToggleHidePositions?.(next);
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><Eye className="h-4 w-4 opacity-80" /><span>Hide position and orders</span></span>
            {positionsHidden && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
          <button
            type="button"
            onClick={() => {
              const hide = !overlayManager?.drawingsHidden;
              overlayManager?.setDrawingsVisible?.(!hide);
              setIndicatorsHidden(hide);
              if (hide) removeAllIndicators();
              setPositionsHidden(hide);
              onToggleHidePositions?.(hide);
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <span className="flex items-center gap-2.5"><EyeOff className="h-4 w-4 opacity-80" /><span>Hide all</span></span>
            {overlayManager?.drawingsHidden && positionsHidden && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        </div>
      )}

      {/* Popover 16 : Remove */}
      {openMenu === 'remove' && (
        <div
          data-chart-dropdown
          className="fixed left-[46px] sm:left-[50px] bottom-4 z-[120] w-64 max-h-[calc(100dvh-64px)] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              overlayManager?.deleteAllDrawings?.();
              setOpenMenu(null);
              toast.success(`${drawCount} drawings removed`);
            }}
            className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Trash2 className="h-4 w-4 opacity-80 shrink-0" />
            <span>Remove {drawCount} drawings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              removeAllIndicators();
              setOpenMenu(null);
              toast.success(`${indCount} indicators removed`);
            }}
            className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <TrendingUp className="h-4 w-4 opacity-80 shrink-0" />
            <span>Remove {indCount} indicators</span>
          </button>
          <button
            type="button"
            onClick={() => {
              overlayManager?.deleteAllDrawings?.();
              removeAllIndicators();
              setOpenMenu(null);
              toast.success(`Removed ${drawCount} drawings and ${indCount} indicators`);
            }}
            className="w-full flex items-center gap-2.5 text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            <Trash2 className="h-4 w-4 opacity-80 shrink-0" />
            <span>Remove {drawCount} drawings and {indCount} indicators</span>
          </button>
          <div className="my-1 border-t border-border/60" />
          <button
            type="button"
            onClick={() => {
              setAlwaysRemoveDrawings((v) => !v);
              overlayManager?.deleteAllDrawings?.();
              setOpenMenu(null);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-muted font-medium text-destructive"
          >
            <span className="flex items-center gap-2.5"><Trash2 className="h-4 w-4 shrink-0" /><span>Always remove drawings</span></span>
            {alwaysRemoveDrawings && <Check className="h-3.5 w-3.5" />}
          </button>
        </div>
      )}

      {/* ==================== BARRE FLOTTANTE DE RACCOURCIS D'OUTILS FAVORIS (TRADINGVIEW) ==================== */}
      {showFavBar && favToolIds.length > 0 && typeof document !== 'undefined' && createPortal(
        <div
          ref={favBarRef}
          {...favWrapperProps}
          className="fixed bottom-11 left-1/2 z-[65] select-none max-w-[calc(100vw-88px)]"
        >
          <div className="flex items-center gap-0.5 rounded-xl border border-border/80 bg-card/95 backdrop-blur-md shadow-xl px-1 py-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              {...favHandleProps}
              title={isEn ? 'Move shortcuts toolbar' : 'Déplacer la barre de raccourcis'}
              className="flex items-center justify-center h-7 w-5 text-muted-foreground/75 hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
            {favToolIds.map((id) => {
              const entry = allToolItemsMap.get(id);
              if (!entry) return null;
              const { item, groupId } = entry;
              const isAct = activeSlot === groupId && activeTools[groupId]?.id === item.id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTool(item, groupId)}
                  title={`${item.label}${item.shortcut ? ` (${item.shortcut})` : ''}`}
                  className={`flex items-center justify-center h-7 w-7 rounded-lg transition-colors shrink-0 cursor-pointer ${
                    isAct ? 'bg-foreground text-background shadow-xs' : 'text-foreground/85 hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {item.id === 'positionLong' || item.id === 'positionShort' ? (
                    <span className="text-[11px] font-extrabold leading-none border-y border-current px-0.5">
                      {item.id === 'positionShort' ? 'S' : 'L'}
                    </span>
                  ) : item.id === 'text' ? (
                    <Type className="h-4 w-4" />
                  ) : (
                    <ToolMenuIcon id={item.id} />
                  )}
                </button>
              );
            })}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function SidebarBtn({ active, onClick, onOpenSubmenu, title, children }) {
  return (
    <div className="group relative flex items-center justify-center">
      <button
        type="button"
        onClick={onClick}
        onContextMenu={(e) => {
          if (onOpenSubmenu) {
            e.preventDefault();
            onOpenSubmenu();
          }
        }}
        title={title}
        className={`relative flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg transition-colors cursor-pointer ${
          active
            ? 'bg-foreground text-background shadow-xs'
            : 'text-foreground/80 hover:bg-muted hover:text-foreground'
        }`}
      >
        {children}
      </button>
      {onOpenSubmenu && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenSubmenu();
          }}
          title={title}
          className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 flex items-center justify-center rounded opacity-55 group-hover:opacity-100 hover:bg-muted/80 cursor-pointer"
        >
          <ChevronRight className="h-2.5 w-2.5" />
        </button>
      )}
    </div>
  );
}
