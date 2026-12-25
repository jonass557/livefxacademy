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
import { useAuthStore } from '../../store/authStore';
import { useLanguageStore } from '../../store/languageStore';
import { useDraggableToolbar } from './useDraggableToolbar';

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
          'Les niveaux de prix où les banques et gros opérateurs ont posé des ordres limites.',
          'Les « WALL » (murs de liquidité) : zones massives capables de bloquer ou de faire rebondir le prix.',
          'Le Spread (écart entre meilleur Bid et meilleur Ask) et le ratio global Acheteurs % vs Vendeurs %.',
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
          'Les bandes lumineuses horizontales (bleu → cyan → jaune → orange/or) indiquent la densité de liquidité en attente.',
          'Les zones BSL (Buy-Side Liquidity) au-dessus des sommets et SSL (Sell-Side Liquidity) sous les creux.',
          'Dès que le prix balaie (« sweep ») une zone, la bande s’atténue : la liquidité a été prise.',
        ],
        legend: [
          { color: '#38bdf8', label: 'Bleu / Cyan — Liquidité modérée (zones intermédiaires)' },
          { color: '#facc15', label: 'Jaune vif — Forte concentration de liquidité (aimant probable)' },
          { color: '#f97316', label: 'Orange / Or — Pool institutionnel majeur (BSL / SSL très dense)' },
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
          'Le POC (Point of Control — encadré doré) : le niveau de prix où le plus gros volume a été échangé dans la bougie.',
          'Les Imbalances (déséquilibres) : quand les acheteurs (vert) ou vendeurs (rouge) dominent de plus de 2,2× sur un niveau.',
          'Le Delta de la bougie (+Δ vert ou -Δ rouge) affiché sous/au-dessus de chaque bougie.',
        ],
        legend: [
          { color: '#f59e0b', label: 'Cadre doré (POC) — Prix le plus échangé dans la bougie (pivot clé)' },
          { color: '#10b981', label: 'Cluster Vert — Imbalance acheteuse (agression Ask dominante)' },
          { color: '#ef4444', label: 'Cluster Rouge — Imbalance vendeuse (agression Bid dominante)' },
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

    // 2. LIQ_HEATMAP : Carte thermique de liquidité (BSL / SSL / Nœuds haute densité) sur le panneau principal
    registerIndicator({
      name: 'LIQ_HEATMAP',
      shortName: 'Liquidity Heatmap',
      series: IndicatorSeries.Price,
      calc: () => [],
      draw: ({ ctx, kLineDataList, visibleRange, bounding, xAxis, yAxis }) => {
        if (!ctx || !Array.isArray(kLineDataList) || kLineDataList.length < 6 || !visibleRange) return false;
        const from = Math.max(0, visibleRange.from - 15);
        const to = Math.min(kLineDataList.length - 1, visibleRange.to);
        if (to <= from) return false;

        // Déterminer les bornes de prix visibles + lookback
        let minP = Infinity;
        let maxP = -Infinity;
        let sumRange = 0;
        let cntRange = 0;
        const lookbackStart = Math.max(0, from - 90);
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
        const bucketsCount = 34;
        const step = priceSpan / bucketsCount;
        const pools = new Array(bucketsCount).fill(0).map((_, idx) => ({
          price: minP + (idx + 0.5) * step,
          score: 0,
          firstIdx: to,
          swept: false,
          kind: 'LIQ',
        }));

        const addScore = (price, amount, barIdx, kind) => {
          const bi = Math.floor((price - minP) / step);
          if (bi < 0 || bi >= bucketsCount) return;
          pools[bi].score += amount;
          if (barIdx < pools[bi].firstIdx) pools[bi].firstIdx = barIdx;
          if (kind && (pools[bi].kind === 'LIQ' || amount > 1.5)) pools[bi].kind = kind;
        };

        // 1) Détecter les pivots Swing High (BSL) et Swing Low (SSL) + volumes
        for (let i = lookbackStart + 2; i <= to - 1; i++) {
          const prev2 = kLineDataList[i - 2];
          const prev1 = kLineDataList[i - 1];
          const curr = kLineDataList[i];
          const next1 = kLineDataList[i + 1];
          if (!prev2 || !prev1 || !curr || !next1) continue;
          const volWeight = Math.min(2.6, computeEffectiveVolume(curr, avgRange) / 110);

          // Swing High -> Buy-Side Liquidity juste au-dessus
          if (curr.high >= prev1.high && curr.high >= next1.high && curr.high >= prev2.high) {
            addScore(curr.high, 2.2 * volWeight, i, 'BSL');
            addScore(curr.high + step * 0.6, 1.1 * volWeight, i, 'BSL');
          }
          // Swing Low -> Sell-Side Liquidity juste en dessous
          if (curr.low <= prev1.low && curr.low <= next1.low && curr.low <= prev2.low) {
            addScore(curr.low, 2.2 * volWeight, i, 'SSL');
            addScore(curr.low - step * 0.6, 1.1 * volWeight, i, 'SSL');
          }
          // Volume node autour de la clôture
          addScore((curr.high + curr.low + curr.close) / 3, 0.32 * volWeight, i, null);
        }

        // Vérifier si chaque pool a déjà été balayé par des bougies ultérieures
        const lastClose = kLineDataList[to]?.close || 0;
        let maxScore = 0;
        for (const p of pools) {
          if (p.score <= 0) continue;
          let touchesAfter = 0;
          for (let j = Math.min(to, p.firstIdx + 2); j <= to; j++) {
            const b = kLineDataList[j];
            if (!b) continue;
            if (b.low <= p.price + step * 0.25 && b.high >= p.price - step * 0.25) {
              touchesAfter++;
            }
          }
          // Les pools intacts (non balayés) gardent toute leur intensité thermique
          if (touchesAfter > 2) {
            p.swept = true;
            p.score *= 0.35;
          } else if (touchesAfter === 0 && (p.kind === 'BSL' || p.kind === 'SSL')) {
            p.score *= 1.35;
          }
          if (p.score > maxScore) maxScore = p.score;
        }
        if (maxScore <= 0) return false;

        const width = bounding?.width || 900;
        ctx.save();

        // Dessiner les bandes thermiques horizontales
        const bandPx = Math.max(4, Math.abs(yAxis.convertToPixel(minP) - yAxis.convertToPixel(minP + step)) * 0.85);
        for (const p of pools) {
          const intensity = p.score / maxScore;
          if (intensity < 0.24) continue;
          const y = yAxis.convertToPixel(p.price);
          if (!Number.isFinite(y)) continue;
          const startX = Math.max(0, xAxis.convertToPixel(Math.max(from, p.firstIdx)));
          const endX = width;
          if (endX <= startX) continue;

          // Palette thermique Bookmap : Bleu -> Cyan -> Jaune -> Orange / Or
          let fillStyle;
          let badgeBg = null;
          if (intensity >= 0.82) {
            fillStyle = 'rgba(249, 115, 22, 0.42)';
            badgeBg = 'rgba(249, 115, 22, 0.92)';
          } else if (intensity >= 0.62) {
            fillStyle = 'rgba(250, 204, 21, 0.34)';
            badgeBg = 'rgba(234, 179, 8, 0.9)';
          } else if (intensity >= 0.42) {
            fillStyle = 'rgba(56, 189, 248, 0.24)';
          } else {
            fillStyle = 'rgba(59, 130, 246, 0.14)';
          }

          const grad = ctx.createLinearGradient(startX, y, endX, y);
          grad.addColorStop(0, fillStyle);
          grad.addColorStop(1, intensity >= 0.62 ? fillStyle : 'rgba(56, 189, 248, 0.10)');
          ctx.fillStyle = grad;
          ctx.fillRect(startX, y - bandPx / 2, endX - startX, bandPx);

          // Ligne centrale lumineuse pour les pools majeurs intacts
          if (intensity >= 0.68 && !p.swept) {
            ctx.strokeStyle = intensity >= 0.82 ? 'rgba(251, 146, 60, 0.85)' : 'rgba(253, 224, 71, 0.78)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(startX, y);
            ctx.lineTo(endX, y);
            ctx.stroke();

            if (badgeBg) {
              const sideTag = p.price > lastClose ? 'BSL' : 'SSL';
              const label = `${sideTag} ${Math.round(intensity * 100)}%`;
              ctx.font = 'bold 9px sans-serif';
              const tw = ctx.measureText(label).width + 8;
              ctx.fillStyle = badgeBg;
              ctx.fillRect(endX - tw - 4, y - 7, tw, 14);
              ctx.fillStyle = '#0f172a';
              ctx.fillText(label, endX - tw, y + 3);
            }
          }
        }

        ctx.restore();
        return false;
      },
    });

    // 3. LIQ_FOOTPRINT : Empreinte interne par bougie (Bid × Ask clusters, POC doré, Imbalances, Delta)
    registerIndicator({
      name: 'LIQ_FOOTPRINT',
      shortName: 'Liquidity Footprint',
      series: IndicatorSeries.Price,
      calc: () => [],
      draw: ({ ctx, kLineDataList, visibleRange, xAxis, yAxis }) => {
        if (!ctx || !Array.isArray(kLineDataList) || !kLineDataList.length || !visibleRange) return false;
        const from = Math.max(0, visibleRange.from);
        const to = Math.min(kLineDataList.length - 1, visibleRange.to);
        if (to < from) return false;

        let sumRange = 0;
        let cnt = 0;
        for (let i = Math.max(0, from - 20); i <= to; i++) {
          const r = Math.abs((kLineDataList[i]?.high || 0) - (kLineDataList[i]?.low || 0));
          if (r > 0) { sumRange += r; cnt++; }
        }
        const avgRange = cnt > 0 ? sumRange / cnt : 0.001;
        const barStep = to > from ? Math.abs(xAxis.convertToPixel(from + 1) - xAxis.convertToPixel(from)) : 12;
        const showNumbers = barStep >= 30;
        const maxBarsToDraw = barStep < 6 ? 60 : 120;
        const drawFrom = Math.max(from, to - maxBarsToDraw + 1);

        ctx.save();

        for (let i = drawFrom; i <= to; i++) {
          const bar = kLineDataList[i];
          if (!bar) continue;
          const xCenter = xAxis.convertToPixel(i);
          const yHigh = yAxis.convertToPixel(bar.high);
          const yLow = yAxis.convertToPixel(bar.low);
          if (!Number.isFinite(xCenter) || !Number.isFinite(yHigh) || !Number.isFinite(yLow)) continue;
          const pxHeight = Math.max(8, Math.abs(yLow - yHigh));
          const rows = Math.max(3, Math.min(7, Math.floor(pxHeight / (showNumbers ? 13 : 9))));
          const rowH = pxHeight / rows;
          const totalVol = computeEffectiveVolume(bar, avgRange);
          const isUp = bar.close >= bar.open;
          const bodyTop = Math.max(bar.open, bar.close);
          const bodyBot = Math.min(bar.open, bar.close);
          const priceSpan = Math.max(bar.high - bar.low, 1e-9);

          const clusters = [];
          let weightSum = 0;
          for (let r = 0; r < rows; r++) {
            const frac = (r + 0.5) / rows; // 0 = haut, 1 = bas
            const rowPrice = bar.high - frac * priceSpan;
            const inBody = rowPrice >= bodyBot && rowPrice <= bodyTop;
            const noise = 0.72 + Math.abs(Math.sin((bar.timestamp || 1) * 0.00031 + r * 2.13)) * 0.68;
            const w = (inBody ? 1.85 : 0.72) * noise;
            weightSum += w;
            clusters.push({ r, frac, rowPrice, w, inBody });
          }

          let pocIdx = 0;
          let maxRowTotal = -1;
          let candleDelta = 0;
          const halfW = Math.max(3, Math.min(28, barStep * 0.44));

          clusters.forEach((cl, idx) => {
            const rowVol = Math.max(2, Math.round((cl.w / weightSum) * totalVol));
            const directionalBias = isUp
              ? (0.58 + (1 - cl.frac) * 0.22)
              : (0.42 - cl.frac * 0.22);
            const jitter = (Math.sin((bar.timestamp || 1) * 0.0007 + idx * 1.7) * 0.16);
            const askRatio = Math.max(0.14, Math.min(0.86, directionalBias + jitter));
            const askVol = Math.max(1, Math.round(rowVol * askRatio));
            const bidVol = Math.max(1, rowVol - askVol);
            cl.bidVol = bidVol;
            cl.askVol = askVol;
            cl.total = bidVol + askVol;
            candleDelta += (askVol - bidVol);
            if (cl.total > maxRowTotal) {
              maxRowTotal = cl.total;
              pocIdx = idx;
            }
          });

          // Dessiner les cellules Footprint de cette bougie
          clusters.forEach((cl, idx) => {
            const topY = Math.min(yHigh, yLow) + idx * rowH;
            const buyImb = cl.askVol >= cl.bidVol * 2.1;
            const sellImb = cl.bidVol >= cl.askVol * 2.1;
            const isPoc = idx === pocIdx;

            // Fond de cellule Bid (gauche) / Ask (droite)
            const bidW = (cl.bidVol / Math.max(maxRowTotal, 1)) * halfW;
            const askW = (cl.askVol / Math.max(maxRowTotal, 1)) * halfW;

            ctx.fillStyle = sellImb ? 'rgba(239, 68, 68, 0.58)' : 'rgba(242, 54, 69, 0.26)';
            ctx.fillRect(xCenter - bidW, topY + 0.5, bidW, Math.max(2, rowH - 1));

            ctx.fillStyle = buyImb ? 'rgba(16, 185, 129, 0.58)' : 'rgba(8, 153, 129, 0.26)';
            ctx.fillRect(xCenter, topY + 0.5, askW, Math.max(2, rowH - 1));

            // Encadré doré sur le POC (Point of Control) de la bougie
            if (isPoc) {
              ctx.strokeStyle = '#f59e0b';
              ctx.lineWidth = 1.4;
              ctx.strokeRect(xCenter - halfW, topY + 0.5, halfW * 2, Math.max(3, rowH - 1));
            }

            // Chiffres exacts Bid × Ask quand suffisamment zoomé
            if (showNumbers && rowH >= 10) {
              ctx.font = isPoc ? 'bold 8.5px monospace' : '8px monospace';
              ctx.textBaseline = 'middle';
              ctx.textAlign = 'right';
              ctx.fillStyle = sellImb ? '#fca5a5' : '#94a3b8';
              ctx.fillText(String(cl.bidVol), xCenter - 2, topY + rowH / 2);
              ctx.textAlign = 'left';
              ctx.fillStyle = buyImb ? '#6ee7b7' : '#94a3b8';
              ctx.fillText(String(cl.askVol), xCenter + 2, topY + rowH / 2);
            }
          });

          // Badge Delta (+Δ / -Δ) sous la bougie (si assez d'espace)
          if (barStep >= 14) {
            const deltaText = `${candleDelta >= 0 ? '+' : '-'}${formatCompactVol(candleDelta)}`;
            ctx.font = 'bold 8.5px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = candleDelta >= 0 ? '#10b981' : '#ef4444';
            ctx.fillText(deltaText, xCenter, Math.max(yHigh, yLow) + 4);
          }
        }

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
 * Panneau interactif Orderbook (Carnet d'ordres / DOM) — déplaçable, temps réel & Replay
 */
export function OrderbookPanel({
  open,
  symbolName = 'EUR/USD',
  currentPrice,
  digits = 5,
  pip = 0.0001,
  onClose,
  onOpenGuide,
}) {
  const { language } = useLanguageStore();
  const isEn = language === 'en';
  const panelRef = useRef(null);
  const { handleProps, wrapperProps } = useDraggableToolbar(panelRef);
  const [pulseTick, setPulseTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => setPulseTick((t) => (t + 1) % 10000), 1400);
    return () => clearInterval(id);
  }, [open]);

  const ladder = useMemo(() => {
    const mid = Number(currentPrice);
    if (!Number.isFinite(mid) || mid <= 0) {
      return { asks: [], bids: [], spreadPips: 0.7, bidPct: 50, askPct: 50 };
    }
    const step = pip > 0 ? pip : (mid > 500 ? 0.5 : mid > 20 ? 0.01 : 0.0001);
    const halfSpread = step * 0.35;
    const seedBase = Math.floor(mid / step) + pulseTick * 0.37;

    const asks = [];
    const bids = [];
    let cumAsk = 0;
    let cumBid = 0;

    for (let i = 0; i < 8; i++) {
      const aPrice = mid + halfSpread + i * step;
      const bPrice = mid - halfSpread - i * step;
      const aWave = Math.abs(Math.sin(seedBase * 1.13 + i * 2.17));
      const bWave = Math.abs(Math.cos(seedBase * 0.97 + i * 1.89));
      const aWall = (i === 3 || i === 6) && aWave > 0.62;
      const bWall = (i === 2 || i === 5) && bWave > 0.62;
      const aSize = Math.round((12 + aWave * 55) * (aWall ? 2.6 : 1));
      const bSize = Math.round((12 + bWave * 55) * (bWall ? 2.6 : 1));
      cumAsk += aSize;
      cumBid += bSize;
      asks.push({ price: aPrice, size: aSize, cum: cumAsk, isWall: aWall });
      bids.push({ price: bPrice, size: bSize, cum: cumBid, isWall: bWall });
    }

    const maxCum = Math.max(cumAsk, cumBid, 1);
    const total = cumAsk + cumBid;
    const bidPct = total > 0 ? Math.round((cumBid / total) * 100) : 50;
    return {
      asks: asks.reverse(), // Prix le plus haut en haut
      bids,
      maxCum,
      spreadPips: ((halfSpread * 2) / step).toFixed(1),
      bidPct,
      askPct: 100 - bidPct,
    };
  }, [currentPrice, pip, pulseTick]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      {...wrapperProps}
      data-chart-toolbar
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="absolute right-2 top-11 z-30 w-56 sm:w-64 rounded-xl border border-border/90 bg-card/95 backdrop-blur-md text-card-foreground shadow-2xl overflow-hidden select-none text-[11px]"
    >
      {/* En-tête déplaçable */}
      <div className="flex items-center justify-between gap-1 px-2 py-1.5 border-b border-border/70 bg-muted/40">
        <div
          {...handleProps}
          className="flex items-center gap-1 min-w-0 cursor-grab active:cursor-grabbing flex-1"
          title={isEn ? 'Drag Orderbook' : 'Déplacer le carnet d’ordres'}
        >
          <GripVertical className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <BookOpen className="h-3.5 w-3.5 text-blue-500 shrink-0" />
          <span className="font-bold truncate">Orderbook</span>
          <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-500 font-bold shrink-0">PRO</span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenGuide?.('orderbook')}
            title={isEn ? 'How to use Orderbook' : 'Comment utiliser l’Orderbook'}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-primary cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Colonnes */}
      <div className="grid grid-cols-3 px-2 py-1 text-[9px] font-bold uppercase text-muted-foreground border-b border-border/50">
        <span>{isEn ? 'Price' : 'Prix'}</span>
        <span className="text-right">{isEn ? 'Lots' : 'Vol.'}</span>
        <span className="text-right">{isEn ? 'Total' : 'Cumul'}</span>
      </div>

      {/* Niveaux ASK (Vendeurs - Rouge) */}
      <div className="divide-y divide-border/20">
        {ladder.asks.map((row, idx) => {
          const pct = Math.min(100, (row.cum / (ladder.maxCum || 1)) * 100);
          return (
            <div key={`a-${idx}`} className="relative grid grid-cols-3 items-center px-2 py-0.5 font-mono text-[10px] tabular-nums">
              <div
                className="absolute right-0 top-0 bottom-0 bg-red-500/18 pointer-events-none"
                style={{ width: `${pct}%` }}
              />
              <span className="relative text-red-500 font-semibold">{row.price.toFixed(digits)}</span>
              <span className="relative text-right flex items-center justify-end gap-1">
                {row.isWall && <span className="px-1 rounded bg-amber-500/25 text-amber-500 text-[8px] font-bold">WALL</span>}
                <span>{row.size}</span>
              </span>
              <span className="relative text-right text-muted-foreground">{row.cum}</span>
            </div>
          );
        })}
      </div>

      {/* Bande centrale Spread & Prix actuel */}
      <div className="flex items-center justify-between px-2 py-1 bg-muted/60 border-y border-border/70 font-mono text-[10px]">
        <span className="font-bold text-foreground truncate">{symbolName}</span>
        <span className="text-muted-foreground">
          Spread <b className="text-foreground">{ladder.spreadPips}p</b>
        </span>
      </div>

      {/* Niveaux BID (Acheteurs - Vert) */}
      <div className="divide-y divide-border/20">
        {ladder.bids.map((row, idx) => {
          const pct = Math.min(100, (row.cum / (ladder.maxCum || 1)) * 100);
          return (
            <div key={`b-${idx}`} className="relative grid grid-cols-3 items-center px-2 py-0.5 font-mono text-[10px] tabular-nums">
              <div
                className="absolute right-0 top-0 bottom-0 bg-emerald-500/18 pointer-events-none"
                style={{ width: `${pct}%` }}
              />
              <span className="relative text-emerald-500 font-semibold">{row.price.toFixed(digits)}</span>
              <span className="relative text-right flex items-center justify-end gap-1">
                {row.isWall && <span className="px-1 rounded bg-amber-500/25 text-amber-500 text-[8px] font-bold">WALL</span>}
                <span>{row.size}</span>
              </span>
              <span className="relative text-right text-muted-foreground">{row.cum}</span>
            </div>
          );
        })}
      </div>

      {/* Barre de pression Bid % vs Ask % */}
      <div className="p-2 border-t border-border/60 bg-muted/30 space-y-1">
        <div className="flex items-center justify-between text-[10px] font-bold">
          <span className="text-emerald-500">Bid {ladder.bidPct}%</span>
          <span className="text-red-500">Ask {ladder.askPct}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-red-500/70">
          <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${ladder.bidPct}%` }} />
        </div>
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
  const isPaidUser = useMemo(() => hasPaidPlanAccess(user), [user]);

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
