import React, { useState, useEffect, useRef } from 'react';
import {
  Crosshair, Slash, AlignJustify, TrendingUp, Paintbrush, Type, Heart,
  Sparkles, Ruler, ZoomIn, Magnet, Lock, Unlock, Eye, EyeOff, Trash2,
  ChevronRight, Eraser, MousePointer, Circle, Check,
} from 'lucide-react';
import { toast } from 'sonner';
import { useLanguageStore } from '../../store/languageStore';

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
          { id: 'eraser', label: 'Eraser', type: 'eraser' },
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
          { id: 'positionLong', label: 'Long position', overlay: 'positionLong' },
          { id: 'positionShort', label: 'Short position', overlay: 'positionShort' },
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
          { id: 'brush', label: 'Brush', overlay: 'brush' },
          { id: 'highlighter', label: 'Highlighter', overlay: 'highlighter' },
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
          { id: 'rect', label: 'Rectangle', shortcut: 'Alt + Shift + R', overlay: 'rect' },
          { id: 'rotatedRect', label: 'Rotated rectangle', overlay: 'rect' },
          { id: 'path', label: 'Path', overlay: 'path' },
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
          { id: 'text', label: 'Text', overlay: 'text', extendData: { isNew: true, text: '' } },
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

  useEffect(() => {
    const onDocClick = (e) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelectTool = (item) => {
    setOpenMenu(null);
    if (item.type === 'eraser') {
      const next = !overlayManager?.eraserMode;
      overlayManager?.setEraserMode?.(next);
      setCursorStyle(next ? 'eraser' : 'crosshair');
      toast.info(next ? (isEn ? 'Eraser active: click any drawing to remove' : 'Gomme active : cliquez sur un tracé pour le supprimer') : (isEn ? 'Eraser off' : 'Gomme désactivée'));
      return;
    }
    if (item.type === 'cursor') {
      overlayManager?.setEraserMode?.(false);
      setCursorStyle(item.id === 'arrow_cursor' ? 'default' : item.id);
      return;
    }
    if (item.overlay) {
      overlayManager?.setEraserMode?.(false);
      overlayManager?.createDrawing?.(item.overlay, item.extendData ? { extendData: item.extendData } : {});
      toast.info(`${item.label} ${isEn ? 'selected — click on chart' : 'sélectionné — cliquez sur le graphique'}`);
    }
  };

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
      data-chart-toolbar
      className={`relative z-30 flex flex-col items-center w-11 sm:w-12 bg-card/95 border-r border-border/70 py-2 gap-1 select-none shrink-0 ${className}`}
    >
      {/* 1. Cross / Cursor */}
      <SidebarBtn
        active={openMenu === 'cursor' || overlayManager?.eraserMode}
        onClick={() => setOpenMenu(openMenu === 'cursor' ? null : 'cursor')}
        title={isEn ? 'Cross / Cursor / Eraser' : 'Curseur / Gomme'}
      >
        {overlayManager?.eraserMode ? <Eraser className="h-5 w-5 text-destructive" /> : cursorStyle === 'default' ? <MousePointer className="h-5 w-5" /> : <Crosshair className="h-5 w-5" />}
      </SidebarBtn>

      {/* 2. Trendline */}
      <SidebarBtn active={openMenu === 'trendline'} onClick={() => setOpenMenu(openMenu === 'trendline' ? null : 'trendline')} title="Trendline tools">
        <Slash className="h-5 w-5" />
      </SidebarBtn>

      {/* 3. Fib Retracement & Gann */}
      <SidebarBtn active={openMenu === 'fib'} onClick={() => setOpenMenu(openMenu === 'fib' ? null : 'fib')} title="Gann and Fibonacci tools">
        <AlignJustify className="h-5 w-5" />
      </SidebarBtn>

      {/* 4. XABCD Pattern & Elliott */}
      <SidebarBtn active={openMenu === 'patterns'} onClick={() => setOpenMenu(openMenu === 'patterns' ? null : 'patterns')} title="Patterns & Elliott Waves">
        <TrendingUp className="h-5 w-5" />
      </SidebarBtn>

      {/* 5. Long / Short Position & Forecasting */}
      <SidebarBtn active={openMenu === 'forecast'} onClick={() => setOpenMenu(openMenu === 'forecast' ? null : 'forecast')} title="Long/Short Position & Forecasting">
        <span className="text-xs font-extrabold leading-none border-y-2 border-current px-0.5 py-0.5">L</span>
      </SidebarBtn>

      {/* 6. Brush & Shapes */}
      <SidebarBtn active={openMenu === 'brush'} onClick={() => setOpenMenu(openMenu === 'brush' ? null : 'brush')} title="Brushes, Arrows & Shapes">
        <Paintbrush className="h-5 w-5" />
      </SidebarBtn>

      {/* 7. Text & Annotations */}
      <SidebarBtn active={openMenu === 'text'} onClick={() => setOpenMenu(openMenu === 'text' ? null : 'text')} title="Text & Annotation tools">
        <Type className="h-5 w-5" />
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

      {/* ==================== POPOVERS DES SOUS-MENUS ==================== */}
      {/* Popover Groupes 1 à 7 */}
      {SIDEBAR_GROUPS.map((grp) => openMenu === grp.id && (
        <div
          key={grp.id}
          className="absolute left-12 sm:left-13 top-1 z-[110] w-60 max-h-[76vh] overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          {grp.sections.map((sec, sIdx) => (
            <div key={sIdx} className={sIdx > 0 ? 'mt-1.5 pt-1.5 border-t border-border/60' : ''}>
              {sec.title && (
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {sec.title}
                </div>
              )}
              {sec.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTool(item)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-muted text-left transition-colors cursor-pointer"
                >
                  <span className="font-medium">{item.label}</span>
                  {item.shortcut && <span className="text-[10px] text-muted-foreground font-mono">{item.shortcut}</span>}
                </button>
              ))}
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
          className="absolute left-10 top-4 z-[110] w-72 rounded-xl border bg-popover text-popover-foreground shadow-2xl overflow-hidden flex flex-col max-h-[75vh] animate-in fade-in slide-in-from-left-2 duration-100"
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
          className="absolute left-10 bottom-28 z-[110] w-52 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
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
            <span>Weak magnet</span>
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
            <span>Strong magnet</span>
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
          className="absolute left-10 bottom-16 z-[110] w-48 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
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
            <span>Lock drawings</span>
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
            <span>Lock indicators</span>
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
            <span>Lock all</span>
            {overlayManager?.drawingsLocked && indicatorsLocked && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        </div>
      )}

      {/* Popover 15 : Hide Drawings / Indicators / Positions */}
      {openMenu === 'hide' && (
        <div
          className="absolute left-10 bottom-10 z-[110] w-52 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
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
            <span>Hide drawings</span>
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
            <span>Hide indicators</span>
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
            <span>Hide position and orders</span>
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
            <span>Hide all</span>
            {overlayManager?.drawingsHidden && positionsHidden && <Check className="h-3.5 w-3.5 text-primary" />}
          </button>
        </div>
      )}

      {/* Popover 16 : Remove */}
      {openMenu === 'remove' && (
        <div
          className="absolute left-10 bottom-2 z-[110] w-60 rounded-xl border bg-popover text-popover-foreground shadow-2xl p-1.5 text-xs animate-in fade-in slide-in-from-left-2 duration-100"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              overlayManager?.deleteAllDrawings?.();
              setOpenMenu(null);
              toast.success(`${drawCount} drawings removed`);
            }}
            className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            Remove {drawCount} drawings
          </button>
          <button
            type="button"
            onClick={() => {
              removeAllIndicators();
              setOpenMenu(null);
              toast.success(`${indCount} indicators removed`);
            }}
            className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            Remove {indCount} indicators
          </button>
          <button
            type="button"
            onClick={() => {
              overlayManager?.deleteAllDrawings?.();
              removeAllIndicators();
              setOpenMenu(null);
              toast.success(`Removed ${drawCount} drawings and ${indCount} indicators`);
            }}
            className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted font-medium"
          >
            Remove {drawCount} drawings and {indCount} indicators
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
            <span>Always remove drawings</span>
            {alwaysRemoveDrawings && <Check className="h-3.5 w-3.5" />}
          </button>
        </div>
      )}
    </div>
  );
}

function SidebarBtn({ active, onClick, title, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`group relative flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg transition-colors cursor-pointer ${
        active
          ? 'bg-foreground text-background shadow-xs'
          : 'text-foreground/80 hover:bg-muted hover:text-foreground'
      }`}
    >
      {children}
      <ChevronRight className="h-2.5 w-2.5 opacity-40 group-hover:opacity-90 absolute bottom-0.5 right-0.5" />
    </button>
  );
}
