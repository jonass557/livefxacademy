import { useAuthStore } from '../store/authStore';

// Helper pour construire une grille uniforme (rows x cols)
function uniformGrid(id, count, cols, rows) {
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells.length >= count) break;
      cells.push({
        col: `${c + 1} / ${c + 2}`,
        row: `${r + 1} / ${r + 2}`,
        x: c / cols,
        y: r / rows,
        w: 1 / cols,
        h: 1 / rows,
      });
    }
  }
  return {
    id,
    count,
    label: count === 1 ? 'Single chart' : `${count} charts`,
    gridCols: `repeat(${cols}, minmax(0, 1fr))`,
    gridRows: `repeat(${rows}, minmax(0, 1fr))`,
    cells,
  };
}

// Helper pour grille à rangées variables (ex: [2, 3] => 2 en haut, 3 en bas)
function rowSplitGrid(id, rowCounts) {
  const totalRows = rowCounts.length;
  // PPCM simple pour les colonnes CSS Grid
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const lcm = (a, b) => (a * b) / gcd(a, b);
  const totalCols = rowCounts.reduce((acc, n) => lcm(acc, n), 1);
  const cells = [];
  rowCounts.forEach((n, rIdx) => {
    const span = totalCols / n;
    for (let i = 0; i < n; i++) {
      cells.push({
        col: `${i * span + 1} / ${(i + 1) * span + 1}`,
        row: `${rIdx + 1} / ${rIdx + 2}`,
        x: i / n,
        y: rIdx / totalRows,
        w: 1 / n,
        h: 1 / totalRows,
      });
    }
  });
  const count = cells.length;
  return {
    id,
    count,
    label: `${count} charts`,
    gridCols: `repeat(${totalCols}, minmax(0, 1fr))`,
    gridRows: `repeat(${totalRows}, minmax(0, 1fr))`,
    cells,
  };
}

// Helper pour grille à colonnes variables (ex: [1, 2] => 1 à gauche pleine hauteur, 2 empilés à droite)
function colSplitGrid(id, colCounts) {
  const totalCols = colCounts.length;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const lcm = (a, b) => (a * b) / gcd(a, b);
  const totalRows = colCounts.reduce((acc, n) => lcm(acc, n), 1);
  const cells = [];
  colCounts.forEach((n, cIdx) => {
    const span = totalRows / n;
    for (let i = 0; i < n; i++) {
      cells.push({
        col: `${cIdx + 1} / ${cIdx + 2}`,
        row: `${i * span + 1} / ${(i + 1) * span + 1}`,
        x: cIdx / totalCols,
        y: i / n,
        w: 1 / totalCols,
        h: 1 / n,
      });
    }
  });
  const count = cells.length;
  return {
    id,
    count,
    label: `${count} charts`,
    gridCols: `repeat(${totalCols}, minmax(0, 1fr))`,
    gridRows: `repeat(${totalRows}, minmax(0, 1fr))`,
    cells,
  };
}

// Toutes les grilles de représentation (1 à 16 graphiques — fidèle à la capture)
export const CHART_LAYOUT_GROUPS = [
  {
    count: 1,
    templates: [
      uniformGrid('1x1', 1, 1, 1),
    ],
  },
  {
    count: 2,
    templates: [
      uniformGrid('2v', 2, 2, 1),
      uniformGrid('2h', 2, 1, 2),
    ],
  },
  {
    count: 3,
    templates: [
      uniformGrid('3v', 3, 3, 1),
      uniformGrid('3h', 3, 1, 3),
      colSplitGrid('3_1l2r', [1, 2]),
      colSplitGrid('3_2l1r', [2, 1]),
      rowSplitGrid('3_1t2b', [1, 2]),
      rowSplitGrid('3_2t1b', [2, 1]),
    ],
  },
  {
    count: 4,
    templates: [
      uniformGrid('4_2x2', 4, 2, 2),
      uniformGrid('4h', 4, 1, 4),
      uniformGrid('4v', 4, 4, 1),
      colSplitGrid('4_1l3r', [1, 3]),
      colSplitGrid('4_3l1r', [3, 1]),
      rowSplitGrid('4_1t3b', [1, 3]),
      rowSplitGrid('4_3t1b', [3, 1]),
      colSplitGrid('4_1_2_1', [1, 2, 1]),
      rowSplitGrid('4_1_2_1r', [1, 2, 1]),
      colSplitGrid('4_2_1_1', [2, 1, 1]),
    ],
  },
  {
    count: 5,
    templates: [
      rowSplitGrid('5_2t3b', [2, 3]),
      uniformGrid('5v', 5, 5, 1),
      uniformGrid('5h', 5, 1, 5),
      colSplitGrid('5_1l4r', [1, 4]),
      colSplitGrid('5_2l3r', [2, 3]),
      colSplitGrid('5_3l2r', [3, 2]),
      rowSplitGrid('5_3t2b', [3, 2]),
      rowSplitGrid('5_1t4b', [1, 4]),
      colSplitGrid('5_1_2_2', [1, 2, 2]),
      rowSplitGrid('5_2_2_1', [2, 2, 1]),
    ],
  },
  {
    count: 6,
    templates: [
      uniformGrid('6_3x2', 6, 3, 2),
      uniformGrid('6v', 6, 6, 1),
      uniformGrid('6h', 6, 1, 6),
      uniformGrid('6_2x3', 6, 2, 3),
      rowSplitGrid('6_1t5b', [1, 5]),
      rowSplitGrid('6_2t4b', [2, 4]),
      colSplitGrid('6_2l4r', [2, 4]),
      rowSplitGrid('6_3t3b_alt', [2, 2, 2]),
    ],
  },
  {
    count: 7,
    templates: [
      rowSplitGrid('7_2t5b', [2, 5]),
      uniformGrid('7v', 7, 7, 1),
      rowSplitGrid('7_3t4b', [3, 4]),
    ],
  },
  {
    count: 8,
    templates: [
      uniformGrid('8_4x2', 8, 4, 2),
      uniformGrid('8_2x4', 8, 2, 4),
      uniformGrid('8v', 8, 8, 1),
      uniformGrid('8h', 8, 1, 8),
    ],
  },
  {
    count: 9,
    templates: [
      uniformGrid('9_3x3', 9, 3, 3),
      rowSplitGrid('9_4t5b', [4, 5]),
      uniformGrid('9v', 9, 9, 1),
      uniformGrid('9h', 9, 1, 9),
    ],
  },
  {
    count: 10,
    templates: [
      uniformGrid('10_5x2', 10, 5, 2),
      uniformGrid('10v', 10, 10, 1),
      uniformGrid('10_2x5', 10, 2, 5),
    ],
  },
  {
    count: 12,
    templates: [
      uniformGrid('12_4x3', 12, 4, 3),
      uniformGrid('12_3x4', 12, 3, 4),
      uniformGrid('12_6x2', 12, 6, 2),
      uniformGrid('12_2x6', 12, 2, 6),
    ],
  },
  {
    count: 14,
    templates: [
      uniformGrid('14_7x2', 14, 7, 2),
    ],
  },
  {
    count: 16,
    templates: [
      uniformGrid('16_8x2', 16, 8, 2),
      uniformGrid('16_4x4', 16, 4, 4),
    ],
  },
];

export const ALL_LAYOUT_TEMPLATES = CHART_LAYOUT_GROUPS.flatMap((g) => g.templates);

export function getLayoutTemplate(templateId) {
  return ALL_LAYOUT_TEMPLATES.find((t) => t.id === templateId) || ALL_LAYOUT_TEMPLATES[0];
}

export const DEFAULT_LAYOUT_SYNC = {
  symbol: false,
  interval: false,
  dateRange: false,
};

// Paires par défaut variées quand l'utilisateur passe à une grille multi-graphiques
const DEFAULT_DEMO_POOL = [
  'EURUSD', 'GBPJPY', 'XAUUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'US100', 'AUDUSD',
  'USDCAD', 'EURJPY', 'US30', 'ETHUSD', 'NZDUSD', 'EURGBP', 'USDCHF', 'US500',
];

const DEFAULT_BACKTEST_POOL = [
  'frxEURUSD', 'frxGBPJPY', 'frxXAUUSD', 'frxGBPUSD', 'frxUSDJPY', 'cryBTCUSD', 'OTC_NDX', 'frxAUDUSD',
  'frxUSDCAD', 'frxEURJPY', 'OTC_DJI', 'cryETHUSD', 'frxNZDUSD', 'frxEURGBP', 'frxUSDCHF', 'OTC_SPC',
];

function getUserScope() {
  try {
    const u = useAuthStore.getState()?.user;
    if (u?.id || u?._id) return String(u.id || u._id);
    if (u?.email) return String(u.email).toLowerCase();
  } catch (_) {}
  return 'guest';
}

function activeKey(mode) {
  return `lfx_active_layout_${mode}_${getUserScope()}`;
}

function listKey(mode) {
  return `lfx_saved_layouts_${mode}_${getUserScope()}`;
}

export function buildPanesForTemplate(templateId, existingPanes = [], primarySymbol, primaryTimeframe, mode = 'demo', availableSymbols = []) {
  const tpl = getLayoutTemplate(templateId);
  const pool = mode === 'backtest' ? DEFAULT_BACKTEST_POOL : DEFAULT_DEMO_POOL;
  const availList = Array.isArray(availableSymbols) && availableSymbols.length > 0
    ? availableSymbols.map((s) => s?.symbol).filter(Boolean)
    : pool;

  const out = [];
  const usedSyms = new Set();
  const norm = (v) => String(v || '').toUpperCase().replace(/^(FRX|CRY)/, '').replace(/[\/\s_-]/g, '');

  for (let i = 0; i < tpl.count; i++) {
    if (i === 0) {
      const s0 = primarySymbol || existingPanes[0]?.symbol || pool[0];
      usedSyms.add(norm(s0));
      out.push({
        symbol: s0,
        timeframe: primaryTimeframe || existingPanes[0]?.timeframe || 'H1',
      });
    } else if (existingPanes[i]?.symbol) {
      usedSyms.add(norm(existingPanes[i].symbol));
      out.push({
        symbol: existingPanes[i].symbol,
        timeframe: existingPanes[i].timeframe || primaryTimeframe || 'H1',
      });
    } else {
      // Choisir une paire distincte pertinente
      let pick = pool.find((p) => !usedSyms.has(norm(p)))
        || availList.find((p) => !usedSyms.has(norm(p)))
        || pool[i % pool.length];
      usedSyms.add(norm(pick));
      out.push({
        symbol: pick,
        timeframe: primaryTimeframe || 'H1',
      });
    }
  }
  return out;
}

export function loadActiveLayout(mode = 'demo', primarySymbol = 'EURUSD', primaryTimeframe = 'H1') {
  const fallback = {
    id: 'default_my_layout',
    name: 'My Layout',
    templateId: '1x1',
    panes: [{ symbol: primarySymbol, timeframe: primaryTimeframe }],
    sync: { ...DEFAULT_LAYOUT_SYNC },
    updatedAt: Date.now(),
  };
  try {
    const raw = localStorage.getItem(activeKey(mode)) || localStorage.getItem(`lfx_active_layout_${mode}_latest`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const tpl = getLayoutTemplate(parsed.templateId || '1x1');
        const panes = buildPanesForTemplate(
          tpl.id,
          Array.isArray(parsed.panes) ? parsed.panes : [],
          primarySymbol,
          primaryTimeframe,
          mode
        );
        return {
          id: parsed.id || 'default_my_layout',
          name: parsed.name || 'My Layout',
          templateId: tpl.id,
          panes,
          sync: { ...DEFAULT_LAYOUT_SYNC, ...(parsed.sync || {}) },
          updatedAt: parsed.updatedAt || Date.now(),
        };
      }
    }
  } catch (_) {}
  return fallback;
}

export function saveActiveLayout(mode = 'demo', layout) {
  if (!layout) return layout;
  const clean = {
    ...layout,
    updatedAt: layout.updatedAt || Date.now(),
  };
  try {
    const str = JSON.stringify(clean);
    localStorage.setItem(activeKey(mode), str);
    localStorage.setItem(`lfx_active_layout_${mode}_latest`, str);
  } catch (_) {}
  return clean;
}

export function loadSavedLayouts(mode = 'demo', currentLayout = null) {
  try {
    const raw = localStorage.getItem(listKey(mode)) || localStorage.getItem(`lfx_saved_layouts_${mode}_latest`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (_) {}
  if (currentLayout) return [currentLayout];
  return [];
}

export function persistSavedLayouts(mode = 'demo', list) {
  const safe = Array.isArray(list) ? list : [];
  try {
    const str = JSON.stringify(safe);
    localStorage.setItem(listKey(mode), str);
    localStorage.setItem(`lfx_saved_layouts_${mode}_latest`, str);
  } catch (_) {}
  return safe;
}

export function upsertSavedLayout(mode = 'demo', layout) {
  const existing = loadSavedLayouts(mode);
  const stamped = { ...layout, updatedAt: Date.now() };
  const idx = existing.findIndex((item) => item.id === stamped.id);
  const next = idx >= 0
    ? existing.map((item, i) => (i === idx ? stamped : item))
    : [stamped, ...existing];
  persistSavedLayouts(mode, next);
  saveActiveLayout(mode, stamped);
  return { savedLayout: stamped, list: next };
}

export function deleteSavedLayoutById(mode = 'demo', id) {
  const existing = loadSavedLayouts(mode);
  const next = existing.filter((item) => item.id !== id);
  return persistSavedLayouts(mode, next);
}

export function formatLayoutRelativeTime(ts, isEn = false) {
  if (!ts) return isEn ? 'just now' : 'à l’instant';
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
  if (diffSec < 45) return isEn ? 'just now' : 'à l’instant';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isEn ? `${mins}m ago` : `il y a ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `il y a ${hrs} h`;
  const days = Math.floor(hrs / 24);
  return isEn ? `${days}d ago` : `il y a ${days} j`;
}
