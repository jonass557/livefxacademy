// Hook de cotations temps réel haute résilience via WebSocket (/ws/market)
// avec basculement automatique et transparent sur Polling HTTP haute vitesse (/api/demo/quotes).
// - Si le WebSocket fonctionne : flux 0 ms.
// - Si le WebSocket est coupé ou bloqué par le proxy cPanel / réseau mobile :
//   le polling HTTP prend le relais immédiatement sans AUCUN message d'erreur ni blocage.
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../store/authStore';
import api, { API_URL } from '../lib/api';

const WS_URL = API_URL.replace(/^http/, 'ws') + '/ws/market';

// Registre global des écouteurs directs par symbole normalisé (0 ms de latence pour les graphiques)
const quoteListeners = new Map(); // canonicalSymbol -> Set of callbacks
const normalizeQuoteKey = (sym) =>
  String(sym || '').trim().replace(/^(frx|cry)/i, '').replace(/[\/\s_-]/g, '').toUpperCase();

export function registerRealtimeQuoteListener(symbol, callback) {
  const key = normalizeQuoteKey(symbol);
  if (!key || typeof callback !== 'function') return () => {};
  if (!quoteListeners.has(key)) {
    quoteListeners.set(key, new Set());
  }
  quoteListeners.get(key).add(callback);
  return () => {
    const set = quoteListeners.get(key);
    if (set) {
      set.delete(callback);
      if (set.size === 0) quoteListeners.delete(key);
    }
  };
}

/**
 * Hook pour écouter les ticks en direct d'un symbole avec 0 ms de latence,
 * sans déclencher de re-render React sur le composant parent.
 */
export function useRealtimeQuote(symbol, onQuote) {
  const cbRef = useRef(onQuote);
  useEffect(() => {
    cbRef.current = onQuote;
  }, [onQuote]);

  useEffect(() => {
    if (!symbol) return;
    const handler = (q) => {
      cbRef.current?.(q);
    };
    return registerRealtimeQuoteListener(symbol, handler);
  }, [symbol]);
}

export function useMarketSocket(symbols) {
  const token = useAuthStore((s) => s.token);
  const [quotes, setQuotes] = useState({}); // symbol -> { bid, ask, mid, ts }
  const [connected, setConnected] = useState(false);

  const wsRef = useRef(null);
  const wsConnectedRef = useRef(false);
  const subsRef = useRef(new Set());
  const reconnectRef = useRef(null);
  const backoffRef = useRef(1000);
  const closedRef = useRef(false);

  // Buffer de cadencement pour les re-renders React
  const pendingQuotesRef = useRef({});
  const flushTimerRef = useRef(null);
  const pollTimerRef = useRef(null);

  const symbolsKey = (symbols || []).filter(Boolean).slice().sort().join(',');

  // Dispatch helper
  const dispatchQuote = (q) => {
    if (!q || !q.symbol) return;
    // 1. Dispatch direct aux graphiques (0 ms — clé normalisée pour matcher EURUSD / frxEURUSD / XAUUSD)
    const key = normalizeQuoteKey(q.symbol);
    const listeners = quoteListeners.get(key);
    if (listeners && listeners.size > 0) {
      listeners.forEach((fn) => {
        try { fn(q); } catch (_) {}
      });
    }

    // 2. Mise en tampon des cotations pour l'état React global
    pendingQuotesRef.current[q.symbol] = q;

    if (!flushTimerRef.current) {
      flushTimerRef.current = setTimeout(() => {
        flushTimerRef.current = null;
        const pending = pendingQuotesRef.current;
        pendingQuotesRef.current = {};
        setQuotes((prev) => ({ ...prev, ...pending }));
      }, 150);
    }
  };

  // Polling HTTP de secours cPanel-safe (3 s quand l'onglet est visible, pause si caché, backoff sur erreur)
  const wsFailCountRef = useRef(0);
  const httpBackoffRef = useRef(3000);

  const startHttpFallback = () => {
    if (pollTimerRef.current) return;

    const poll = async () => {
      pollTimerRef.current = null;
      if (closedRef.current || wsConnectedRef.current) return;

      // Ne jamais surcharger le serveur lorsque l'onglet est en arrière-plan
      if (typeof document !== 'undefined' && document.hidden) {
        pollTimerRef.current = setTimeout(poll, 5000);
        return;
      }

      const activeSymbols = Array.from(subsRef.current).slice(0, 12);
      if (activeSymbols.length > 0) {
        try {
          const res = await api.get('/demo/quotes', {
            params: { symbols: activeSymbols.join(',') },
            timeout: 5000,
          });
          const received = res.data?.quotes || {};
          let hasAny = false;
          Object.values(received).forEach((q) => {
            if (q && q.mid > 0) {
              dispatchQuote(q);
              hasAny = true;
            }
          });
          if (hasAny) {
            setConnected(true);
          }
          httpBackoffRef.current = 3000;
        } catch (_) {
          // Backoff exponentiel pour ne jamais saturer le serveur ou déclencher le pare-feu cPanel
          httpBackoffRef.current = Math.min(httpBackoffRef.current * 2, 20000);
        }
      }

      if (!closedRef.current && !wsConnectedRef.current) {
        pollTimerRef.current = setTimeout(poll, httpBackoffRef.current);
      }
    };

    pollTimerRef.current = setTimeout(poll, 600);
  };

  const stopHttpFallback = () => {
    if (pollTimerRef.current) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  // Connexion WebSocket
  useEffect(() => {
    closedRef.current = false;

    // Démarre le secours HTTP après un court délai au cas où le WebSocket met du temps ou échoue
    const fallbackTimeout = setTimeout(() => {
      if (!wsConnectedRef.current) {
        startHttpFallback();
      }
    }, 2000);

    const connect = () => {
      if (closedRef.current) return;
      let ws;
      try {
        const authParam = token ? `?token=${encodeURIComponent(token)}` : '';
        ws = new WebSocket(`${WS_URL}${authParam}`);
      } catch {
        wsConnectedRef.current = false;
        startHttpFallback();
        scheduleReconnect();
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        wsConnectedRef.current = true;
        wsFailCountRef.current = 0;
        httpBackoffRef.current = 3000;
        setConnected(true);
        stopHttpFallback();
        backoffRef.current = 2000;
        const arr = Array.from(subsRef.current);
        if (arr.length) ws.send(JSON.stringify({ action: 'subscribe', symbols: arr }));
      };

      ws.onmessage = (e) => {
        let m;
        try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'quote' && m.symbol) {
          dispatchQuote({ bid: m.bid, ask: m.ask, mid: m.mid, ts: m.ts, symbol: m.symbol });
        }
      };

      ws.onclose = () => {
        wsConnectedRef.current = false;
        wsFailCountRef.current += 1;
        // Basculer immédiatement sur HTTP de secours sans tempête de reconnexions WS
        startHttpFallback();
        if (!closedRef.current) scheduleReconnect();
      };

      ws.onerror = () => {
        wsConnectedRef.current = false;
        startHttpFallback();
        try { ws.close(); } catch { /* noop */ }
      };
    };

    const scheduleReconnect = () => {
      clearTimeout(reconnectRef.current);
      // Sur hébergement mutualisé cPanel où WS est filtré : après 2 échecs, attendre 5 minutes avant de retenter WS
      const delay = wsFailCountRef.current >= 2 ? 5 * 60 * 1000 : backoffRef.current;
      reconnectRef.current = setTimeout(() => {
        backoffRef.current = Math.min(backoffRef.current * 2, 30000);
        connect();
      }, delay);
    };

    connect();

    return () => {
      closedRef.current = true;
      wsConnectedRef.current = false;
      clearTimeout(fallbackTimeout);
      clearTimeout(reconnectRef.current);
      clearTimeout(flushTimerRef.current);
      stopHttpFallback();
      try { wsRef.current?.close(); } catch { /* noop */ }
    };
  }, [token]);

  // Ajuste les abonnements quand la liste de symboles change
  useEffect(() => {
    const next = new Set((symbols || []).filter(Boolean));
    const prev = subsRef.current;
    const toAdd = [...next].filter((s) => !prev.has(s));
    const toRemove = [...prev].filter((s) => !next.has(s));
    subsRef.current = next;

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      if (toAdd.length) ws.send(JSON.stringify({ action: 'subscribe', symbols: toAdd }));
      if (toRemove.length) ws.send(JSON.stringify({ action: 'unsubscribe', symbols: toRemove }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbolsKey]);

  return { quotes, connected };
}
