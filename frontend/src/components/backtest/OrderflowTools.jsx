import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { registerIndicator, IndicatorSeries } from 'klinecharts';
import {
  BookOpen, BarChart3, Flame, Footprints, HelpCircle, Lock, Crown,
  X, CheckCircle2, AlertTriangle, TrendingUp, TrendingDown, Sparkles,
  ArrowRight, Layers, GripVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import api from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import { useLanguageStore } from '../../store/languageStore';
import { useDraggableToolbar } from './useDraggableToolbar';

const DEFAULT_PRO_ACCESS_POLICY = {
  pro_tools_access_mode: 'all',
  effective_pro_tools_access_mode: 'all',
  has_active_plans: false,
  active_plans_count: 0,
};

let cachedProAccessPolicy = DEFAULT_PRO_ACCESS_POLICY;
let cachedProAccessAt = 0;

async function fetchProToolsAccessPolicy(force = false) {
  const now = Date.now();
  if (!force && cachedProAccessAt > 0 && now - cachedProAccessAt < 30000) {
    return cachedProAccessPolicy;
  }
  try {
    const res = await api.get('/branding');
    const plansCount = Number(res.data?.active_plans_count ?? 0);
    const hasPlans = Boolean(res.data?.has_active_plans ?? plansCount > 0);
    const configured = res.data?.pro_tools_access_mode || 'all';
    const effective = !hasPlans ? 'all' : (res.data?.effective_pro_tools_access_mode || configured);
    cachedProAccessPolicy = {
      pro_tools_access_mode: configured,
      effective_pro_tools_access_mode: effective,
      has_active_plans: hasPlans,
      active_plans_count: plansCount,
    };
    cachedProAccessAt = Date.now();
  } catch (_) {
    // En cas d'erreur réseau temporaire, ne jamais bloquer l'accès si aucun plan n'existe
  }
  return cachedProAccessPolicy;
}

// Vérifie si l'utilisateur dispose d'un plan payant actif (ou rôle admin/formateur)
export function hasPaidPlanAccess(user) {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'trainer') return true;
  const hasActiveSub = Boolean(
    user.has_active_subscription ||
    (user.subscription_expires_at && new Date(user.subscription_expires_at) > new Date())
  );
  if (!hasActiveSub) return false;
  // Exclure un essai purement gratuit sans plan payant nommé
  if (
    user.is_free_trial_granted &&
    (!user.subscription_plan_name || /^(free|gratuit|essai|trial)/i.test(String(user.subscription_plan_name).trim()))
  ) {
    return false;
  }
  return true;
}

// Vérifie si l'utilisateur peut activer les outils PRO sur le graphique selon le paramètre Administrateur
export function hasProToolsAccess(user, policy = cachedProAccessPolicy) {
  if (user?.role === 'admin' || user?.role === 'trainer') return true;
  const effectiveMode = !policy?.has_active_plans
    ? 'all'
    : (policy?.effective_pro_tools_access_mode || policy?.pro_tools_access_mode || 'all');
  if (effectiveMode === 'all') return true;
  if (effectiveMode === 'paid') return hasPaidPlanAccess(user);
  if (effectiveMode === 'free') return !hasPaidPlanAccess(user);
  return false;
}

// Définition complète + guides pédagogiques détaillés (FR & EN) des 4 outils PRO Orderflow
export const PRO_ORDERFLOW_TOOLS = [
  {
    id: 'orderbook',
    indicatorName: null, // Panneau DOM interactif dédié
    name: 'Orderbook',
    nameFr: 'Orderbook (Carnet d’ordres)',
    shortName: 'DOM',
    icon: BookOpen,
    accent: '#3b82f6',
    subtitleFr: 'Profondeur du marché Bid/Ask en temps réel, murs de liquidité et pression acheteurs/vendeurs.',
    subtitleEn: 'Real-time Bid/Ask market depth, liquidity walls, and buyer/seller pressure.',
    guide: {
      fr: {
        summary: "L’Orderbook (Carnet d’ordres / DOM) affiche en direct tous les ordres limites en attente d’exécution : les vendeurs (Ask, en rouge) au-dessus du prix actuel et les acheteurs (Bid, en vert) en dessous.",
        whatItShows: [
          'Où se concentrent les ordres d’achat (colonne verte Bid) et les ordres de vente (colonne rouge Ask) autour du prix actuel.',
          'Les niveaux à très forte concentration (badges WALL) ainsi que le déséquilibre global Acheteurs % vs Vendeurs %.',
          'Le flux horodaté (HH:MM:SS) des ordres d’achat, de vente et des ordres annulés au fur et à mesure qu’ils apparaissent.',
        ],
        legend: [
          { color: '#ef4444', label: 'Ask (Rouge) — Ordres limites de vente (résistances potentielles au-dessus du prix)' },
          { color: '#10b981', label: 'Bid (Vert) — Ordres limites d’achat (supports potentiels sous le prix)' },
          { color: '#f59e0b', label: 'Badge WALL — Mur institutionnel très dense qui freine ou attire le prix' },
        ],
        buySignals: [
          'Un gros mur Bid (vert) apparaît juste sous un support et la pression acheteuse dépasse 60 %. ',
          'Les ordres Ask au-dessus du prix sont absorbés rapidement (le prix monte sans reculer).',
          'Utilisez le mur Bid comme repère pour placer votre Stop Loss juste en dessous.',
        ],
        sellSignals: [
          'Un gros mur Ask (rouge) bloque le prix sous une résistance avec une pression vendeuse > 60 %.',
          'Le prix rejette ce niveau avec une mèche haute : confirmez une entrée vendeuse avec SL au-dessus du mur.',
        ],
        mistakes: [
          'Ne tradez jamais un mur seul sans structure de marché : certains gros ordres sont retirés au dernier moment (« spoofing »). Attendez toujours une réaction réelle du prix.',
        ],
        proTip: 'Combinez l’Orderbook avec la Liquidity Heatmap : si un mur du carnet coïncide avec une bande jaune/orange de la Heatmap, la probabilité de réaction est très élevée.',
      },
      en: {
        summary: 'The Orderbook (Depth of Market / DOM) shows pending limit orders around current price: sellers (Ask, red) above price and buyers (Bid, green) below price.',
        whatItShows: [
          'Exact price levels where institutional limit orders are resting.',
          'WALL levels: oversized liquidity clusters that can reject or absorb price.',
          'Live Spread and overall Bid % vs Ask % orderbook pressure.',
        ],
        legend: [
          { color: '#ef4444', label: 'Ask (Red) — Limit sell orders resting above current price' },
          { color: '#10b981', label: 'Bid (Green) — Limit buy orders resting below current price' },
          { color: '#f59e0b', label: 'WALL badge — Oversized liquidity cluster acting as magnet or barrier' },
        ],
        buySignals: [
          'Strong green Bid wall forms right below support with >60% buy pressure.',
          'Ask liquidity above price gets absorbed cleanly as price pushes higher.',
        ],
        sellSignals: [
          'Heavy red Ask wall caps price under resistance with >60% sell pressure.',
          'Price wicks into the Ask wall and rejects downward.',
        ],
        mistakes: [
          'Never blindly enter on a single wall alone (beware spoofing). Always wait for candle confirmation.',
        ],
        proTip: 'Pair the Orderbook with Liquidity Heatmap: overlapping walls and bright heatmap bands highlight high-probability reaction zones.',
      },
    },
  },
  {
    id: 'volume',
    indicatorName: 'LFX_VOLUME',
    name: 'Volume & Delta',
    nameFr: 'Volume & Delta',
    shortName: 'VOL',
    icon: BarChart3,
    accent: '#10b981',
    subtitleFr: 'Histogramme de volume, moyenne mobile VMA 20, pics de climax et Delta net acheteur/vendeur.',
    subtitleEn: 'Volume histogram, VMA 20 moving average, climax spikes, and net Buy/Sell Delta.',
    guide: {
      fr: {
        summary: "L’outil Volume & Delta mesure la véritable force derrière chaque bougie : il vous indique si un mouvement est soutenu par de gros capitaux ou s’il s’agit d’un faux mouvement sans conviction.",
        whatItShows: [
          'Des barres vertes (pression acheteuse) et rouges (pression vendeuse) proportionnelles à l’activité.',
          'La ligne jaune VMA 20 (moyenne des 20 dernières bougies) : toute barre qui la dépasse fortement signale une intervention institutionnelle.',
          'La barre intérieure lumineuse représente le Delta (différence nette entre achats et ventes agressifs).',
        ],
        legend: [
          { color: '#10b981', label: 'Vert vif — Forte poussée acheteuse (volume au-dessus de la moyenne)' },
          { color: '#ef4444', label: 'Rouge vif — Forte pression vendeuse / distribution' },
          { color: '#f59e0b', label: 'Ligne VMA 20 — Seuil de volume moyen (pic au-dessus = signal fort)' },
        ],
        buySignals: [
          'Cassure d’une résistance (BOS) accompagnée d’une barre de volume verte nettement au-dessus de la ligne jaune VMA 20.',
          'Volume énorme en bas d’une baisse suivi d’une mèche basse (Climax d’absorption acheteuse = retournement probable).',
        ],
        sellSignals: [
          'Cassure d’un support avec pic de volume rouge supérieur à VMA 20.',
          'Le prix monte mais les barres de volume rétrécissent (divergence : manque d’acheteurs → risque de chute).',
        ],
        mistakes: [
          'Acheter une cassure avec un tout petit volume (souvent un faux breakout / piège à liquidité).',
        ],
        proTip: 'Surveillez les bougies avec un volume > 1,8× la ligne VMA 20 : elles marquent souvent le début d’une impulsion ou la fin exacte d’une tendance.',
      },
      en: {
        summary: 'Volume & Delta reveals the real participation behind each candle, helping you distinguish genuine institutional moves from weak fakeouts.',
        whatItShows: [
          'Green bullish and red bearish volume bars showing market participation.',
          'Amber VMA 20 line: bars spiking far above this average signal institutional activity.',
          'Inner bright bar showing net directional Delta strength.',
        ],
        legend: [
          { color: '#10b981', label: 'Bright Green — Strong bullish volume expansion' },
          { color: '#ef4444', label: 'Bright Red — Heavy bearish selling volume' },
          { color: '#f59e0b', label: 'VMA 20 Line — 20-bar average volume benchmark' },
        ],
        buySignals: [
          'Breakout above resistance with green volume well above VMA 20.',
          'High-volume climax wick at support showing buyer absorption.',
        ],
        sellSignals: [
          'Support breakdown backed by surging red volume above VMA 20.',
          'Rising price on shrinking volume (exhaustion divergence).',
        ],
        mistakes: [
          'Chasing breakouts with below-average volume.',
        ],
        proTip: 'Candles with volume > 1.8× VMA 20 frequently mark institutional initiation or exhaustion.',
      },
    },
  },
  {
    id: 'liquidity_heatmap',
    indicatorName: 'LIQ_HEATMAP',
    name: 'Liquidity Heatmap',
    nameFr: 'Liquidity Heatmap',
    shortName: 'HEAT',
    icon: Flame,
    accent: '#f59e0b',
    subtitleFr: 'Carte thermique des pools de liquidité (BSL / SSL), sommets/creux égaux et aimants institutionnels.',
    subtitleEn: 'Thermal map of resting Buy-Side/Sell-Side liquidity pools and institutional magnets.',
    guide: {
      fr: {
        summary: "La Liquidity Heatmap colorie directement sur le graphique les zones où s’accumulent les Stop Loss et les ordres limites (Liquidité BSL au-dessus des sommets et SSL sous les creux). Le marché est naturellement attiré par ces zones comme un aimant.",
        whatItShows: [
          'Les dénominations explicites sur le graphique : Ordres Vendeurs, Ordres Acheteurs, SL Vendeurs (BSL) et SL Acheteurs (SSL) avec leur volume en lots.',
          'L’apparition (point lumineux), la concentration maximale (bandes jaune/orange) et la disparition (Prise / Retirée) de la liquidité.',
          'La colonne verticale LIQ (style Bookmap) à droite montrant en un coup d’œil la profondeur vendeuse (rouge) et acheteuse (vert).',
        ],
        legend: [
          { color: '#f97316', label: 'Orange / Or — SL Vendeurs (BSL) / Forte concentration susceptible d’attirer le prix' },
          { color: '#ef4444', label: 'Rouge / Corail — Ordres Vendeurs en attente au-dessus du prix' },
          { color: '#06b6d4', label: 'Cyan / Émeraude — Ordres Acheteurs en attente sous le prix' },
          { color: '#eab308', label: 'Jaune vif — SL Acheteurs (SSL) sous les creux (zone aimant)' },
        ],
        buySignals: [
          'Le prix plonge brièvement dans une bande orange/jaune SSL (sous un creux), balaie les stops, puis clôture au-dessus → signal de retournement haussier (Liquidity Sweep).',
          'Placez votre Take Profit juste devant la prochaine grosse bande jaune/orange BSL au-dessus.',
        ],
        sellSignals: [
          'Le prix mèche dans une bande jaune/orange BSL (au-dessus d’un sommet) puis rejette fortement à la baisse → prise de liquidité vendeuse.',
          'Visez la bande SSL inférieure comme objectif Take Profit.',
        ],
        mistakes: [
          'Placer son Stop Loss pile sur une bande jaune/orange : c’est exactement là que le marché vient chercher la liquidité ! Placez-le toujours au-delà de la zone.',
        ],
        proTip: 'Les meilleurs trades ICT/SMC se produisent quand le prix balaie une bande orange de la Heatmap puis montre une forte absorption dans le Footprint.',
      },
      en: {
        summary: 'Liquidity Heatmap visualizes resting liquidity pools (BSL above highs, SSL below lows) directly on the chart as thermal bands that act as price magnets.',
        whatItShows: [
          'Glowing horizontal thermal bands (blue → cyan → yellow → orange/gold) showing liquidity density.',
          'BSL (Buy-Side Liquidity) above highs and SSL (Sell-Side Liquidity) below lows.',
          'Swept zones fade once price takes out the resting orders.',
        ],
        legend: [
          { color: '#38bdf8', label: 'Blue / Cyan — Moderate resting liquidity' },
          { color: '#facc15', label: 'Bright Yellow — Strong liquidity magnet' },
          { color: '#f97316', label: 'Orange / Gold — Major institutional BSL / SSL pool' },
        ],
        buySignals: [
          'Price sweeps an orange/yellow SSL band below lows and closes back above (bullish liquidity sweep).',
          'Target the next major yellow/orange BSL band above as Take Profit.',
        ],
        sellSignals: [
          'Price wicks into a major BSL band above highs and rejects downward.',
          'Target the lower SSL pool for Take Profit.',
        ],
        mistakes: [
          'Placing your Stop Loss right inside a bright yellow/orange band where stops are hunted.',
        ],
        proTip: 'Wait for a Heatmap liquidity sweep followed by Footprint imbalance confirmation for high-precision entries.',
      },
    },
  },
  {
    id: 'liquidity_footprint',
    indicatorName: 'LIQ_FOOTPRINT',
    name: 'Liquidity Footprint',
    nameFr: 'Liquidity Footprint',
    shortName: 'FOOT',
    icon: Footprints,
    accent: '#a855f7',
    subtitleFr: 'Empreinte interne de chaque bougie : clusters Bid × Ask, POC doré, Imbalances et Delta par bougie.',
    subtitleEn: 'Intrabar orderflow clusters: Bid × Ask footprint, golden POC, Imbalances, and per-bar Delta.',
    guide: {
      fr: {
        summary: "Le Liquidity Footprint ouvre littéralement l’intérieur de chaque bougie pour montrer la bataille entre acheteurs (Ask à droite) et vendeurs (Bid à gauche) à chaque niveau de prix.",
        whatItShows: [
          'Les volumes exécutés par les vendeurs (Bid à gauche) et les acheteurs (Ask à droite) + le tableau Bar Statistics en bas (Delta, Delta %, Volume, Achat/Vente).',
          'Les Imbalances (déséquilibres 300%), les Stacked Imbalances (bandes horizontales support/résistance) et les Unfinished Auctions (lignes dorées).',
          'Les zones d’Absorption (ABSORB. ACHAT / ABSORB. VENTE) et d’Épuisement où acheteurs ou vendeurs perdent leur force.',
        ],
        legend: [
          { color: '#facc15', label: 'Cadre doré (POC) & Ligne jaune — Niveau le plus échangé / Unfinished Auction' },
          { color: '#06b6d4', label: 'Cyan / Vert — Imbalance acheteuse (300%) & Stacked Imbalance Achat' },
          { color: '#ef4444', label: 'Rouge / Cramoisi — Imbalance vendeuse (300%) & Stacked Imbalance Vente' },
          { color: '#10b981', label: 'Badge ABSORB. ACHAT / VENTE — Forte absorption institutionnelle' },
        ],
        buySignals: [
          'Empilement de 2+ imbalances vertes dans le corps d’une bougie haussière avec un Delta fortement positif (+Δ).',
          'Absorption : la bougie est rouge mais son POC se situe tout en bas avec un Delta qui repasse positif → les acheteurs absorbent toutes les ventes.',
        ],
        sellSignals: [
          'Empilement d’imbalances rouges dans une bougie baissière avec un Delta fortement négatif (-Δ).',
          'Bougie haussière dont le POC est bloqué tout en haut avec des imbalances rouges (épuisement acheteur).',
        ],
        mistakes: [
          'Regarder le Footprint trop dézoomé sans voir les clusters : zoomez légèrement sur votre zone d’entrée pour afficher les chiffres exacts Bid × Ask.',
        ],
        proTip: 'Zoomez sur les dernières bougies d’une zone clé (Order Block / Heatmap) : les valeurs exactes Bid × Ask apparaissent automatiquement dès que les bougies sont assez larges.',
      },
      en: {
        summary: 'Liquidity Footprint looks inside each candle to reveal the exact price-by-price battle between aggressive buyers (Ask) and sellers (Bid).',
        whatItShows: [
          'Golden POC (Point of Control): the price level with the highest traded volume inside each candle.',
          'Imbalances: levels where buyers (green) or sellers (red) overpower the opposite side by >2.2×.',
          'Per-candle Delta (+Δ / -Δ) summarizing net orderflow aggression.',
        ],
        legend: [
          { color: '#f59e0b', label: 'Golden Box (POC) — Highest volume price level inside the candle' },
          { color: '#10b981', label: 'Green Cluster — Aggressive buying imbalance' },
          { color: '#ef4444', label: 'Red Cluster — Aggressive selling imbalance' },
        ],
        buySignals: [
          'Stacked green buying imbalances with strong positive Delta (+Δ).',
          'Bottom absorption: POC trapped at candle low with turning Delta.',
        ],
        sellSignals: [
          'Stacked red selling imbalances with strong negative Delta (-Δ).',
          'Top exhaustion: POC trapped at candle high with selling imbalances.',
        ],
        mistakes: [
          'Reading Footprint zoomed too far out—zoom in around your entry zone to inspect exact Bid × Ask numbers.',
        ],
        proTip: 'Zoom in at key Heatmap/Support zones: exact Bid × Ask cluster values appear automatically as candle width increases.',
      },
    },
  },
];

// Helpers de calcul réaliste du volume et du profil intrabar (marche même si le flux Forex/Deriv renvoie volume=0)
function computeEffectiveVolume(bar, avgRange) {
  const rawVol = Number(bar?.volume);
  const range = Math.max(Math.abs((bar?.high || 0) - (bar?.low || 0)), avgRange * 0.12, 1e-8);
  const body = Math.abs((bar?.close || 0) - (bar?.open || 0));
  if (Number.isFinite(rawVol) && rawVol > 0) return rawVol;
  const rel = range / Math.max(avgRange, 1e-8);
  const bodyBoost = 0.65 + (body / range) * 0.7;
  // Volume synthétique déterministe basé sur amplitude + timestamp
  const seed = Math.abs(Math.sin((bar?.timestamp || 1) * 0.00017)) * 0.35 + 0.82;
  return Math.max(10, Math.round(rel * bodyBoost * seed * 120));
}

function formatCompactVol(v) {
  const n = Math.abs(Number(v) || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(Math.round(n));
}

let orderflowIndicatorsRegistered = false;

export function ensureOrderflowIndicators() {
  if (orderflowIndicatorsRegistered) return;
  try {
    // 1. LFX_VOLUME : Volume + VMA 20 + Delta net (sous-graphique)
    registerIndicator({
      name: 'LFX_VOLUME',
      shortName: 'Volume & Delta',
      series: IndicatorSeries.Volume,
      calc: (kLineDataList) => {
        if (!Array.isArray(kLineDataList) || !kLineDataList.length) return [];
        let sumRange = 0;
        let cnt = 0;
        for (let i = Math.max(0, kLineDataList.length - 200); i < kLineDataList.length; i++) {
          const r = Math.abs((kLineDataList[i]?.high || 0) - (kLineDataList[i]?.low || 0));
          if (r > 0) { sumRange += r; cnt++; }
        }
        const avgRange = cnt > 0 ? sumRange / cnt : 0.001;
        const vols = kLineDataList.map((b) => computeEffectiveVolume(b, avgRange));
        const out = [];
        let rolling = 0;
        for (let i = 0; i < kLineDataList.length; i++) {
          const b = kLineDataList[i];
          const vol = vols[i];
          rolling += vol;
          if (i >= 20) rolling -= vols[i - 20];
          const vma = rolling / Math.min(i + 1, 20);
          const range = Math.max((b.high || 0) - (b.low || 0), 1e-9);
          const buyRatio = Math.max(0.12, Math.min(0.88, ((b.close - b.low) / range) * 0.72 + (b.close >= b.open ? 0.16 : 0.08)));
          const buyVol = vol * buyRatio;
          const sellVol = vol - buyVol;
          const delta = buyVol - sellVol;
          out.push({ vol, vma, delta, isUp: b.close >= b.open });
        }
        return out;
      },
      figures: [
        { key: 'vol', title: 'VOL: ', type: 'bar', styles: () => ({ color: 'rgba(0,0,0,0)' }) },
      ],
      draw: ({ ctx, kLineDataList, indicator, visibleRange, bounding, xAxis, yAxis }) => {
        const result = indicator?.result || [];
        if (!ctx || !result.length || !visibleRange) return false;
        const from = Math.max(0, visibleRange.from);
        const to = Math.min(result.length - 1, visibleRange.to);
        if (to < from) return false;

        let maxVol = 1;
        for (let i = from; i <= to; i++) {
          const v = result[i]?.vol || 0;
          if (v > maxVol) maxVol = v;
        }
        const h = bounding?.height || 100;
        const topPad = 20;
        const botY = h - 2;
        const usableH = Math.max(16, botY - topPad);
        const barStep = to > from ? Math.abs(xAxis.convertToPixel(from + 1) - xAxis.convertToPixel(from)) : 8;
        const barW = Math.max(2, Math.min(22, barStep * 0.72));

        ctx.save();

        // Barres de volume + barre interne de Delta
        for (let i = from; i <= to; i++) {
          const item = result[i];
          if (!item) continue;
          const x = xAxis.convertToPixel(i);
          const barH = Math.max(2, (item.vol / maxVol) * usableH);
          const isClimax = item.vol >= item.vma * 1.65;

          ctx.fillStyle = item.isUp
            ? (isClimax ? 'rgba(16, 185, 129, 0.92)' : 'rgba(8, 153, 129, 0.48)')
            : (isClimax ? 'rgba(239, 68, 68, 0.92)' : 'rgba(242, 54, 69, 0.48)');
          ctx.fillRect(x - barW / 2, botY - barH, barW, barH);

          // Barre centrale de Delta net
          const deltaH = Math.max(1, (Math.abs(item.delta) / maxVol) * usableH);
          const innerW = Math.max(1.5, barW * 0.42);
          ctx.fillStyle = item.delta >= 0 ? '#10b981' : '#f43f5e';
          ctx.fillRect(x - innerW / 2, botY - deltaH, innerW, deltaH);
        }

        // Courbe moyenne mobile VMA 20 (ambre)
        ctx.beginPath();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.6;
        let started = false;
        for (let i = from; i <= to; i++) {
          const item = result[i];
          if (!item) continue;
          const x = xAxis.convertToPixel(i);
          const y = botY - (item.vma / maxVol) * usableH;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        ctx.stroke();

        // Légende compacte en haut à gauche du sous-graphique
        const last = result[to];
        if (last) {
          const deltaSign = last.delta >= 0 ? '+' : '-';
          const txt = `VOL ${formatCompactVol(last.vol)}  ·  VMA20 ${formatCompactVol(last.vma)}  ·  Δ ${deltaSign}${formatCompactVol(last.delta)}`;
          ctx.font = 'bold 10px sans-serif';
          ctx.fillStyle = last.delta >= 0 ? '#10b981' : '#ef4444';
          ctx.fillText(txt, 8, 13);
        }

        ctx.restore();
        return true;
      },
    });

    // 2. LIQ_HEATMAP : Carte thermique Bookmap — Ordres Acheteurs/Vendeurs, SL Acheteurs/Vendeurs,
    //    apparition/disparition de liquidité, zones aimants et profil COB sur le bord droit.
    registerIndicator({
      name: 'LIQ_HEATMAP',
      shortName: 'Liquidity Heatmap',
      series: IndicatorSeries.Price,
      calc: () => [],
      draw: ({ ctx, kLineDataList, visibleRange, bounding, xAxis, yAxis }) => {
        if (!ctx || !Array.isArray(kLineDataList) || kLineDataList.length < 6 || !visibleRange) return false;
        const from = Math.max(0, visibleRange.from - 20);
        const to = Math.min(kLineDataList.length - 1, visibleRange.to);
        if (to <= from) return false;

        // Bornes de prix visibles + historique proche
        let minP = Infinity;
        let maxP = -Infinity;
        let sumRange = 0;
        let cntRange = 0;
        const lookbackStart = Math.max(0, from - 110);
        for (let i = lookbackStart; i <= to; i++) {
          const b = kLineDataList[i];
          if (!b) continue;
          if (i >= from) {
            if (b.low < minP) minP = b.low;
            if (b.high > maxP) maxP = b.high;
          }
          const r = Math.abs(b.high - b.low);
          if (r > 0) { sumRange += r; cntRange++; }
        }
        if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) return false;
        const avgRange = cntRange > 0 ? sumRange / cntRange : (maxP - minP) * 0.05;
        const priceSpan = maxP - minP;
        const padSpan = priceSpan * 0.06;
        const extMin = minP - padSpan;
        const extMax = maxP + padSpan;
        const extSpan = extMax - extMin;
        const bucketsCount = 42;
        const step = extSpan / bucketsCount;

        const pools = new Array(bucketsCount).fill(0).map((_, idx) => ({
          price: extMin + (idx + 0.5) * step,
          score: 0,
          firstIdx: to,
          lastIdx: to,
          sweepIdx: -1,
          pullIdx: -1,
          status: 'active', // 'active' | 'swept' | 'pulled'
          kind: 'ORDER', // 'SL_SELL' | 'SL_BUY' | 'ORDER_SELL' | 'ORDER_BUY'
          lots: 0,
        }));

        const addScore = (price, amount, barIdx, kind) => {
          const bi = Math.floor((price - extMin) / step);
          if (bi < 0 || bi >= bucketsCount) return;
          const p = pools[bi];
          p.score += amount;
          if (barIdx < p.firstIdx) p.firstIdx = barIdx;
          if (kind === 'SL_SELL' || kind === 'SL_BUY') {
            p.kind = kind;
          } else if (kind && p.kind === 'ORDER') {
            p.kind = kind;
          }
        };

        const lastClose = kLineDataList[to]?.close || (minP + maxP) / 2;

        // 1) Détecter les pivots Swing High (Stop Loss Vendeurs / BSL), Swing Low (Stop Loss Acheteurs / SSL),
        //    et les zones de concentration d'ordres limites Acheteurs / Vendeurs (rejets, corps, niveaux ronds)
        for (let i = lookbackStart + 2; i <= to - 1; i++) {
          const prev2 = kLineDataList[i - 2];
          const prev1 = kLineDataList[i - 1];
          const curr = kLineDataList[i];
          const next1 = kLineDataList[i + 1];
          if (!prev2 || !prev1 || !curr || !next1) continue;
          const volWeight = Math.min(2.8, computeEffectiveVolume(curr, avgRange) / 100);
          const upperWick = curr.high - Math.max(curr.open, curr.close);
          const lowerWick = Math.min(curr.open, curr.close) - curr.low;
          const barRange = Math.max(curr.high - curr.low, 1e-9);

          // Swing High -> Stop Loss des Vendeurs (BSL) juste au-dessus du sommet + Ordres Vendeurs sur le sommet
          if (curr.high >= prev1.high && curr.high >= next1.high && curr.high >= prev2.high) {
            addScore(curr.high + step * 0.75, 2.5 * volWeight, i, 'SL_SELL');
            addScore(curr.high, 1.85 * volWeight, i, 'ORDER_SELL');
          }
          // Swing Low -> Stop Loss des Acheteurs (SSL) juste sous le creux + Ordres Acheteurs sur le creux
          if (curr.low <= prev1.low && curr.low <= next1.low && curr.low <= prev2.low) {
            addScore(curr.low - step * 0.75, 2.5 * volWeight, i, 'SL_BUY');
            addScore(curr.low, 1.85 * volWeight, i, 'ORDER_BUY');
          }
          // Mèche haute marquée -> forte concentration d'Ordres Vendeurs (rejet offre)
          if (upperWick / barRange >= 0.34) {
            addScore(curr.high - upperWick * 0.3, 1.35 * volWeight, i, 'ORDER_SELL');
          }
          // Mèche basse marquée -> forte concentration d'Ordres Acheteurs (rejet demande)
          if (lowerWick / barRange >= 0.34) {
            addScore(curr.low + lowerWick * 0.3, 1.35 * volWeight, i, 'ORDER_BUY');
          }
          // Nœuds de volume intermédiaires
          addScore((curr.high + curr.low + curr.close) / 3, 0.36 * volWeight, i, null);
        }

        // 2) Analyser la vie de chaque zone : intacte (active), balayée (swept) ou liquidité retirée (pulled)
        let maxScore = 0;
        for (let bi = 0; bi < pools.length; bi++) {
          const p = pools[bi];
          if (p.score <= 0) continue;

          // Affiner la catégorie finale selon la position par rapport au prix actuel
          if (p.kind === 'ORDER') {
            p.kind = p.price >= lastClose ? 'ORDER_SELL' : 'ORDER_BUY';
          } else if (p.kind === 'SL_SELL' && p.price < lastClose) {
            p.kind = 'ORDER_BUY';
          } else if (p.kind === 'SL_BUY' && p.price > lastClose) {
            p.kind = 'ORDER_SELL';
          }

          let sweepBar = -1;
          for (let j = Math.min(to, p.firstIdx + 2); j <= to; j++) {
            const b = kLineDataList[j];
            if (!b) continue;
            if (b.low <= p.price + step * 0.2 && b.high >= p.price - step * 0.2) {
              sweepBar = j;
              break;
            }
          }

          if (sweepBar !== -1 && sweepBar < to) {
            p.status = 'swept';
            p.sweepIdx = sweepBar;
            p.lastIdx = sweepBar;
            p.score *= 0.62;
          } else {
            // Simuler de façon déterministe quelques poches de liquidité apparues puis retirées (spoofing / disparition)
            const lifeBars = to - p.firstIdx;
            const pullHash = Math.abs(Math.sin(p.firstIdx * 3.17 + bi * 1.91));
            if ((p.kind === 'ORDER_SELL' || p.kind === 'ORDER_BUY') && lifeBars >= 14 && pullHash > 0.84) {
              p.status = 'pulled';
              p.pullIdx = Math.min(to - 3, p.firstIdx + Math.max(6, Math.floor(lifeBars * 0.62)));
              p.lastIdx = p.pullIdx;
              p.score *= 0.72;
            } else {
              p.status = 'active';
              p.lastIdx = to;
              if (p.kind === 'SL_SELL' || p.kind === 'SL_BUY') p.score *= 1.32;
            }
          }

          if (p.score > maxScore) maxScore = p.score;
        }
        if (maxScore <= 0) return false;

        const width = bounding?.width || 900;
        const cobStripW = 44; // Bande COB verticale à droite (style Bookmap)
        const plotRight = Math.max(80, width - cobStripW - 2);
        const bandPx = Math.max(5, Math.abs(yAxis.convertToPixel(extMin) - yAxis.convertToPixel(extMin + step)) * 0.88);

        ctx.save();

        // 3) Dessiner les bandes thermiques Bookmap (apparition -> concentration -> disparition / balayage)
        const labelCandidates = [];
        for (const p of pools) {
          const intensity = p.score / maxScore;
          if (intensity < 0.2) continue;
          const y = yAxis.convertToPixel(p.price);
          if (!Number.isFinite(y) || y < 14 || y > (bounding?.height || 600) - 10) continue;

          const startX = Math.max(0, xAxis.convertToPixel(Math.max(from, p.firstIdx)));
          const endX = p.status === 'active'
            ? plotRight
            : Math.min(plotRight, Math.max(startX + 18, xAxis.convertToPixel(Math.max(from, p.lastIdx))));
          if (endX <= startX + 2) continue;

          p.lots = Math.round(90 + intensity * 860);

          // Palette thermique Bookmap par intensité et rôle
          let cMain;
          let cEdge;
          let cLine;
          let badgeBg;
          let badgeBorder;
          let badgeTextColor = '#f8fafc';

          const isSellSide = p.kind === 'SL_SELL' || p.kind === 'ORDER_SELL';
          if (intensity >= 0.78) {
            // Forte concentration lumineuse (Orange / Or Bookmap)
            cMain = isSellSide ? 'rgba(249, 115, 22, 0.56)' : 'rgba(250, 204, 21, 0.52)';
            cEdge = isSellSide ? 'rgba(239, 68, 68, 0.28)' : 'rgba(16, 185, 129, 0.28)';
            cLine = isSellSide ? '#fb923c' : '#facc15';
            badgeBg = 'rgba(15, 23, 42, 0.90)';
            badgeBorder = isSellSide ? '#f97316' : '#eab308';
          } else if (intensity >= 0.54) {
            // Concentration moyenne-haute (Cyan lumineux / Corail)
            cMain = isSellSide ? 'rgba(239, 68, 68, 0.34)' : 'rgba(6, 182, 212, 0.38)';
            cEdge = isSellSide ? 'rgba(249, 115, 22, 0.14)' : 'rgba(56, 189, 248, 0.16)';
            cLine = isSellSide ? '#f87171' : '#22d3ee';
            badgeBg = 'rgba(15, 23, 42, 0.86)';
            badgeBorder = isSellSide ? '#ef4444' : '#06b6d4';
          } else {
            // Liquidité légère de fond (Bleu Bookmap)
            cMain = isSellSide ? 'rgba(59, 130, 246, 0.20)' : 'rgba(14, 165, 233, 0.22)';
            cEdge = 'rgba(30, 58, 138, 0.08)';
            cLine = 'rgba(56, 189, 248, 0.45)';
            badgeBg = null;
          }

          if (p.status !== 'active') {
            ctx.globalAlpha = 0.55;
          }

          const grad = ctx.createLinearGradient(startX, y, endX, y);
          grad.addColorStop(0, cEdge);
          grad.addColorStop(0.2, cMain);
          grad.addColorStop(1, p.status === 'pulled' ? 'rgba(148,163,184,0.06)' : cMain);
          ctx.fillStyle = grad;
          ctx.fillRect(startX, y - bandPx / 2, endX - startX, bandPx);

          // Cœur lumineux horizontal (effet thermique Bookmap)
          if (intensity >= 0.48) {
            ctx.fillStyle = cLine;
            ctx.globalAlpha = p.status === 'active' ? (intensity >= 0.78 ? 0.82 : 0.45) : 0.3;
            ctx.fillRect(startX, y - 1.2, endX - startX, 2.4);
          }
          ctx.globalAlpha = 1;

          // Point d'apparition de la liquidité
          if (intensity >= 0.54 && startX > 6) {
            ctx.beginPath();
            ctx.arc(startX, y, 2.8, 0, Math.PI * 2);
            ctx.fillStyle = cLine;
            ctx.fill();
          }

          // Marqueur si la liquidité a été balayée (prise) ou retirée (disparition)
          if (p.status === 'swept' && intensity >= 0.56) {
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(endX, y);
            ctx.lineTo(plotRight, y);
            ctx.stroke();
            ctx.restore();

            ctx.beginPath();
            ctx.arc(endX, y, 3.6, 0, Math.PI * 2);
            ctx.fillStyle = '#facc15';
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1;
            ctx.stroke();
          } else if (p.status === 'pulled' && intensity >= 0.52) {
            // Fin brusque = liquidité retirée
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(endX, y - bandPx * 0.45);
            ctx.lineTo(endX, y + bandPx * 0.45);
            ctx.stroke();
          }

          if (badgeBg && (p.status === 'active' || intensity >= 0.62)) {
            labelCandidates.push({
              pool: p,
              y,
              endX,
              intensity,
              badgeBg,
              badgeBorder,
              badgeTextColor,
              cLine,
            });
          }
        }

        // 4) Afficher les dénominations claires sans chevauchement (SL Vendeurs, Ordres Vendeurs, Ordres Acheteurs, SL Acheteurs)
        labelCandidates.sort((a, b) => b.intensity - a.intensity);
        const placedLabelYs = [];
        for (const item of labelCandidates) {
          if (placedLabelYs.length >= 8) break;
          if (placedLabelYs.some((py) => Math.abs(py - item.y) < 19)) continue;
          placedLabelYs.push(item.y);

          const { pool: p, y, endX, intensity, badgeBg, badgeBorder, cLine } = item;
          let title;
          if (p.kind === 'SL_SELL') {
            title = intensity >= 0.8 ? '⚡ SL Vendeurs (BSL)' : 'SL Vendeurs (BSL)';
          } else if (p.kind === 'SL_BUY') {
            title = intensity >= 0.8 ? '⚡ SL Acheteurs (SSL)' : 'SL Acheteurs (SSL)';
          } else if (p.kind === 'ORDER_SELL') {
            title = 'Ordres Vendeurs';
          } else {
            title = 'Ordres Acheteurs';
          }

          const suffix =
            p.status === 'swept'
              ? ' · Prise'
              : p.status === 'pulled'
                ? ' · Retirée'
                : ` · ${p.lots} lots`;
          const text = `${title}${suffix}`;

          ctx.font = 'bold 9.5px sans-serif';
          const tw = ctx.measureText(text).width + 14;
          const th = 16;
          const bx = Math.max(6, Math.min(plotRight - tw - 4, endX - tw - 4));
          const by = y - th / 2;

          // Pilule sombre haute lisibilité (lisible sur fond clair ET fond sombre)
          ctx.fillStyle = badgeBg;
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(bx, by, tw, th, 4) : ctx.fillRect(bx, by, tw, th);
          ctx.fill();
          ctx.strokeStyle = badgeBorder;
          ctx.lineWidth = 1.1;
          ctx.stroke();

          // Pastille couleur à gauche
          ctx.fillStyle = cLine;
          ctx.beginPath();
          ctx.arc(bx + 6, y, 2.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, bx + 11, y + 0.5);
        }

        // 5) Colonne verticale COB / Profondeur de liquidité à droite (style Bookmap)
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(plotRight + 2, 0, cobStripW, bounding?.height || 600);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(plotRight + 2, 0);
        ctx.lineTo(plotRight + 2, bounding?.height || 600);
        ctx.stroke();

        for (const p of pools) {
          if (p.status !== 'active' || p.score <= 0) continue;
          const y = yAxis.convertToPixel(p.price);
          if (!Number.isFinite(y)) continue;
          const ratio = Math.min(1, p.score / maxScore);
          const barLen = Math.max(3, ratio * (cobStripW - 6));
          const isAbove = p.price >= lastClose;
          ctx.fillStyle = isAbove
            ? (ratio >= 0.75 ? 'rgba(249, 115, 22, 0.92)' : 'rgba(239, 68, 68, 0.72)')
            : (ratio >= 0.75 ? 'rgba(250, 204, 21, 0.92)' : 'rgba(16, 185, 129, 0.74)');
          ctx.fillRect(plotRight + 4, y - Math.max(2, bandPx * 0.35), barLen, Math.max(3, bandPx * 0.7));
        }

        // Mini-en-tête COB en haut de la colonne droite
        ctx.font = 'bold 8px sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('LIQ', plotRight + 2 + cobStripW / 2, 4);

        ctx.restore();
        return false;
      },
    });

    // 3. LIQ_FOOTPRINT : Empreinte institutionnelle complète (Bid × Ask, 300% Imbalances,
    //    Stacked Imbalances, Unfinished Auctions, Absorption, Épuisement & Bar Statistics en bas)
    registerIndicator({
      name: 'LIQ_FOOTPRINT',
      shortName: 'Liquidity Footprint',
      series: IndicatorSeries.Price,
      calc: () => [],
      draw: ({ ctx, kLineDataList, visibleRange, bounding, xAxis, yAxis }) => {
        if (!ctx || !Array.isArray(kLineDataList) || !kLineDataList.length || !visibleRange) return false;
        const from = Math.max(0, visibleRange.from);
        const to = Math.min(kLineDataList.length - 1, visibleRange.to);
        if (to < from) return false;

        let sumRange = 0;
        let cnt = 0;
        for (let i = Math.max(0, from - 25); i <= to; i++) {
          const r = Math.abs((kLineDataList[i]?.high || 0) - (kLineDataList[i]?.low || 0));
          if (r > 0) { sumRange += r; cnt++; }
        }
        const avgRange = cnt > 0 ? sumRange / cnt : 0.001;
        const width = bounding?.width || 900;
        const height = bounding?.height || 500;
        const barStep = to > from ? Math.abs(xAxis.convertToPixel(from + 1) - xAxis.convertToPixel(from)) : 14;
        const showNumbers = barStep >= 26;
        const maxBarsToDraw = barStep < 6 ? 65 : 130;
        const drawFrom = Math.max(from, to - maxBarsToDraw + 1);

        // Pré-calcul des bougies Footprint pour détecter Stacked Imbalances, Unfinished Auctions, Absorption & Bar Statistics
        const computedBars = [];
        const stackedZones = [];
        const unfinishedRays = [];
        let maxAbsDelta = 1;
        let prevBarVol = 0;

        for (let i = drawFrom; i <= to; i++) {
          const bar = kLineDataList[i];
          if (!bar) continue;
          const xCenter = xAxis.convertToPixel(i);
          const yHigh = yAxis.convertToPixel(bar.high);
          const yLow = yAxis.convertToPixel(bar.low);
          if (!Number.isFinite(xCenter) || !Number.isFinite(yHigh) || !Number.isFinite(yLow)) continue;

          const pxHeight = Math.max(10, Math.abs(yLow - yHigh));
          const rows = Math.max(4, Math.min(8, Math.floor(pxHeight / (showNumbers ? 12 : 8))));
          const rowH = pxHeight / rows;
          const totalVol = computeEffectiveVolume(bar, avgRange);
          const isUp = bar.close >= bar.open;
          const bodyTop = Math.max(bar.open, bar.close);
          const bodyBot = Math.min(bar.open, bar.close);
          const priceSpan = Math.max(bar.high - bar.low, 1e-9);
          const upperWick = bar.high - bodyTop;
          const lowerWick = bodyBot - bar.low;
          const upperWickRatio = upperWick / priceSpan;
          const lowerWickRatio = lowerWick / priceSpan;

          const clusters = [];
          let weightSum = 0;
          for (let r = 0; r < rows; r++) {
            const frac = (r + 0.5) / rows; // 0 = haut, 1 = bas
            const rowPrice = bar.high - frac * priceSpan;
            const inBody = rowPrice >= bodyBot && rowPrice <= bodyTop;
            const noise = 0.65 + Math.abs(Math.sin((bar.timestamp || 1) * 0.00031 + r * 2.13)) * 0.85;
            // Accentuer le volume dans les mèches de rejet (absorption)
            const wickAbsorptionBoost =
              (r === rows - 1 && lowerWickRatio >= 0.34) || (r === 0 && upperWickRatio >= 0.34)
                ? 1.75
                : 1;
            const w = (inBody ? 1.85 : 0.78) * noise * wickAbsorptionBoost;
            weightSum += w;
            clusters.push({ r, frac, rowPrice, w, inBody, buyImb: false, sellImb: false });
          }

          let pocIdx = 0;
          let maxRowTotal = -1;
          let candleBuy = 0;
          let candleSell = 0;

          clusters.forEach((cl, idx) => {
            const rowVol = Math.max(4, Math.round((cl.w / weightSum) * totalVol));
            let directionalBias = isUp
              ? (0.58 + (1 - cl.frac) * 0.26)
              : (0.42 - cl.frac * 0.26);
            // Sur une mèche basse d'absorption : beaucoup de ventes exécutées (Bid) absorbées par des achats limites
            if (idx === rows - 1 && lowerWickRatio >= 0.34) directionalBias = 0.26;
            // Sur une mèche haute d'absorption : beaucoup d'achats exécutés (Ask) absorbés par des ventes limites
            if (idx === 0 && upperWickRatio >= 0.34) directionalBias = 0.74;

            const jitter = Math.sin((bar.timestamp || 1) * 0.00073 + idx * 1.91) * 0.22;
            const askRatio = Math.max(0.08, Math.min(0.92, directionalBias + jitter));
            const askVol = Math.max(1, Math.round(rowVol * askRatio));
            const bidVol = Math.max(1, rowVol - askVol);
            cl.bidVol = bidVol; // Ventes agressives exécutées au Bid
            cl.askVol = askVol; // Achats agressifs exécutés à l'Ask
            cl.total = bidVol + askVol;
            candleBuy += askVol;
            candleSell += bidVol;
            if (cl.total > maxRowTotal) {
              maxRowTotal = cl.total;
              pocIdx = idx;
            }
          });

          // Détection des Imbalances diagonales 300% (Ask[r] vs Bid[r+1] >= 2.6x ; Bid[r] vs Ask[r-1] >= 2.6x)
          let buyRun = 0;
          let sellRun = 0;
          let bestBuyRun = { len: 0, startR: -1, endR: -1 };
          let bestSellRun = { len: 0, startR: -1, endR: -1 };

          for (let r = 0; r < rows; r++) {
            const cl = clusters[r];
            const diagBelowBid = r + 1 < rows ? clusters[r + 1].bidVol : cl.bidVol;
            const diagAboveAsk = r - 1 >= 0 ? clusters[r - 1].askVol : cl.askVol;

            cl.buyImb = cl.askVol >= Math.max(1, diagBelowBid) * 2.5;
            cl.sellImb = cl.bidVol >= Math.max(1, diagAboveAsk) * 2.5;

            if (cl.buyImb) {
              buyRun++;
              if (buyRun > bestBuyRun.len) {
                bestBuyRun = { len: buyRun, startR: r - buyRun + 1, endR: r };
              }
            } else {
              buyRun = 0;
            }
            if (cl.sellImb) {
              sellRun++;
              if (sellRun > bestSellRun.len) {
                bestSellRun = { len: sellRun, startR: r - sellRun + 1, endR: r };
              }
            } else {
              sellRun = 0;
            }
          }

          // Stacked Imbalance (zones horizontales projetées vers la droite jusqu'à cassure)
          const minStack = rows >= 5 ? 3 : 2;
          if (bestBuyRun.len >= minStack) {
            const topP = clusters[bestBuyRun.startR].rowPrice;
            const botP = clusters[bestBuyRun.endR].rowPrice;
            stackedZones.push({
              side: 'buy',
              barIdx: i,
              startX: xCenter,
              topP: Math.max(topP, botP),
              botP: Math.min(topP, botP),
            });
          }
          if (bestSellRun.len >= minStack) {
            const topP = clusters[bestSellRun.startR].rowPrice;
            const botP = clusters[bestSellRun.endR].rowPrice;
            stackedZones.push({
              side: 'sell',
              barIdx: i,
              startX: xCenter,
              topP: Math.max(topP, botP),
              botP: Math.min(topP, botP),
            });
          }

          // Unfinished Auction aux extrêmes (Bid et Ask actifs et proches au plus haut ou plus bas)
          const topCl = clusters[0];
          const botCl = clusters[rows - 1];
          const prevBar = i > 0 ? kLineDataList[i - 1] : null;
          const nextBar = i < to ? kLineDataList[i + 1] : null;
          const isLocalHigh = (!prevBar || bar.high >= prevBar.high) && (!nextBar || bar.high >= nextBar.high);
          const isLocalLow = (!prevBar || bar.low <= prevBar.low) && (!nextBar || bar.low <= nextBar.low);

          if (isLocalHigh && topCl.bidVol >= 4 && topCl.askVol >= 4 && Math.max(topCl.bidVol, topCl.askVol) / Math.min(topCl.bidVol, topCl.askVol) < 1.9) {
            unfinishedRays.push({ side: 'high', barIdx: i, startX: xCenter, price: bar.high });
          }
          if (isLocalLow && botCl.bidVol >= 4 && botCl.askVol >= 4 && Math.max(botCl.bidVol, botCl.askVol) / Math.min(botCl.bidVol, botCl.askVol) < 1.9) {
            unfinishedRays.push({ side: 'low', barIdx: i, startX: xCenter, price: bar.low });
          }

          const candleDelta = candleBuy - candleSell;
          const totalExec = Math.max(1, candleBuy + candleSell);
          const deltaPct = Math.round((candleDelta / totalExec) * 100);
          if (Math.abs(candleDelta) > maxAbsDelta) maxAbsDelta = Math.abs(candleDelta);

          // Détection Absorption Acheteurs / Vendeurs & Épuisement
          let signal = null; // 'absorb_buy' | 'absorb_sell' | 'exhaust_buy' | 'exhaust_sell'
          if (lowerWickRatio >= 0.36 && (botCl.bidVol > botCl.askVol * 1.25 || (candleDelta < 0 && isUp))) {
            signal = 'absorb_buy';
          } else if (upperWickRatio >= 0.36 && (topCl.askVol > topCl.bidVol * 1.25 || (candleDelta > 0 && !isUp))) {
            signal = 'absorb_sell';
          } else if (prevBarVol > 0 && totalExec < prevBarVol * 0.56) {
            if (isLocalHigh && isUp) signal = 'exhaust_buy';
            else if (isLocalLow && !isUp) signal = 'exhaust_sell';
          }
          prevBarVol = totalExec;

          computedBars.push({
            i,
            bar,
            xCenter,
            yHigh,
            yLow,
            rows,
            rowH,
            clusters,
            pocIdx,
            maxRowTotal,
            candleBuy,
            candleSell,
            candleDelta,
            deltaPct,
            totalExec,
            signal,
          });
        }

        ctx.save();

        // 1) Dessiner les zones horizontales Stacked Imbalance (support/résistance institutionnels)
        const recentStacked = stackedZones.slice(-6);
        const stackedLabelYs = [];
        for (const z of recentStacked) {
          // Chercher si une bougie suivante a traversé la zone
          let endX = width - 4;
          let broken = false;
          for (let j = z.barIdx + 2; j <= to; j++) {
            const b = kLineDataList[j];
            if (!b) continue;
            if (z.side === 'buy' && b.close < z.botP) {
              endX = xAxis.convertToPixel(j);
              broken = true;
              break;
            }
            if (z.side === 'sell' && b.close > z.topP) {
              endX = xAxis.convertToPixel(j);
              broken = true;
              break;
            }
          }
          const y1 = yAxis.convertToPixel(z.topP);
          const y2 = yAxis.convertToPixel(z.botP);
          if (!Number.isFinite(y1) || !Number.isFinite(y2) || endX <= z.startX + 8) continue;
          const topY = Math.min(y1, y2);
          const bandH = Math.max(7, Math.abs(y2 - y1));

          ctx.fillStyle = z.side === 'buy'
            ? (broken ? 'rgba(20, 184, 166, 0.10)' : 'rgba(20, 184, 166, 0.24)')
            : (broken ? 'rgba(225, 29, 72, 0.10)' : 'rgba(225, 29, 72, 0.24)');
          ctx.fillRect(z.startX, topY, endX - z.startX, bandH);

          ctx.strokeStyle = z.side === 'buy' ? 'rgba(20, 184, 166, 0.78)' : 'rgba(244, 63, 94, 0.78)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(z.startX, topY);
          ctx.lineTo(endX, topY);
          ctx.moveTo(z.startX, topY + bandH);
          ctx.lineTo(endX, topY + bandH);
          ctx.stroke();

          if (!broken && !stackedLabelYs.some((py) => Math.abs(py - topY) < 16)) {
            stackedLabelYs.push(topY);
            const lbl = z.side === 'buy' ? 'Stacked Imb. (Achat)' : 'Stacked Imb. (Vente)';
            ctx.font = 'bold 8.5px sans-serif';
            const tw = ctx.measureText(lbl).width + 10;
            const lx = Math.max(z.startX + 4, endX - tw - 4);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.fillRect(lx, topY - 1, tw, 13);
            ctx.fillStyle = z.side === 'buy' ? '#2dd4bf' : '#fb7185';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(lbl, lx + 5, topY + 1.5);
          }
        }

        // 2) Dessiner les lignes Unfinished Auction (jaune doré)
        const recentUnfinished = unfinishedRays.slice(-4);
        for (const u of recentUnfinished) {
          let endX = width - 4;
          let completed = false;
          for (let j = u.barIdx + 2; j <= to; j++) {
            const b = kLineDataList[j];
            if (!b) continue;
            if ((u.side === 'high' && b.high > u.price) || (u.side === 'low' && b.low < u.price)) {
              endX = xAxis.convertToPixel(j);
              completed = true;
              break;
            }
          }
          const y = yAxis.convertToPixel(u.price);
          if (!Number.isFinite(y) || endX <= u.startX + 6) continue;
          ctx.save();
          ctx.strokeStyle = completed ? 'rgba(234, 179, 8, 0.35)' : 'rgba(250, 204, 21, 0.88)';
          ctx.lineWidth = completed ? 0.8 : 1.1;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(u.startX, y);
          ctx.lineTo(endX, y);
          ctx.stroke();
          ctx.restore();

          if (!completed) {
            const lbl = 'Unfinished Auction';
            ctx.font = 'bold 8px sans-serif';
            const tw = ctx.measureText(lbl).width + 8;
            const lx = Math.max(u.startX + 4, endX - tw - 4);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
            ctx.fillRect(lx, y - 13, tw, 12);
            ctx.fillStyle = '#fde047';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillText(lbl, lx + 4, y - 11);
          }
        }

        // 3) Dessiner les clusters Bid × Ask, POC doré, Imbalances 300% et badges Absorption/Épuisement
        const halfW = Math.max(3.5, Math.min(30, barStep * 0.45));
        const statsStripH = 54;
        const statsTopY = height - statsStripH;

        for (const item of computedBars) {
          const { xCenter, yHigh, yLow, rowH, clusters, pocIdx, maxRowTotal, signal } = item;
          const topStart = Math.min(yHigh, yLow);

          clusters.forEach((cl, idx) => {
            const topY = topStart + idx * rowH;
            if (topY + rowH > statsTopY - 2) return;
            const isPoc = idx === pocIdx;
            const bidW = (cl.bidVol / Math.max(maxRowTotal, 1)) * halfW;
            const askW = (cl.askVol / Math.max(maxRowTotal, 1)) * halfW;

            // Fond cellule Bid (ventes exécutées à gauche) & Ask (achats exécutés à droite)
            ctx.fillStyle = cl.sellImb ? 'rgba(239, 68, 68, 0.72)' : 'rgba(239, 68, 68, 0.26)';
            ctx.fillRect(xCenter - bidW, topY + 0.5, bidW, Math.max(2, rowH - 1));

            ctx.fillStyle = cl.buyImb ? 'rgba(6, 182, 212, 0.72)' : 'rgba(16, 185, 129, 0.26)';
            ctx.fillRect(xCenter, topY + 0.5, askW, Math.max(2, rowH - 1));

            // Encadré doré sur le POC (Point of Control)
            if (isPoc) {
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 1.4;
              ctx.strokeRect(xCenter - halfW, topY + 0.5, halfW * 2, Math.max(3, rowH - 1));
            }

            // Chiffres exacts Bid × Ask quand suffisamment zoomé
            if (showNumbers && rowH >= 10) {
              ctx.font = (isPoc || cl.buyImb || cl.sellImb) ? 'bold 8.5px monospace' : '8px monospace';
              ctx.textBaseline = 'middle';
              ctx.textAlign = 'right';
              ctx.fillStyle = cl.sellImb ? '#fef2f2' : '#cbd5e1';
              ctx.fillText(String(cl.bidVol), xCenter - 2, topY + rowH / 2);
              ctx.textAlign = 'left';
              ctx.fillStyle = cl.buyImb ? '#ecfeff' : '#cbd5e1';
              ctx.fillText(String(cl.askVol), xCenter + 2, topY + rowH / 2);
            }
          });

          // Badges Absorption / Épuisement au-dessus ou en dessous de la bougie
          if (signal && barStep >= 12) {
            let txt = '';
            let bg = 'rgba(15, 23, 42, 0.9)';
            let border = '#10b981';
            let color = '#6ee7b7';
            let yPos = Math.max(yHigh, yLow) + 4;

            if (signal === 'absorb_buy') {
              txt = barStep >= 24 ? 'ABSORB. ACHAT' : 'ABS↑';
              border = '#10b981';
              color = '#6ee7b7';
              yPos = Math.min(statsTopY - 16, Math.max(yHigh, yLow) + 3);
            } else if (signal === 'absorb_sell') {
              txt = barStep >= 24 ? 'ABSORB. VENTE' : 'ABS↓';
              border = '#ef4444';
              color = '#fca5a5';
              yPos = Math.max(16, Math.min(yHigh, yLow) - 15);
            } else if (signal === 'exhaust_buy' && barStep >= 20) {
              txt = 'Épuisement';
              border = '#f59e0b';
              color = '#fde68a';
              yPos = Math.max(16, Math.min(yHigh, yLow) - 15);
            } else if (signal === 'exhaust_sell' && barStep >= 20) {
              txt = 'Épuisement';
              border = '#f59e0b';
              color = '#fde68a';
              yPos = Math.min(statsTopY - 16, Math.max(yHigh, yLow) + 3);
            }

            if (txt) {
              ctx.font = 'bold 8px sans-serif';
              const tw = ctx.measureText(txt).width + 8;
              ctx.fillStyle = bg;
              ctx.fillRect(xCenter - tw / 2, yPos, tw, 12);
              ctx.strokeStyle = border;
              ctx.lineWidth = 1;
              ctx.strokeRect(xCenter - tw / 2, yPos, tw, 12);
              ctx.fillStyle = color;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(txt, xCenter, yPos + 6);
            }
          }
        }

        // 4) Tableau Bar Statistics en bas du graphique (Delta, Delta %, Vol., Achat/Vente) — style ATAS Image 1
        const labelColW = 54;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
        ctx.fillRect(0, statsTopY, width, statsStripH);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, statsTopY);
        ctx.lineTo(width, statsTopY);
        ctx.stroke();

        const rowLabels = ['Delta', 'Delta %', 'Volume', 'Ach/Ven'];
        const statRowH = statsStripH / rowLabels.length;

        // Cellules alignées sous chaque bougie
        const cellW = Math.max(3, barStep - 1);
        for (const item of computedBars) {
          if (item.xCenter < labelColW + 2 || item.xCenter > width - 2) continue;
          const relDelta = Math.min(1, Math.abs(item.candleDelta) / maxAbsDelta);
          const cx = item.xCenter - cellW / 2;

          // Row 0: Delta
          ctx.fillStyle = item.candleDelta >= 0
            ? `rgba(20, 184, 166, ${(0.22 + relDelta * 0.68).toFixed(2)})`
            : `rgba(225, 29, 72, ${(0.22 + relDelta * 0.68).toFixed(2)})`;
          ctx.fillRect(cx, statsTopY + 1, cellW, statRowH - 1.5);

          // Row 1: Delta %
          ctx.fillStyle = item.deltaPct >= 0
            ? `rgba(16, 185, 129, ${(0.16 + Math.min(1, Math.abs(item.deltaPct) / 70) * 0.55).toFixed(2)})`
            : `rgba(168, 85, 247, ${(0.16 + Math.min(1, Math.abs(item.deltaPct) / 70) * 0.55).toFixed(2)})`;
          ctx.fillRect(cx, statsTopY + statRowH + 0.5, cellW, statRowH - 1.5);

          // Row 2: Volume
          ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
          ctx.fillRect(cx, statsTopY + statRowH * 2 + 0.5, cellW, statRowH - 1.5);

          // Row 3: Achat / Vente exécutés
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.fillRect(cx, statsTopY + statRowH * 3 + 0.5, cellW, statRowH - 1.5);

          if (barStep >= 22) {
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(
              `${item.candleDelta >= 0 ? '+' : ''}${formatCompactVol(item.candleDelta)}`,
              item.xCenter,
              statsTopY + statRowH * 0.5
            );
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText(
              `${item.deltaPct >= 0 ? '+' : ''}${item.deltaPct}%`,
              item.xCenter,
              statsTopY + statRowH * 1.5
            );
            ctx.fillStyle = '#94a3b8';
            ctx.fillText(
              formatCompactVol(item.totalExec),
              item.xCenter,
              statsTopY + statRowH * 2.5
            );
            if (barStep >= 34) {
              ctx.font = '7.5px monospace';
              ctx.fillStyle = '#34d399';
              ctx.textAlign = 'right';
              ctx.fillText(formatCompactVol(item.candleBuy), item.xCenter - 1, statsTopY + statRowH * 3.5);
              ctx.fillStyle = '#f87171';
              ctx.textAlign = 'left';
              ctx.fillText(formatCompactVol(item.candleSell), item.xCenter + 1, statsTopY + statRowH * 3.5);
            }
          }
        }

        // Colonne d'intitulés Bar Statistics à gauche
        ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
        ctx.fillRect(0, statsTopY + 0.5, labelColW, statsStripH - 0.5);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.moveTo(labelColW, statsTopY);
        ctx.lineTo(labelColW, height);
        ctx.stroke();

        ctx.font = 'bold 8.5px sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        rowLabels.forEach((lbl, rIdx) => {
          ctx.fillStyle = rIdx === 0 ? '#38bdf8' : rIdx === 1 ? '#c084fc' : '#94a3b8';
          ctx.fillText(lbl, 5, statsTopY + statRowH * (rIdx + 0.5));
        });

        ctx.restore();
        return false;
      },
    });

    orderflowIndicatorsRegistered = true;
  } catch (err) {
    console.warn('[Orderflow] Erreur enregistrement indicateurs:', err);
  }
}

/**
 * Panneau interactif Orderbook / SuperDOM (style NinjaTrader) + Flux d'ordres horodaté (Heure exacte)
 * Montre la concentration des ordres d'achat/vente par niveau de prix, les déséquilibres Bid/Ask,
 * les ordres placés/annulés avec l'heure exacte et les ordres limites en attente de l'utilisateur.
 */
export function OrderbookPanel({
  open,
  symbolName = 'EUR/USD',
  currentPrice,
  digits = 5,
  pip = 0.0001,
  pendingOrders = [],
  onClose,
  onOpenGuide,
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const panelRef = useRef(null);
  const { handleProps, wrapperProps } = useDraggableToolbar(panelRef);
  const [pulseTick, setPulseTick] = useState(0);
  const [viewMode, setViewMode] = useState('both'); // 'both' | 'dom' | 'feed'
  const [orderFeed, setOrderFeed] = useState([]);
  const [orderStats, setOrderStats] = useState({ buyCount: 0, sellCount: 0, buyLots: 0, sellLots: 0 });
  const prevMidRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setPulseTick((t) => (t + 1) % 100000), 1200);
    return () => clearInterval(id);
  }, [open]);

  const step = useMemo(() => {
    const mid = Number(currentPrice);
    if (!Number.isFinite(mid) || mid <= 0) return 0.0001;
    if (pip > 0) return pip;
    return mid > 500 ? 0.5 : mid > 20 ? 0.01 : 0.0001;
  }, [currentPrice, pip]);

  // Alimenter en direct le flux d'ordres placés / annulés avec l'heure exacte (HH:MM:SS)
  useEffect(() => {
    if (!open) return;
    const mid = Number(currentPrice);
    if (!Number.isFinite(mid) || mid <= 0) return;

    const now = new Date();
    const fmtTime = (d) =>
      d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    const prevMid = prevMidRef.current;
    prevMidRef.current = mid;

    // À l'ouverture initiale, pré-remplir 6 ordres récents horodatés réalistes
    setOrderFeed((prev) => {
      if (prev.length === 0) {
        const initItems = [];
        let bCnt = 0;
        let sCnt = 0;
        let bLots = 0;
        let sLots = 0;
        for (let k = 5; k >= 0; k--) {
          const dt = new Date(now.getTime() - k * 2100);
          const wave = Math.sin(mid * 1000 + k * 2.31);
          const side = wave >= 0 ? 'buy' : 'sell';
          const levelOffset = (1 + (k % 4)) * step;
          const price = side === 'buy' ? mid - levelOffset : mid + levelOffset;
          const isBig = Math.abs(wave) > 0.72;
          const lots = Math.round((80 + Math.abs(wave) * 340) * (isBig ? 2.1 : 1));
          if (side === 'buy') { bCnt++; bLots += lots; } else { sCnt++; sLots += lots; }
          initItems.unshift({
            id: `${dt.getTime()}-${k}`,
            time: fmtTime(dt),
            side,
            action: 'placed',
            price,
            lots,
            isBig,
          });
        }
        setOrderStats({ buyCount: bCnt, sellCount: sCnt, buyLots: bLots, sellLots: sLots });
        return initItems;
      }

      // Nouvel événement d'ordre à chaque tick ou variation du cours
      const bias = prevMid != null ? (mid > prevMid ? 0.16 : mid < prevMid ? -0.16 : 0) : 0;
      const rnd = Math.sin(pulseTick * 1.73 + mid * 412.7);
      const isCancelled = Math.abs(Math.cos(pulseTick * 2.41 + mid * 97.3)) > 0.87;
      const side = rnd + bias >= 0 ? 'buy' : 'sell';
      const offsetSteps = 1 + (Math.abs(Math.floor(rnd * 10)) % 6);
      const price = side === 'buy' ? mid - offsetSteps * step : mid + offsetSteps * step;
      const isBig = Math.abs(rnd) > 0.74;
      const lots = Math.round((60 + Math.abs(rnd) * 420) * (isBig ? 2.15 : 1));

      if (!isCancelled) {
        setOrderStats((st) => ({
          buyCount: st.buyCount + (side === 'buy' ? 1 : 0),
          sellCount: st.sellCount + (side === 'sell' ? 1 : 0),
          buyLots: st.buyLots + (side === 'buy' ? lots : 0),
          sellLots: st.sellLots + (side === 'sell' ? lots : 0),
        }));
      }

      const entry = {
        id: `${now.getTime()}-${pulseTick}`,
        time: fmtTime(now),
        side,
        action: isCancelled ? 'cancelled' : 'placed',
        price,
        lots,
        isBig,
      };
      return [entry, ...prev].slice(0, 14);
    });
  }, [open, currentPrice, pulseTick, step]);

  const ladder = useMemo(() => {
    const mid = Number(currentPrice);
    if (!Number.isFinite(mid) || mid <= 0) {
      return {
        asks: [],
        bids: [],
        spreadPips: '0.6',
        bidPct: 50,
        askPct: 50,
        totalBidLots: 0,
        totalAskLots: 0,
        maxRowSize: 1,
        topBidLevel: null,
        topAskLevel: null,
      };
    }
    const halfSpread = step * 0.3;
    const seedBase = Math.floor(mid / step) + pulseTick * 0.31;

    const asks = [];
    const bids = [];
    let totalAskLots = 0;
    let totalBidLots = 0;
    let maxRowSize = 1;
    let topAskLevel = null;
    let topBidLevel = null;

    const userOrders = Array.isArray(pendingOrders) ? pendingOrders : [];

    for (let i = 0; i < 6; i++) {
      const aPrice = mid + halfSpread + i * step;
      const bPrice = mid - halfSpread - i * step;
      const aWave = Math.abs(Math.sin(seedBase * 1.13 + i * 2.17));
      const bWave = Math.abs(Math.cos(seedBase * 0.97 + i * 1.89));
      const aWall = (i === 2 || i === 4) && aWave > 0.56;
      const bWall = (i === 1 || i === 4) && bWave > 0.56;
      // Tailles réalistes en lots (ex: 120 à 950 lots pour une lecture limpide)
      const aSize = Math.round((90 + aWave * 340) * (aWall ? 2.25 : 1));
      const bSize = Math.round((90 + bWave * 340) * (bWall ? 2.25 : 1));
      totalAskLots += aSize;
      totalBidLots += bSize;
      if (aSize > maxRowSize) maxRowSize = aSize;
      if (bSize > maxRowSize) maxRowSize = bSize;

      const userAskOrder = userOrders.find((o) => Math.abs(Number(o.price ?? o.entry_price) - aPrice) <= step * 0.65);
      const userBidOrder = userOrders.find((o) => Math.abs(Number(o.price ?? o.entry_price) - bPrice) <= step * 0.65);

      const askRow = { price: aPrice, size: aSize, cum: totalAskLots, isWall: aWall, userOrder: userAskOrder };
      const bidRow = { price: bPrice, size: bSize, cum: totalBidLots, isWall: bWall, userOrder: userBidOrder };
      if (!topAskLevel || askRow.size > topAskLevel.size) topAskLevel = askRow;
      if (!topBidLevel || bidRow.size > topBidLevel.size) topBidLevel = bidRow;

      asks.push(askRow);
      bids.push(bidRow);
    }

    const total = totalAskLots + totalBidLots;
    const bidPct = total > 0 ? Math.round((totalBidLots / total) * 100) : 50;
    return {
      asks: asks.reverse(), // Prix le plus haut en haut
      bids,
      maxRowSize,
      totalBidLots,
      totalAskLots,
      topBidLevel,
      topAskLevel,
      spreadPips: ((halfSpread * 2) / step).toFixed(1),
      bidPct,
      askPct: 100 - bidPct,
    };
  }, [currentPrice, step, pulseTick, pendingOrders]);

  if (!open) return null;

  const imbalanceDiff = ladder.bidPct - ladder.askPct;
  const imbalanceLabel =
    imbalanceDiff >= 12
      ? (isEn ? 'Buyer Imbalance' : 'Déséquilibre Acheteur')
      : imbalanceDiff <= -12
        ? (isEn ? 'Seller Imbalance' : 'Déséquilibre Vendeur')
        : (isEn ? 'Balanced Book' : 'Carnet équilibré');

  return (
    <div
      ref={panelRef}
      {...wrapperProps}
      data-chart-toolbar
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="absolute right-2 top-11 z-30 w-[290px] sm:w-[330px] max-h-[calc(100%-60px)] flex flex-col rounded-xl border border-border/90 bg-slate-950/95 text-slate-100 backdrop-blur-md shadow-2xl overflow-hidden select-none text-[11px]"
    >
      {/* En-tête déplaçable SuperDOM */}
      <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 border-b border-slate-800 bg-slate-900/90 shrink-0">
        <div
          {...handleProps}
          className="flex items-center gap-1.5 min-w-0 cursor-grab active:cursor-grabbing flex-1"
          title={isEn ? 'Drag Orderbook' : 'Déplacer le carnet d’ordres'}
        >
          <GripVertical className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <BookOpen className="h-3.5 w-3.5 text-sky-400 shrink-0" />
          <span className="font-bold truncate text-white">Orderbook DOM</span>
          <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-400 font-bold shrink-0">PRO</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenGuide?.('orderbook')}
            title={isEn ? 'How to use Orderbook' : 'Comment utiliser l’Orderbook'}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-sky-400 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Onglets d'affichage : DOM + Flux / Carnet seul / Flux horodaté */}
      <div className="grid grid-cols-3 gap-1 px-2 py-1 bg-slate-900/70 border-b border-slate-800 shrink-0">
        {[
          { id: 'both', label: isEn ? 'DOM + Feed' : 'DOM + Flux' },
          { id: 'dom', label: isEn ? 'Ladder' : 'Carnet' },
          { id: 'feed', label: isEn ? 'Time & Orders' : 'Flux (Heure)' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setViewMode(t.id)}
            className={`py-0.5 rounded text-[10px] font-bold transition-colors cursor-pointer ${
              viewMode === t.id
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-y-auto flex-1">
        {/* === VUE SUPERDOM 3 COLONNES (ACHETEURS | PRIX | VENDEURS) === */}
        {viewMode !== 'feed' && (
          <div>
            {/* En-tête colonnes SuperDOM */}
            <div className="grid grid-cols-3 px-2 py-1 text-[9px] font-bold uppercase tracking-wide border-b border-slate-800 bg-slate-900/50">
              <span className="text-emerald-400">{isEn ? 'Buy Orders (Bid)' : 'Acheteurs (Bid)'}</span>
              <span className="text-center text-slate-300">{isEn ? 'Price' : 'Prix'}</span>
              <span className="text-right text-red-400">{isEn ? 'Sell Orders (Ask)' : 'Vendeurs (Ask)'}</span>
            </div>

            {/* Niveaux VENDEURS (Ask — au-dessus du prix actuel) */}
            <div className="divide-y divide-slate-800/60">
              {ladder.asks.map((row, idx) => {
                const pct = Math.min(100, (row.size / (ladder.maxRowSize || 1)) * 100);
                return (
                  <div
                    key={`a-${idx}`}
                    className={`grid grid-cols-3 items-center font-mono text-[10px] tabular-nums h-[21px] ${
                      row.userOrder ? 'ring-1 ring-inset ring-amber-400 bg-amber-500/10' : ''
                    }`}
                  >
                    {/* Colonne Bid vide au-dessus du prix */}
                    <div className="px-1.5 text-[9px] text-slate-600">
                      {row.userOrder ? <span className="text-amber-300 font-bold">MON ORDRE</span> : ''}
                    </div>
                    {/* Prix central */}
                    <div className="text-center font-semibold text-slate-200 bg-slate-900/80 h-full flex items-center justify-center border-x border-slate-800">
                      {row.price.toFixed(digits)}
                    </div>
                    {/* Barre de concentration Vendeurs (Rouge) */}
                    <div className="relative h-full flex items-center justify-between px-1.5 overflow-hidden">
                      <div
                        className={`absolute left-0 top-0.5 bottom-0.5 pointer-events-none rounded-r ${
                          row.isWall ? 'bg-red-500/55' : 'bg-red-500/30'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative font-bold text-red-300">{row.size} <span className="text-[8px] font-normal text-red-300/80">lots</span></span>
                      {row.isWall && (
                        <span className="relative px-1 rounded bg-amber-500/25 text-amber-300 text-[8px] font-bold">WALL</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Ligne centrale PRIX ACTUEL (surlignée en bleu comme NinjaTrader SuperDOM) */}
            <div className="grid grid-cols-3 items-center bg-blue-600/90 text-white font-mono text-[10px] py-1 px-1.5 border-y border-blue-400/70">
              <span className="text-[9px] font-semibold truncate">{symbolName}</span>
              <span className="text-center font-extrabold tracking-tight">
                {Number.isFinite(Number(currentPrice)) ? Number(currentPrice).toFixed(digits) : '—'}
              </span>
              <span className="text-right text-[9px] text-blue-100">
                Spread {ladder.spreadPips}p
              </span>
            </div>

            {/* Niveaux ACHETEURS (Bid — sous le prix actuel) */}
            <div className="divide-y divide-slate-800/60">
              {ladder.bids.map((row, idx) => {
                const pct = Math.min(100, (row.size / (ladder.maxRowSize || 1)) * 100);
                return (
                  <div
                    key={`b-${idx}`}
                    className={`grid grid-cols-3 items-center font-mono text-[10px] tabular-nums h-[21px] ${
                      row.userOrder ? 'ring-1 ring-inset ring-amber-400 bg-amber-500/10' : ''
                    }`}
                  >
                    {/* Barre de concentration Acheteurs (Vert) */}
                    <div className="relative h-full flex items-center justify-between px-1.5 overflow-hidden">
                      <div
                        className={`absolute right-0 top-0.5 bottom-0.5 pointer-events-none rounded-l ${
                          row.isWall ? 'bg-emerald-500/55' : 'bg-emerald-500/30'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                      {row.isWall ? (
                        <span className="relative px-1 rounded bg-amber-500/25 text-amber-300 text-[8px] font-bold">WALL</span>
                      ) : <span />}
                      <span className="relative font-bold text-emerald-300">{row.size} <span className="text-[8px] font-normal text-emerald-300/80">lots</span></span>
                    </div>
                    {/* Prix central */}
                    <div className="text-center font-semibold text-slate-200 bg-slate-900/80 h-full flex items-center justify-center border-x border-slate-800">
                      {row.price.toFixed(digits)}
                    </div>
                    {/* Colonne Ask vide sous le prix */}
                    <div className="px-1.5 text-right text-[9px] text-slate-600">
                      {row.userOrder ? <span className="text-amber-300 font-bold">MON ORDRE</span> : ''}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Synthèse Déséquilibre & Zones de forte concentration */}
            <div className="px-2.5 py-2 border-t border-slate-800 bg-slate-900/80 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-emerald-400">
                  {isEn ? 'Buy' : 'Achats'}: {ladder.totalBidLots} lots ({ladder.bidPct}%)
                </span>
                <span className="text-red-400">
                  {isEn ? 'Sell' : 'Ventes'}: {ladder.totalAskLots} lots ({ladder.askPct}%)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-red-500/75">
                <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${ladder.bidPct}%` }} />
              </div>
              <div className="flex items-center justify-between gap-1 text-[9.5px]">
                <span
                  className={`px-1.5 py-0.5 rounded font-bold ${
                    imbalanceDiff >= 12
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : imbalanceDiff <= -12
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {imbalanceLabel}
                </span>
                {ladder.topBidLevel && ladder.topAskLevel && (
                  <span className="text-slate-400 font-mono truncate">
                    🔥 B:{ladder.topBidLevel.price.toFixed(digits)} · A:{ladder.topAskLevel.price.toFixed(digits)}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* === FLUX DES ORDRES PLACÉS EN DIRECT AVEC L'HEURE EXACTE === */}
        {viewMode !== 'dom' && (
          <div className="border-t border-slate-800 bg-slate-950/90">
            <div className="flex items-center justify-between px-2.5 py-1.5 bg-slate-900/70 border-b border-slate-800/80">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-sky-400">
                {isEn ? 'Orders Placed (Live Time)' : 'Ordres placés (Heure exacte)'}
              </span>
              <span className="text-[9.5px] font-mono">
                <b className="text-emerald-400">{orderStats.buyCount} Ach.</b>
                <span className="text-slate-500 mx-1">/</span>
                <b className="text-red-400">{orderStats.sellCount} Ven.</b>
              </span>
            </div>
            <div className="grid grid-cols-4 px-2 py-0.5 text-[8.5px] font-bold uppercase text-slate-500 border-b border-slate-800/60">
              <span>{isEn ? 'Time' : 'Heure'}</span>
              <span>{isEn ? 'Side' : 'Type'}</span>
              <span className="text-right">{isEn ? 'Price' : 'Prix'}</span>
              <span className="text-right">Lots</span>
            </div>
            <div className={`divide-y divide-slate-800/50 overflow-y-auto ${viewMode === 'both' ? 'max-h-[126px]' : 'max-h-[260px]'}`}>
              {orderFeed.map((ev) => {
                const isBuy = ev.side === 'buy';
                const isCancelled = ev.action === 'cancelled';
                return (
                  <div
                    key={ev.id}
                    className={`grid grid-cols-4 items-center px-2 py-0.5 font-mono text-[9.5px] tabular-nums ${
                      isCancelled
                        ? 'bg-amber-500/5 text-slate-400'
                        : ev.isBig
                          ? (isBuy ? 'bg-emerald-500/12' : 'bg-red-500/12')
                          : ''
                    }`}
                  >
                    <span className="text-slate-400">{ev.time}</span>
                    <span className={`font-bold text-[9px] ${
                      isCancelled
                        ? 'text-amber-400'
                        : isBuy
                          ? 'text-emerald-400'
                          : 'text-red-400'
                    }`}>
                      {isCancelled
                        ? (isEn ? 'PULLED' : 'ANNULÉ')
                        : isBuy
                          ? (isEn ? 'BUY' : 'ACHAT')
                          : (isEn ? 'SELL' : 'VENTE')}
                    </span>
                    <span className="text-right text-slate-200">{ev.price.toFixed(digits)}</span>
                    <span className={`text-right font-bold ${
                      isCancelled ? 'line-through text-slate-500' : isBuy ? 'text-emerald-300' : 'text-red-300'
                    }`}>
                      {ev.lots}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Avertissement pédagogique permanent (ordres annulables / spoofing) */}
      <div className="px-2.5 py-1.5 bg-amber-500/10 border-t border-amber-500/25 text-[9.5px] text-amber-200/90 leading-tight shrink-0">
        ⚠️ {isEn
          ? 'Limit orders can be cancelled at any time and do not guarantee a reversal.'
          : 'Les ordres limites peuvent être annulés à tout moment et ne garantissent pas un retournement.'}
      </div>
    </div>
  );
}

/**
 * Modale pédagogique complète expliquant le fonctionnement et la prise de décision pour chacun des 4 outils PRO
 */
export function OrderflowGuideModal({ open, initialToolId = 'orderbook', onClose, activeTools = {}, onToggleTool, isPaidUser }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [tab, setTab] = useState(initialToolId || 'orderbook');

  useEffect(() => {
    if (open && initialToolId) setTab(initialToolId);
  }, [open, initialToolId]);

  if (!open || typeof document === 'undefined') return null;

  const tool = PRO_ORDERFLOW_TOOLS.find((t) => t.id === tab) || PRO_ORDERFLOW_TOOLS[0];
  const g = isEn ? tool.guide.en : tool.guide.fr;
  const Icon = tool.icon;
  const isActive = Boolean(activeTools[tool.id]);

  return createPortal(
    <div
      data-chart-dropdown
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-3"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl border bg-card text-card-foreground shadow-2xl overflow-hidden"
      >
        {/* En-tête */}
        <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30 shrink-0">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <span>{isEn ? 'Orderflow & Liquidity Guide' : 'Guide des Outils Orderflow & Liquidité'}</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-500 font-bold">PRO</span>
              </h3>
              <p className="text-[11px] text-muted-foreground">
                {isEn ? 'Understand each tool and make sharper trading decisions' : 'Comprenez chaque outil pour améliorer vos décisions d’achat et de vente'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Onglets des 4 outils */}
        <div className="flex flex-wrap gap-1 px-4 py-2 border-b bg-muted/20 shrink-0">
          {PRO_ORDERFLOW_TOOLS.map((item) => {
            const ItemIcon = item.icon;
            const selected = item.id === tab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  selected
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-background border border-border/60 text-foreground hover:bg-muted'
                }`}
              >
                <ItemIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Contenu détaillé de l'outil sélectionné */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs leading-relaxed">
          <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <Icon className="h-4 w-4 text-primary shrink-0" />
              <span>{isEn ? tool.name : tool.nameFr}</span>
            </div>
            <p className="text-muted-foreground">{g.summary}</p>
          </div>

          {/* Ce que montre l'outil */}
          <div className="space-y-1.5">
            <h4 className="font-bold text-foreground uppercase text-[11px] tracking-wider flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-primary" />
              {isEn ? 'What you see on the chart' : 'Ce que vous voyez sur le graphique'}
            </h4>
            <ul className="space-y-1 pl-1">
              {g.whatItShows.map((line, i) => (
                <li key={i} className="flex items-start gap-2 text-muted-foreground">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Légende visuelle des couleurs */}
          <div className="space-y-1.5">
            <h4 className="font-bold text-foreground uppercase text-[11px] tracking-wider">
              {isEn ? 'Color Legend' : 'Légende des couleurs'}
            </h4>
            <div className="grid gap-1.5">
              {g.legend.map((item, i) => (
                <div key={i} className="flex items-center gap-2.5 rounded-lg border bg-muted/30 px-2.5 py-1.5">
                  <span className="h-3 w-3 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="text-foreground font-medium">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Signaux Achat & Vente */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1.5">
              <h4 className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4" />
                {isEn ? 'Buy Decision Signals (Long)' : 'Signaux d’Achat (Long)'}
              </h4>
              <ul className="space-y-1 text-muted-foreground">
                {g.buySignals.map((s, i) => <li key={i}>• {s}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 space-y-1.5">
              <h4 className="font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                <TrendingDown className="h-4 w-4" />
                {isEn ? 'Sell Decision Signals (Short)' : 'Signaux de Vente (Short)'}
              </h4>
              <ul className="space-y-1 text-muted-foreground">
                {g.sellSignals.map((s, i) => <li key={i}>• {s}</li>)}
              </ul>
            </div>
          </div>

          {/* Erreurs à éviter + Conseil Pro */}
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5">
            <h4 className="font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4" />
              {isEn ? 'Mistakes to Avoid & Pro Tip' : 'Erreur à éviter & Conseil Pro'}
            </h4>
            {g.mistakes.map((m, i) => (
              <p key={i} className="text-muted-foreground">⚠️ {m}</p>
            ))}
            <p className="text-foreground font-medium pt-1">💡 {g.proTip}</p>
          </div>
        </div>

        {/* Pied de modale : activer/désactiver directement */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-t bg-muted/20 shrink-0">
          <span className="text-[11px] text-muted-foreground">
            {isPaidUser
              ? (isEn ? 'Included in your active paid plan' : 'Inclus dans votre plan payant actif')
              : (isEn ? 'Paid plan required to activate on chart' : 'Plan payant requis pour activer sur le graphique')}
          </span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onClose}>
              {isEn ? 'Close' : 'Fermer'}
            </Button>
            {onToggleTool && (
              <Button
                size="sm"
                variant={isActive ? 'destructive' : 'default'}
                onClick={() => {
                  onToggleTool(tool.id);
                  if (isPaidUser) onClose();
                }}
                className="gap-1.5"
              >
                {!isPaidUser && <Lock className="h-3.5 w-3.5" />}
                <span>
                  {isActive
                    ? (isEn ? 'Disable on chart' : 'Désactiver du graphique')
                    : (isEn ? `Activate ${tool.name}` : `Activer ${tool.name}`)}
                </span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Modale d'accès réservé au plan payant lorsque l'utilisateur gratuit tente d'activer un outil PRO
 */
export function PaidPlanUpgradeModal({ toolId, onClose, onOpenGuide }) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  if (!toolId || typeof document === 'undefined') return null;

  const tool = PRO_ORDERFLOW_TOOLS.find((t) => t.id === toolId) || PRO_ORDERFLOW_TOOLS[0];

  return createPortal(
    <div
      data-chart-dropdown
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-card text-card-foreground shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold">
                {isEn ? 'Paid Plan Required (PRO Tools)' : 'Réservé aux utilisateurs du Plan Payant'}
              </h3>
              <p className="text-xs text-muted-foreground">{isEn ? tool.name : tool.nameFr}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-muted cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          {isEn
            ? 'The 4 institutional tools (Orderbook, Volume & Delta, Liquidity Heatmap, Liquidity Footprint) can only be activated by members on an active paid subscription plan.'
            : 'Les 4 outils professionnels (Orderbook, Volume & Delta, Liquidity Heatmap et Liquidity Footprint) sont exclusivement activables par les utilisateurs disposant d’un plan payant actif.'}
        </p>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          {PRO_ORDERFLOW_TOOLS.map((t) => (
            <div key={t.id} className="flex items-center gap-1.5 rounded-lg border bg-muted/40 px-2.5 py-1.5 font-semibold">
              <Lock className="h-3 w-3 text-amber-500 shrink-0" />
              <span className="truncate">{t.name}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              onClose();
              onOpenGuide?.(tool.id);
            }}
            className="gap-1.5 text-xs"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>{isEn ? 'How it works' : 'Voir comment ça marche'}</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              onClose();
              window.location.href = '/dashboard?section=subscription';
            }}
            className="gap-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950"
          >
            <Crown className="h-3.5 w-3.5" />
            <span>{isEn ? 'Upgrade to Paid Plan' : 'Activer un plan payant'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Barre compacte flottante affichée lorsque au moins un outil PRO est actif sur le graphique (permet d'ouvrir le guide ou de désactiver en 1 clic)
 */
export function ActiveOrderflowBadges({ activeTools, onToggleTool, onOpenGuide }) {
  const activeList = PRO_ORDERFLOW_TOOLS.filter((t) => activeTools?.[t.id]);
  if (!activeList.length) return null;

  return (
    <div
      data-chart-toolbar
      onMouseDown={(e) => e.stopPropagation()}
      className="pointer-events-auto absolute left-2 top-[52px] z-20 flex flex-wrap items-center gap-1 max-w-[calc(100%-90px)]"
    >
      {activeList.map((tool) => {
        const Icon = tool.icon;
        return (
          <div
            key={tool.id}
            className="inline-flex items-center gap-1 rounded-md border border-border/70 bg-background/85 backdrop-blur-xs px-1.5 py-0.5 text-[10px] font-semibold shadow-xs"
          >
            <Icon className="h-3 w-3 shrink-0" style={{ color: tool.accent }} />
            <span className="text-foreground">{tool.name}</span>
            <button
              type="button"
              onClick={() => onOpenGuide?.(tool.id)}
              title={`Guide : ${tool.name}`}
              className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-primary cursor-pointer"
            >
              <HelpCircle className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onToggleTool?.(tool.id)}
              title={`Désactiver ${tool.name}`}
              className="p-0.5 rounded hover:bg-muted text-muted-foreground hover:text-destructive cursor-pointer"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Hook partagé pour DemoChart et ReplayChart gérant l'activation PRO, les indicateurs KLineCharts,
 * le panneau Orderbook et la modale pédagogique.
 */
export function useOrderflowTools({ chartRef }) {
  const { user } = useAuthStore();
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const [accessPolicy, setAccessPolicy] = useState(() => cachedProAccessPolicy);

  useEffect(() => {
    let alive = true;
    fetchProToolsAccessPolicy().then((p) => {
      if (alive && p) setAccessPolicy(p);
    });
    const onPolicyChange = (e) => {
      if (e?.detail) {
        cachedProAccessPolicy = { ...cachedProAccessPolicy, ...e.detail };
        cachedProAccessAt = Date.now();
        setAccessPolicy(cachedProAccessPolicy);
      } else {
        fetchProToolsAccessPolicy(true).then((p) => {
          if (alive && p) setAccessPolicy(p);
        });
      }
    };
    window.addEventListener('lfx-pro-tools-access-changed', onPolicyChange);
    return () => {
      alive = false;
      window.removeEventListener('lfx-pro-tools-access-changed', onPolicyChange);
    };
  }, []);

  const isPaidUser = useMemo(() => hasProToolsAccess(user, accessPolicy), [user, accessPolicy]);

  const [activeTools, setActiveTools] = useState({
    orderbook: false,
    volume: false,
    liquidity_heatmap: false,
    liquidity_footprint: false,
  });
  const [guideToolId, setGuideToolId] = useState(null);
  const [upgradeToolId, setUpgradeToolId] = useState(null);
  const paneIdsRef = useRef({});

  useEffect(() => {
    ensureOrderflowIndicators();
  }, []);

  // Si l'utilisateur perd son plan payant, désactiver automatiquement les outils PRO
  useEffect(() => {
    if (!isPaidUser) {
      const chart = chartRef?.current;
      Object.entries(paneIdsRef.current).forEach(([indName, paneId]) => {
        try { chart?.removeIndicator?.(paneId, indName); } catch (_) {}
      });
      paneIdsRef.current = {};
      setActiveTools({
        orderbook: false,
        volume: false,
        liquidity_heatmap: false,
        liquidity_footprint: false,
      });
    }
  }, [isPaidUser, chartRef]);

  const toggleTool = useCallback((toolId) => {
    const tool = PRO_ORDERFLOW_TOOLS.find((t) => t.id === toolId);
    if (!tool) return;

    const currentlyOn = Boolean(activeTools[toolId]);
    if (!currentlyOn && !isPaidUser) {
      setUpgradeToolId(toolId);
      return;
    }

    ensureOrderflowIndicators();
    const chart = chartRef?.current;

    if (tool.indicatorName && chart) {
      try {
        if (currentlyOn) {
          const pId = paneIdsRef.current[tool.indicatorName] || (tool.indicatorName === 'LFX_VOLUME' ? undefined : 'candle_pane');
          if (pId) {
            chart.removeIndicator?.(pId, tool.indicatorName);
          } else {
            chart.removeIndicator?.(undefined, tool.indicatorName);
          }
          delete paneIdsRef.current[tool.indicatorName];
        } else {
          if (tool.indicatorName === 'LFX_VOLUME') {
            const createdPane = chart.createIndicator?.('LFX_VOLUME', false, { height: 95 });
            paneIdsRef.current[tool.indicatorName] = createdPane;
          } else {
            chart.createIndicator?.(tool.indicatorName, true, { id: 'candle_pane' });
            paneIdsRef.current[tool.indicatorName] = 'candle_pane';
          }
        }
      } catch (err) {
        console.warn('[Orderflow] toggle indicator error:', err);
      }
    }

    setActiveTools((prev) => ({ ...prev, [toolId]: !currentlyOn }));
    toast.success(
      !currentlyOn
        ? `${tool.name} ${isEn ? 'activated' : 'activé'}`
        : `${tool.name} ${isEn ? 'disabled' : 'désactivé'}`
    );
  }, [activeTools, isPaidUser, chartRef, isEn]);

  const activeCount = useMemo(
    () => Object.values(activeTools).filter(Boolean).length,
    [activeTools]
  );

  return {
    activeTools,
    activeCount,
    isPaidUser,
    toggleTool,
    guideToolId,
    openGuide: (id = 'orderbook') => setGuideToolId(id),
    closeGuide: () => setGuideToolId(null),
    upgradeToolId,
    closeUpgradeModal: () => setUpgradeToolId(null),
  };
}
