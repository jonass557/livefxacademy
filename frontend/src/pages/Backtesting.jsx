import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';
import api from '../lib/api';
import { generateClientFallbackCandles } from '../lib/demoApi';
import { loadLastMarket, saveLastMarket } from '../lib/favoriteMarkets';
import ReplayChart from '../components/backtest/ReplayChart';
import { Dropdown, ChartErrorBoundary } from '../components/backtest/chartShared';
import {
  Film, BarChart3, ChevronDown, CalendarRange, Coins, LineChart, Wallet,
} from 'lucide-react';
import { useLanguageStore } from '../store/languageStore';

const toInputDate = (d) => d.toISOString().slice(0, 10);
const fmtMoney = (n) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: 2 });

const INITIAL_BALANCE = 10000; // solde initial fixe du simulateur
const LOTS = [0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5];

const DEFAULT_BACKTEST_META = {
  providers: [
    {
      name: 'deriv',
      label: 'LiveFX Markets',
      symbols: [
        { symbol: 'frxEURUSD', name: 'EUR / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxGBPUSD', name: 'GBP / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxUSDJPY', name: 'USD / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxUSDCHF', name: 'USD / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxUSDCAD', name: 'USD / CAD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxAUDUSD', name: 'AUD / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxNZDUSD', name: 'NZD / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURGBP', name: 'EUR / GBP', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURJPY', name: 'EUR / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxEURCHF', name: 'EUR / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURCAD', name: 'EUR / CAD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURAUD', name: 'EUR / AUD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURNZD', name: 'EUR / NZD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxGBPJPY', name: 'GBP / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxGBPCHF', name: 'GBP / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxGBPCAD', name: 'GBP / CAD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxGBPAUD', name: 'GBP / AUD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxGBPNZD', name: 'GBP / NZD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxAUDJPY', name: 'AUD / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxAUDCHF', name: 'AUD / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxAUDCAD', name: 'AUD / CAD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxAUDNZD', name: 'AUD / NZD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxCADJPY', name: 'CAD / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxCADCHF', name: 'CAD / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxCHFJPY', name: 'CHF / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxNZDJPY', name: 'NZD / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxNZDCHF', name: 'NZD / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxNZDCAD', name: 'NZD / CAD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxXAUUSD', name: 'Or / USD (Gold)', category: 'metal', pip: 0.1 },
        { symbol: 'frxXAGUSD', name: 'Argent / USD (Silver)', category: 'metal', pip: 0.01 },
        { symbol: 'frxXPTUSD', name: 'Platine / USD (Platinum)', category: 'metal', pip: 0.1 },
        { symbol: 'frxXPDUSD', name: 'Palladium / USD (Palladium)', category: 'metal', pip: 0.1 },
        { symbol: 'OTC_SPC', name: 'S&P 500 (US500)', category: 'index', pip: 0.1 },
        { symbol: 'OTC_NDX', name: 'Nasdaq 100 (US100)', category: 'index', pip: 0.1 },
        { symbol: 'OTC_DJI', name: 'Dow Jones 30 (US30)', category: 'index', pip: 1 },
        { symbol: 'OTC_FTSE', name: 'UK 100 (FTSE)', category: 'index', pip: 0.1 },
        { symbol: 'OTC_GDAXI', name: 'DE 40 (DAX)', category: 'index', pip: 0.1 },
        { symbol: 'OTC_FCHI', name: 'FR 40 (CAC 40)', category: 'index', pip: 0.1 },
        { symbol: 'OTC_N225', name: 'JP 225 (Nikkei)', category: 'index', pip: 1 },
        { symbol: 'cryBTCUSD', name: 'Bitcoin / USD', category: 'crypto', pip: 1 },
        { symbol: 'cryETHUSD', name: 'Ethereum / USD', category: 'crypto', pip: 0.1 },
        { symbol: 'crySOLUSD', name: 'Solana / USD', category: 'crypto', pip: 0.01 },
        { symbol: 'cryXRPUSD', name: 'Ripple / USD', category: 'crypto', pip: 0.0001 },
        { symbol: 'cryLTCUSD', name: 'Litecoin / USD', category: 'crypto', pip: 0.01 },
        { symbol: 'R_10', name: 'Volatility 10 Index', category: 'synthetic', pip: 0.001 },
        { symbol: 'R_25', name: 'Volatility 25 Index', category: 'synthetic', pip: 0.001 },
        { symbol: 'R_50', name: 'Volatility 50 Index', category: 'synthetic', pip: 0.0001 },
        { symbol: 'R_75', name: 'Volatility 75 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'R_100', name: 'Volatility 100 Index', category: 'synthetic', pip: 0.01 },
        { symbol: '1HZ10V', name: 'Volatility 10 (1s) Index', category: 'synthetic', pip: 0.01 },
        { symbol: '1HZ25V', name: 'Volatility 25 (1s) Index', category: 'synthetic', pip: 0.01 },
        { symbol: '1HZ50V', name: 'Volatility 50 (1s) Index', category: 'synthetic', pip: 0.01 },
        { symbol: '1HZ75V', name: 'Volatility 75 (1s) Index', category: 'synthetic', pip: 0.01 },
        { symbol: '1HZ100V', name: 'Volatility 100 (1s) Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'BOOM500', name: 'Boom 500 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'BOOM1000', name: 'Boom 1000 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'CRASH500', name: 'Crash 500 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'CRASH1000', name: 'Crash 1000 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'stpRNG', name: 'Step Index', category: 'synthetic', pip: 0.1 },
        { symbol: 'JD10', name: 'Jump 10 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'JD50', name: 'Jump 50 Index', category: 'synthetic', pip: 0.01 },
        { symbol: 'JD100', name: 'Jump 100 Index', category: 'synthetic', pip: 0.01 },
      ],
    },
  ],
  timeframes: [
    { key: 'M1', label: '1 min' },
    { key: 'M5', label: '5 min' },
    { key: 'M15', label: '15 min' },
    { key: 'M30', label: '30 min' },
    { key: 'H1', label: '1 heure' },
    { key: 'H2', label: '2 heures' },
    { key: 'H4', label: '4 heures' },
    { key: 'H6', label: '6 heures' },
    { key: 'H8', label: '8 heures' },
    { key: 'D1', label: '1 jour' },
    { key: 'W1', label: 'Weekly (1 semaine)' },
    { key: 'MN', label: 'Monthly (1 mois)' },
    { key: '3M', label: '3 mois' },
  ],
};

// Bouton compact de la barre de réglages (libellé + valeur + chevron).
function PickerButton({ icon: Icon, label, value, onClick, hideLabelOnMobile = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-w-0 items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 h-7 text-[11px] hover:bg-muted transition-colors sm:px-2.5 sm:py-1 sm:h-8 sm:text-xs"
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-primary" />}
      {label && (
        <span className={`shrink-0 text-[10px] sm:text-xs text-muted-foreground ${hideLabelOnMobile ? 'hidden sm:inline' : ''}`}>
          {label}
        </span>
      )}
      <span className="min-w-0 truncate text-left font-semibold">{value}</span>
      <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
    </button>
  );
}

// Sélecteur de paire par catégorie (Forex, Métaux, Indices, Crypto).
function PairPicker({ symbols, symbol, onSelect, isEn = false }) {
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState(null);
  const current = symbols.find((s) => s.symbol === symbol);
  const categories = useMemo(() => {
    const out = [];
    for (const s of symbols) { const c = s.category || 'forex'; if (!out.includes(c)) out.push(c); }
    return out;
  }, [symbols]);
  const activeCat = cat || current?.category || categories[0];
  const categoryLabels = {
    forex: 'Forex',
    metal: isEn ? 'Metals' : 'Métaux',
    indice: 'Indices',
    crypto: 'Crypto',
  };
  const compactName = (current?.name || '—').replace(/\s*\/\s*/g, '/');
  return (
    <Dropdown
      open={open} setOpen={setOpen} width="w-72"
      trigger={<PickerButton icon={LineChart} label={isEn ? 'Pair' : 'Paire'} hideLabelOnMobile value={compactName} onClick={() => setOpen((o) => !o)} />}
    >
      <div className="p-2 space-y-2">
        <div className="flex flex-wrap gap-1">
          {categories.map((c) => (
            <Button key={c} size="sm" variant={activeCat === c ? 'default' : 'ghost'} className="h-6 px-2 text-xs" onClick={() => setCat(c)}>
              {categoryLabels[c] || c}
            </Button>
          ))}
        </div>
        <div className="max-h-52 overflow-y-auto">
          {symbols.filter((s) => (s.category || 'forex') === activeCat).map((s) => (
            <button
              key={s.symbol}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted ${s.symbol === symbol ? 'bg-muted font-medium' : ''}`}
              onClick={() => { onSelect(s.symbol); setOpen(false); }}
            >
              {s.name}
              {s.symbol === symbol && <span className="text-primary text-xs">●</span>}
            </button>
          ))}
        </div>
      </div>
    </Dropdown>
  );
}

// Sélecteur générique en grille (timeframes, lots…).
function GridPicker({ icon, label, value, options, onSelect, width = 'w-56', hideLabelOnMobile = false }) {
  const [open, setOpen] = useState(false);
  return (
    <Dropdown
      open={open} setOpen={setOpen} width={width}
      trigger={<PickerButton icon={icon} label={label} hideLabelOnMobile={hideLabelOnMobile} value={value} onClick={() => setOpen((o) => !o)} />}
    >
      <div className="p-2 flex flex-wrap gap-1">
        {options.map((o) => (
          <Button
            key={o.key} size="sm" variant={o.active ? 'default' : 'outline'} className="h-7 px-2.5 text-xs"
            onClick={() => { onSelect(o.key); setOpen(false); }}
          >
            {o.label}
          </Button>
        ))}
      </div>
    </Dropdown>
  );
}

// Sélecteur de période (date de début et date de fin de l'analyse, avec toutes les années disponibles).
// Sélecteur de date de début uniquement : dès que l'utilisateur choisit sa date de début et valide,
// le graphique coupe automatiquement exactement à cette date (tout en conservant l'historique antérieur) pour lancer le Replay.
function PeriodPicker({ startDate, onChange, onValidateStart, isEn = false }) {
  const [open, setOpen] = useState(false);

  const parseYMD = (dStr) => {
    const parts = String(dStr || '').split('-').map(Number);
    const now = new Date();
    const y = parts[0] && parts[0] >= 1990 ? parts[0] : now.getFullYear();
    const m = parts[1] && parts[1] >= 1 && parts[1] <= 12 ? parts[1] : (now.getMonth() + 1);
    const d = parts[2] && parts[2] >= 1 && parts[2] <= 31 ? parts[2] : now.getDate();
    return { y, m, d };
  };

  const [draftStart, setDraftStart] = useState(startDate);

  useEffect(() => {
    setDraftStart(startDate);
  }, [startDate]);

  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const list = [];
    for (let y = currentYear; y >= 2000; y--) list.push(y);
    return list;
  }, [currentYear]);

  const months = useMemo(() => (
    isEn
      ? [
          { v: 1, l: '01 - Jan' }, { v: 2, l: '02 - Feb' }, { v: 3, l: '03 - Mar' }, { v: 4, l: '04 - Apr' },
          { v: 5, l: '05 - May' }, { v: 6, l: '06 - Jun' }, { v: 7, l: '07 - Jul' }, { v: 8, l: '08 - Aug' },
          { v: 9, l: '09 - Sep' }, { v: 10, l: '10 - Oct' }, { v: 11, l: '11 - Nov' }, { v: 12, l: '12 - Dec' },
        ]
      : [
          { v: 1, l: '01 - Janv.' }, { v: 2, l: '02 - Févr.' }, { v: 3, l: '03 - Mars' }, { v: 4, l: '04 - Avr.' },
          { v: 5, l: '05 - Mai' }, { v: 6, l: '06 - Juin' }, { v: 7, l: '07 - Juil.' }, { v: 8, l: '08 - Août' },
          { v: 9, l: '09 - Sept.' }, { v: 10, l: '10 - Oct.' }, { v: 11, l: '11 - Nov.' }, { v: 12, l: '12 - Déc.' },
        ]
  ), [isEn]);

  const sParts = parseYMD(draftStart);

  const buildDateStr = (y, m, d) => {
    const maxDay = new Date(y, m, 0).getDate();
    const safeDay = Math.min(Math.max(1, d), maxDay);
    const pad = (n) => String(n).padStart(2, '0');
    return `${y}-${pad(m)}-${pad(safeDay)}`;
  };

  const updateDraftStartPart = (part, val) => {
    const nextY = part === 'y' ? val : sParts.y;
    const nextM = part === 'm' ? val : sParts.m;
    const nextD = part === 'd' ? val : sParts.d;
    const todayStr = toInputDate(new Date());
    let nextStr = buildDateStr(nextY, nextM, nextD);
    if (nextStr > todayStr) nextStr = todayStr;
    setDraftStart(nextStr);
  };

  const fmtCompact = (dStr) => {
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    return d.toLocaleDateString(isEn ? 'en-US' : 'fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  };
  const label = fmtCompact(startDate);

  const handleValidate = (customStart) => {
    const todayStr = toInputDate(new Date());
    let s = customStart || draftStart;
    if (s > todayStr) s = todayStr;
    setDraftStart(s);
    onChange(s);
    onValidateStart?.(s);
    setOpen(false);
  };

  const setPreset = (days) => {
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 3600 * 1000);
    const s = toInputDate(start);
    setDraftStart(s);
    handleValidate(s);
  };

  const startDaysInMonth = new Date(sParts.y, sParts.m, 0).getDate();

  return (
    <Dropdown
      open={open} setOpen={setOpen} width="w-80"
      trigger={
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title={isEn ? 'Choose backtest start date (automatically cuts chart there)' : 'Choisir la date de début pour couper et lancer le backtesting'}
          className="inline-flex min-w-0 items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 h-7 text-[11px] hover:bg-muted transition-colors sm:px-2 sm:h-7 sm:text-xs"
        >
          <CalendarRange className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="hidden 2xl:inline shrink-0 text-xs text-muted-foreground">
            {isEn ? 'Start:' : 'Début :'}
          </span>
          <span className="min-w-0 truncate text-left font-semibold tabular-nums">{label}</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
        </button>
      }
    >
      <div className="p-2.5 space-y-2.5">
        {/* Raccourcis rapides */}
        <div className="flex flex-wrap gap-1">
          {[
            { d: 30, l: isEn ? '1 month ago' : 'Il y a 1 mois' },
            { d: 90, l: isEn ? '3 months' : '3 mois' },
            { d: 180, l: isEn ? '6 months' : '6 mois' },
            { d: 365, l: isEn ? '1 year' : '1 an' },
            { d: 730, l: isEn ? '2 years' : '2 ans' },
            { d: 1825, l: isEn ? '5 years' : '5 ans' },
          ].map((p) => (
            <Button key={p.d} size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={() => setPreset(p.d)}>
              {p.l}
            </Button>
          ))}
        </div>

        {/* Date de début uniquement (Année / Mois / Jour + calendrier natif) */}
        <div className="space-y-1.5 pt-1 border-t border-border/60">
          <label className="text-xs font-semibold text-foreground flex items-center justify-between">
            <span>{isEn ? 'Start Date (Cut & Replay)' : 'Date de début (Coupe & Replay)'}</span>
            <span className="text-[11px] font-mono text-primary">{draftStart}</span>
          </label>
          <div className="grid grid-cols-3 gap-1">
            <select
              value={sParts.y}
              onChange={(e) => updateDraftStartPart('y', Number(e.target.value))}
              className="h-7 rounded border bg-background px-1 text-xs font-medium"
              title={isEn ? 'Start Year' : 'Année de début'}
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select
              value={sParts.m}
              onChange={(e) => updateDraftStartPart('m', Number(e.target.value))}
              className="h-7 rounded border bg-background px-1 text-xs font-medium"
              title={isEn ? 'Start Month' : 'Mois de début'}
            >
              {months.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
            </select>
            <select
              value={Math.min(sParts.d, startDaysInMonth)}
              onChange={(e) => updateDraftStartPart('d', Number(e.target.value))}
              className="h-7 rounded border bg-background px-1 text-xs font-medium"
              title={isEn ? 'Start Day' : 'Jour de début'}
            >
              {Array.from({ length: startDaysInMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{String(d).padStart(2, '0')}</option>
              ))}
            </select>
          </div>
          <input
            type="date"
            value={draftStart}
            min="2000-01-01"
            max={toInputDate(new Date())}
            onChange={(e) => {
              if (e.target.value) setDraftStart(e.target.value);
            }}
            className="w-full rounded-md border bg-background px-2 py-1 text-xs"
          />
        </div>

        {/* Bouton Valider : place l'outil Cut exactement à cette date de début */}
        <Button
          size="sm"
          onClick={() => handleValidate()}
          className="w-full h-8 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {isEn ? 'Cut Chart at Start Date' : 'Couper exactement à cette date'}
        </Button>
      </div>
    </Dropdown>
  );
}

/**
 * Studio de backtesting manuel : le trader choisit la paire (par catégorie),
 * le timeframe, la période (délimitée sur le graphique) et le lot, puis
 * clique sur Replay. Le graphique rejoue la période bougie par bougie — de
 * la date de début à la date de fin — et le trader prend LUI-MÊME ses
 * positions Buy/Sell pour vérifier sa stratégie. Aucune position automatique.
 * Solde initial : 10 000 $.
 */
const Backtesting = () => {
  const [meta, setMeta] = useState(DEFAULT_BACKTEST_META);
  const [candlesState, setCandlesState] = useState({ symbol: null, timeframe: null, list: null });
  const [loading, setLoading] = useState(true);
  const [replaySignal, setReplaySignal] = useState(0); // incrémenté à chaque clic sur Replay
  const [jumpToStartSignal, setJumpToStartSignal] = useState(0); // incrémenté dès validation d'une date (Année/Mois/Jour)

  const [form, setForm] = useState(() => {
    const today = new Date();
    const start = new Date(today.getTime() - 90 * 24 * 3600 * 1000);
    const saved = loadLastMarket('backtest', 'frxEURUSD', 'H1');
    return {
      provider: 'deriv',
      symbol: saved.symbol || 'frxEURUSD',
      timeframe: saved.timeframe || 'H1',
      start_date: toInputDate(start),
      position_size: 0.1,
    };
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    saveLastMarket('backtest', form.symbol, form.timeframe);
  }, [form.symbol, form.timeframe]);

  const provider = useMemo(() => meta?.providers?.find((p) => p.name === form.provider) || DEFAULT_BACKTEST_META.providers[0], [meta, form.provider]);
  const symbols = useMemo(() => {
    const map = new Map();
    const addList = (arr) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((s) => {
        if (s?.symbol && !map.has(s.symbol)) map.set(s.symbol, s);
      });
    };
    addList(provider?.symbols);
    addList(DEFAULT_BACKTEST_META.providers[0].symbols);
    return Array.from(map.values());
  }, [provider]);

  const findBacktestSymbol = (list, target) => {
    if (!Array.isArray(list) || !target) return null;
    const exact = list.find((s) => s.symbol === target);
    if (exact) return exact;
    const clean = (v) => String(v || '').toUpperCase().replace(/[\/\s_-]/g, '')
      .replace(/^FRX/, '').replace(/^CRY/, '')
      .replace(/^OTCSPC$|^SPX500$|^SPX$/, 'US500')
      .replace(/^OTCNDX$|^NAS100$|^NDQ$/, 'US100')
      .replace(/^OTCDJI$|^DJI$/, 'US30')
      .replace(/USDT$/, 'USD');
    const tKey = clean(target);
    return list.find((s) => clean(s.symbol) === tKey) || null;
  };

  const currentSymbol = useMemo(() => {
    const found = findBacktestSymbol(symbols, form.symbol)
      || findBacktestSymbol(DEFAULT_BACKTEST_META.providers[0].symbols, form.symbol);
    if (found) return found;
    const bare = String(form.symbol || 'EURUSD').replace(/^(frx|cry)/i, '');
    return {
      symbol: form.symbol,
      name: bare.length === 6 && /^[A-Z]{6}$/i.test(bare) ? `${bare.slice(0, 3)} / ${bare.slice(3)}` : bare,
      pip: bare.includes('JPY') ? 0.01 : bare.length === 6 ? 0.0001 : 0.1,
    };
  }, [symbols, form.symbol]);

  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    api.get('/backtests/meta')
      .then((r) => {
        if (r.data?.providers?.length) setMeta(r.data);
      })
      .catch(() => {
        setMeta(DEFAULT_BACKTEST_META);
      });
  }, []);

  // Charge les bougies depuis avant la date de début choisie jusqu'à aujourd'hui (avec historique antérieur conservé).
  useEffect(() => {
    let cancelled = false;
    const reqSymbol = form.symbol;
    const reqTf = form.timeframe;
    const cacheKey = `lfx_bt_candles_${reqSymbol}_${reqTf}_${form.start_date}`;
    let hasCached = false;

    try {
      const cachedRaw = sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.open > 0) {
          setCandlesState({ symbol: reqSymbol, timeframe: reqTf, list: parsed });
          hasCached = true;
        }
      }
    } catch (_) {}

    if (!hasCached) {
      setLoading(true);
    }
    setError(null);

    api.get('/backtests/candles', {
      params: {
        provider: form.provider, symbol: reqSymbol, timeframe: reqTf,
        start_date: form.start_date,
      },
      timeout: 12000,
      maxRetries: 1,
    })
      .then((r) => {
        if (!cancelled) {
          const list = Array.isArray(r.data?.candles) && r.data.candles.length > 0
            ? r.data.candles
            : generateClientFallbackCandles(reqSymbol, reqTf, 1200);
          setCandlesState({ symbol: reqSymbol, timeframe: reqTf, list });
          try { sessionStorage.setItem(cacheKey, JSON.stringify(list)); } catch (_) {}
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          if (!hasCached) {
            const fallback = generateClientFallbackCandles(reqSymbol, reqTf, 1200);
            setCandlesState({ symbol: reqSymbol, timeframe: reqTf, list: fallback });
          }
          setError(null);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [form.provider, form.symbol, form.timeframe, form.start_date, reloadKey]);

  const { language } = useLanguageStore();
  const isEn = language === 'en';

  const periodBounds = useMemo(() => ({
    start: Math.floor(new Date(`${form.start_date}T00:00:00`).getTime() / 1000),
    end: null,
  }), [form.start_date]);

  const toolbarExtras = (
    <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
      <GridPicker
        icon={Coins} label="Lot" value={form.position_size} width="w-48"
        options={LOTS.map((l) => ({ key: l, label: String(l), active: l === Number(form.position_size) }))}
        onSelect={(l) => set('position_size', l)}
      />
      <PeriodPicker
        startDate={form.start_date}
        onChange={(s) => setForm((f) => ({ ...f, start_date: s }))}
        onValidateStart={(s) => {
          setForm((f) => ({ ...f, start_date: s }));
          setJumpToStartSignal((n) => n + 1);
        }}
        isEn={isEn}
      />
    </div>
  );

  return (
    <div className="h-full w-full flex-1 min-h-0 flex flex-col overflow-hidden p-0 sm:p-1">
      {/* ==================== GRAPHIQUE / REPLAY MANUEL ==================== */}
      <ChartErrorBoundary>
        <ReplayChart
          candles={candlesState.list}
          candlesSymbol={candlesState.symbol}
          symbol={form.symbol}
          symbolName={currentSymbol?.name}
          symbols={symbols}
          onSelectSymbol={(s) => {
            const matched = findBacktestSymbol(symbols, s) || findBacktestSymbol(DEFAULT_BACKTEST_META.providers[0].symbols, s);
            set('symbol', matched ? matched.symbol : s);
          }}
          timeframe={form.timeframe}
          timeframes={Array.from(new Set([
            ...(meta?.timeframes || DEFAULT_BACKTEST_META.timeframes).map((t) => t.key),
            'W1', 'MN', '3M',
          ]))}
          onSelectTimeframe={(t) => set('timeframe', t)}
          periodBounds={periodBounds}
          pip={currentSymbol?.pip || 0.0001}
          lot={Number(form.position_size)}
          initialBalance={INITIAL_BALANCE}
          loading={loading}
          replaySignal={replaySignal}
          jumpToStartSignal={jumpToStartSignal}
          toolbarExtras={toolbarExtras}
          error={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </ChartErrorBoundary>
    </div>
  );
};

export default Backtesting;
