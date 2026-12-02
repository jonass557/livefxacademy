import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '../components/ui/button';
import { toast } from 'sonner';
import api from '../lib/api';
import { generateClientFallbackCandles } from '../lib/demoApi';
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
      label: 'Deriv',
      symbols: [
        { symbol: 'frxEURUSD', name: 'EUR / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxGBPUSD', name: 'GBP / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxUSDJPY', name: 'USD / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxAUDUSD', name: 'AUD / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxUSDCAD', name: 'USD / CAD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxUSDCHF', name: 'USD / CHF', category: 'forex', pip: 0.0001 },
        { symbol: 'frxNZDUSD', name: 'NZD / USD', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURGBP', name: 'EUR / GBP', category: 'forex', pip: 0.0001 },
        { symbol: 'frxEURJPY', name: 'EUR / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxGBPJPY', name: 'GBP / JPY', category: 'forex', pip: 0.01 },
        { symbol: 'frxXAUUSD', name: 'Or / USD (Gold)', category: 'metal', pip: 0.1 },
        { symbol: 'frxXAGUSD', name: 'Argent / USD (Silver)', category: 'metal', pip: 0.01 },
        { symbol: 'OTC_SPC', name: 'S&P 500 (US500)', category: 'indice', pip: 0.1 },
        { symbol: 'OTC_NDX', name: 'Nasdaq 100 (US100)', category: 'indice', pip: 0.1 },
        { symbol: 'OTC_DJI', name: 'Dow Jones 30 (US30)', category: 'indice', pip: 1 },
        { symbol: 'cryBTCUSD', name: 'Bitcoin / USD', category: 'crypto', pip: 1 },
        { symbol: 'cryETHUSD', name: 'Ethereum / USD', category: 'crypto', pip: 0.1 },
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
    { key: 'W1', label: '1 semaine' },
    { key: 'MN', label: '1 mois' },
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
// Dès que l'utilisateur choisit la date de début et la date de fin puis valide, le graphique se positionne
// à la date de début (tout en gardant l'historique des années/bougies antérieures) et le Play va de la date de début à la date de fin enregistrée.
function PeriodPicker({ startDate, endDate, onChange, onValidatePeriod, isEn = false }) {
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
  const [draftEnd, setDraftEnd] = useState(endDate);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [startDate, endDate]);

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
  const eParts = parseYMD(draftEnd);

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
    const nextStr = buildDateStr(nextY, nextM, nextD);
    setDraftStart(nextStr);
    if (nextStr > draftEnd) {
      setDraftEnd(nextStr);
    }
  };

  const updateDraftEndPart = (part, val) => {
    const nextY = part === 'y' ? val : eParts.y;
    const nextM = part === 'm' ? val : eParts.m;
    const nextD = part === 'd' ? val : eParts.d;
    const todayStr = toInputDate(new Date());
    let nextStr = buildDateStr(nextY, nextM, nextD);
    if (nextStr > todayStr) nextStr = todayStr;
    setDraftEnd(nextStr);
    if (nextStr < draftStart) {
      setDraftStart(nextStr);
    }
  };

  const fmtShort = (dStr) => {
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return dStr;
    return d.toLocaleDateString(isEn ? 'en-US' : 'fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const label = `${fmtShort(startDate)} → ${fmtShort(endDate)}`;

  const handleValidate = (customStart, customEnd) => {
    const todayStr = toInputDate(new Date());
    let s = customStart || draftStart;
    let e = customEnd || draftEnd;
    if (e > todayStr) e = todayStr;
    if (s > e) s = e;
    setDraftStart(s);
    setDraftEnd(e);
    onChange(s, e);
    onValidatePeriod?.(s, e);
    setOpen(false);
  };

  const setPreset = (days) => {
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 3600 * 1000);
    const s = toInputDate(start);
    const e = toInputDate(end);
    setDraftStart(s);
    setDraftEnd(e);
    handleValidate(s, e);
  };

  const startDaysInMonth = new Date(sParts.y, sParts.m, 0).getDate();
  const endDaysInMonth = new Date(eParts.y, eParts.m, 0).getDate();

  return (
    <Dropdown
      open={open} setOpen={setOpen} width="w-80"
      trigger={<PickerButton icon={CalendarRange} label={isEn ? 'Period' : 'Période'} hideLabelOnMobile value={label} onClick={() => setOpen((o) => !o)} />}
    >
      <div className="p-2.5 space-y-2.5">
        {/* Raccourcis rapides */}
        <div className="flex flex-wrap gap-1">
          {[
            { d: 30, l: isEn ? '1 month' : '1 mois' },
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

        {/* Date de début (Année / Mois / Jour + calendrier natif) */}
        <div className="space-y-1 pt-1 border-t border-border/60">
          <label className="text-xs font-semibold text-foreground flex items-center justify-between">
            <span>{isEn ? 'Start Date' : 'Date de début'}</span>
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
            max={draftEnd}
            onChange={(e) => {
              if (e.target.value) setDraftStart(e.target.value);
            }}
            className="w-full rounded-md border bg-background px-2 py-1 text-xs"
          />
        </div>

        {/* Date de fin (Année / Mois / Jour + calendrier natif) */}
        <div className="space-y-1 pt-1 border-t border-border/60">
          <label className="text-xs font-semibold text-foreground flex items-center justify-between">
            <span>{isEn ? 'End Date' : 'Date de fin'}</span>
            <span className="text-[11px] font-mono text-primary">{draftEnd}</span>
          </label>
          <div className="grid grid-cols-3 gap-1">
            <select
              value={eParts.y}
              onChange={(e) => updateDraftEndPart('y', Number(e.target.value))}
              className="h-7 rounded border bg-background px-1 text-xs font-medium"
              title={isEn ? 'End Year' : 'Année de fin'}
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <select
              value={eParts.m}
              onChange={(e) => updateDraftEndPart('m', Number(e.target.value))}
              className="h-7 rounded border bg-background px-1 text-xs font-medium"
              title={isEn ? 'End Month' : 'Mois de fin'}
            >
              {months.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
            </select>
            <select
              value={Math.min(eParts.d, endDaysInMonth)}
              onChange={(e) => updateDraftEndPart('d', Number(e.target.value))}
              className="h-7 rounded border bg-background px-1 text-xs font-medium"
              title={isEn ? 'End Day' : 'Jour de fin'}
            >
              {Array.from({ length: endDaysInMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{String(d).padStart(2, '0')}</option>
              ))}
            </select>
          </div>
          <input
            type="date"
            value={draftEnd}
            min={draftStart}
            max={toInputDate(new Date())}
            onChange={(e) => {
              if (e.target.value) setDraftEnd(e.target.value);
            }}
            className="w-full rounded-md border bg-background px-2 py-1 text-xs"
          />
        </div>

        {/* Bouton Valider */}
        <Button
          size="sm"
          onClick={() => handleValidate()}
          className="w-full h-8 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90"
        >
          {isEn ? 'Validate Period (Start → End)' : 'Valider la période (Début → Fin)'}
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
  const [candles, setCandles] = useState(null);
  const [loading, setLoading] = useState(true);
  const [replaySignal, setReplaySignal] = useState(0); // incrémenté à chaque clic sur Replay
  const [jumpToStartSignal, setJumpToStartSignal] = useState(0); // incrémenté dès validation d'une date (Année/Mois/Jour)

  const [form, setForm] = useState(() => {
    const end = new Date();
    const start = new Date(end.getTime() - 90 * 24 * 3600 * 1000);
    return {
      provider: 'deriv',
      symbol: 'frxEURUSD',
      timeframe: 'H1',
      start_date: toInputDate(start),
      end_date: toInputDate(end),
      position_size: 0.1,
    };
  });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const provider = useMemo(() => meta?.providers?.find((p) => p.name === form.provider) || DEFAULT_BACKTEST_META.providers[0], [meta, form.provider]);
  const symbols = provider?.symbols || DEFAULT_BACKTEST_META.providers[0].symbols;
  const currentSymbol = symbols.find((s) => s.symbol === form.symbol) || symbols[0];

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

  // Charge les bougies de la période délimitée (avec marge de contexte + fallback).
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api.get('/backtests/candles', {
      params: {
        provider: form.provider, symbol: form.symbol, timeframe: form.timeframe,
        start_date: form.start_date, end_date: form.end_date,
      },
    })
      .then((r) => {
        if (!cancelled) {
          const list = Array.isArray(r.data?.candles) && r.data.candles.length > 0
            ? r.data.candles
            : generateClientFallbackCandles(form.symbol, form.timeframe, 1200);
          setCandles(list);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          const fallback = generateClientFallbackCandles(form.symbol, form.timeframe, 1200);
          setCandles(fallback);
          setError(null);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [form.provider, form.symbol, form.timeframe, form.start_date, form.end_date, reloadKey]);

  const { language } = useLanguageStore();
  const isEn = language === 'en';

  const periodBounds = useMemo(() => ({
    start: Math.floor(new Date(form.start_date).getTime() / 1000),
    end: Math.floor(new Date(form.end_date + 'T23:59:59').getTime() / 1000),
  }), [form.start_date, form.end_date]);

  return (
    <div className="h-full w-full flex-1 min-h-0 flex flex-col overflow-hidden space-y-1 p-0 sm:p-1">
      {/* ==================== BARRE DE CONFIGURATION COMPACTE & ORGANISÉE ==================== */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-1 sm:gap-1.5 rounded-lg border bg-card/90 px-1.5 py-1 sm:px-2 sm:py-1.5 shadow-xs shrink-0" data-chart-toolbar>
        {/* Ligne 1 sur mobile (avec espace réservé à gauche pour le bouton fixe ← Back / Retour) */}
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0 pl-[72px] sm:pl-24">
          <div className="hidden md:flex items-center gap-1.5 pr-1.5 border-r border-border/60 shrink-0">
            <BarChart3 className="h-4 w-4 text-primary" />
            <span className="font-bold text-xs sm:text-sm tracking-tight">Backtesting</span>
          </div>

          <PairPicker symbols={symbols} symbol={form.symbol} onSelect={(s) => set('symbol', s)} isEn={isEn} />
          <GridPicker
            icon={BarChart3} label="TF" value={form.timeframe} width="w-48"
            options={(meta?.timeframes || []).map((t) => ({ key: t.key, label: t.key, active: t.key === form.timeframe }))}
            onSelect={(t) => set('timeframe', t)}
          />
          <GridPicker
            icon={Coins} label="Lot" value={form.position_size} width="w-48"
            options={LOTS.map((l) => ({ key: l, label: String(l), active: l === Number(form.position_size) }))}
            onSelect={(l) => set('position_size', l)}
          />

          {/* Sur écran sm+, Période reste sur la même ligne principale */}
          <div className="hidden sm:block">
            <PeriodPicker
              startDate={form.start_date} endDate={form.end_date}
              onChange={(s, e) => setForm((f) => ({ ...f, start_date: s, end_date: e }))}
              onValidatePeriod={(s, e) => {
                setForm((f) => ({ ...f, start_date: s, end_date: e }));
                setJumpToStartSignal((n) => n + 1);
              }}
              isEn={isEn}
            />
          </div>
        </div>

        {/* Ligne 2 sur mobile : Période + Solde Initial + Bouton Replay bien alignés sur une seule ligne */}
        <div className="flex items-center justify-between sm:justify-end gap-1 sm:gap-2 shrink-0">
          <div className="sm:hidden">
            <PeriodPicker
              startDate={form.start_date} endDate={form.end_date}
              onChange={(s, e) => setForm((f) => ({ ...f, start_date: s, end_date: e }))}
              onValidatePeriod={(s, e) => {
                setForm((f) => ({ ...f, start_date: s, end_date: e }));
                setJumpToStartSignal((n) => n + 1);
              }}
              isEn={isEn}
            />
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 ml-auto sm:ml-0">
            <div className="flex items-center gap-1 rounded-md border bg-muted/30 px-1.5 py-0.5 h-7 sm:h-8 text-[11px] sm:text-xs font-semibold tabular-nums">
              <Wallet className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-primary shrink-0" />
              <span className="text-muted-foreground text-[11px] hidden md:inline">{isEn ? 'Balance :' : 'Solde :'}</span>
              <span>{fmtMoney(INITIAL_BALANCE)} $</span>
            </div>

            <Button
              size="sm"
              onClick={() => setReplaySignal((n) => n + 1)}
              disabled={loading || !candles?.length}
              className="h-7 sm:h-8 px-2.5 sm:px-3 gap-1 bg-gradient-to-r from-primary to-purple-600 hover:opacity-90 text-[11px] sm:text-xs font-semibold shadow-xs"
            >
              <Film className="h-3.5 w-3.5" /> <span>Replay</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ==================== GRAPHIQUE / REPLAY MANUEL ==================== */}
      <ChartErrorBoundary>
        <ReplayChart
          candles={candles}
          symbol={form.symbol}
          symbolName={currentSymbol?.name}
          symbols={symbols}
          onSelectSymbol={(s) => set('symbol', s)}
          timeframe={form.timeframe}
          timeframes={(meta?.timeframes || []).map((t) => t.key)}
          onSelectTimeframe={(t) => set('timeframe', t)}
          periodBounds={periodBounds}
          pip={currentSymbol?.pip || 0.0001}
          lot={Number(form.position_size)}
          initialBalance={INITIAL_BALANCE}
          loading={loading}
          replaySignal={replaySignal}
          jumpToStartSignal={jumpToStartSignal}
          error={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </ChartErrorBoundary>
    </div>
  );
};

export default Backtesting;
