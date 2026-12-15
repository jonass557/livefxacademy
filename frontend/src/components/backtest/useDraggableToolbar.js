import { useState, useRef, useCallback } from 'react';

const STORAGE_KEY = 'lfx_overlay_toolbar_offset_v1';

function loadSavedOffset() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) {
        return { x: p.x, y: p.y };
      }
    }
  } catch (_) {}
  return { x: 0, y: 0 };
}

function saveOffset(offset) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(offset));
  } catch (_) {}
}

/**
 * Permet de déplacer librement n'importe quelle barre d'outils flottante sur PC (souris),
 * tablette et téléphone (tactile), depuis la poignée dédiée OU en glissant n'importe où sur la barre.
 */
export function useDraggableToolbar(barRef) {
  const [dragOffset, setDragOffset] = useState(loadSavedOffset);
  const offsetRef = useRef(dragOffset);
  offsetRef.current = dragOffset;
  const suppressNextClickRef = useRef(false);
  const draggingRef = useRef(false);

  const clampOffset = useCallback((nextX, nextY) => {
    if (typeof window === 'undefined') return { x: nextX, y: nextY };
    const parentRect = barRef?.current?.parentElement?.getBoundingClientRect?.();
    const barRect = barRef?.current?.getBoundingClientRect?.();
    const maxW = parentRect?.width || window.innerWidth;
    const maxH = parentRect?.height || window.innerHeight;
    const halfBarW = (barRect?.width || 220) / 2;
    const barH = barRect?.height || 44;

    const minX = -Math.max(40, maxW / 2 - Math.min(halfBarW, 40));
    const maxX = Math.max(40, maxW / 2 - Math.min(halfBarW, 40));
    const minY = -4;
    const maxY = Math.max(60, maxH - barH - 8);

    return {
      x: Math.round(Math.min(maxX, Math.max(minX, nextX))),
      y: Math.round(Math.min(maxY, Math.max(minY, nextY))),
    };
  }, [barRef]);

  const beginDrag = useCallback((clientX, clientY, immediate = false) => {
    if (draggingRef.current) return;
    draggingRef.current = true;
    const originClientX = clientX;
    const originClientY = clientY;
    const baseOffset = { ...offsetRef.current };
    let hasMoved = immediate;
    if (immediate) suppressNextClickRef.current = true;

    const updateFromCoords = (cx, cy, ev) => {
      const dx = cx - originClientX;
      const dy = cy - originClientY;
      if (!hasMoved && Math.hypot(dx, dy) < 7) return;
      if (!hasMoved) {
        hasMoved = true;
        suppressNextClickRef.current = true;
      }
      if (ev?.cancelable) ev.preventDefault();
      const clamped = clampOffset(baseOffset.x + dx, baseOffset.y + dy);
      offsetRef.current = clamped;
      setDragOffset(clamped);
    };

    const onMouseMove = (ev) => updateFromCoords(ev.clientX, ev.clientY, ev);
    const onTouchMove = (ev) => {
      if (ev.touches?.[0]) {
        updateFromCoords(ev.touches[0].clientX, ev.touches[0].clientY, ev);
      }
    };

    const finish = () => {
      draggingRef.current = false;
      if (hasMoved) {
        saveOffset(offsetRef.current);
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
      } else {
        suppressNextClickRef.current = false;
      }
      window.removeEventListener('mousemove', onMouseMove, true);
      window.removeEventListener('mouseup', finish, true);
      window.removeEventListener('touchmove', onTouchMove, true);
      window.removeEventListener('touchend', finish, true);
      window.removeEventListener('touchcancel', finish, true);
    };

    window.addEventListener('mousemove', onMouseMove, true);
    window.addEventListener('mouseup', finish, true);
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    window.addEventListener('touchend', finish, true);
    window.addEventListener('touchcancel', finish, true);
  }, [clampOffset]);

  const startHandleDrag = useCallback((e) => {
    e.stopPropagation();
    if (e.type === 'touchstart' && e.touches?.[0]) {
      if (e.cancelable) e.preventDefault();
      beginDrag(e.touches[0].clientX, e.touches[0].clientY, true);
    } else if (e.clientX != null) {
      if (e.cancelable) e.preventDefault();
      beginDrag(e.clientX, e.clientY, true);
    }
  }, [beginDrag]);

  const startBarDrag = useCallback((e) => {
    e.stopPropagation();
    if (e.target?.closest?.('input, textarea, select')) return;
    if (e.type === 'touchstart' && e.touches?.[0]) {
      beginDrag(e.touches[0].clientX, e.touches[0].clientY, false);
    } else if (e.button === 0 && e.clientX != null) {
      beginDrag(e.clientX, e.clientY, false);
    }
  }, [beginDrag]);

  const onClickCapture = useCallback((e) => {
    if (suppressNextClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressNextClickRef.current = false;
    }
  }, []);

  const handleProps = {
    'data-drag-handle': true,
    onMouseDown: startHandleDrag,
    onTouchStart: startHandleDrag,
    style: { touchAction: 'none' },
  };

  const wrapperProps = {
    'data-chart-toolbar': true,
    onMouseDown: startBarDrag,
    onTouchStart: startBarDrag,
    onPointerDown: (e) => e.stopPropagation(),
    onClickCapture,
    style: { transform: `translate(calc(-50% + ${dragOffset.x}px), ${dragOffset.y}px)` },
  };

  return { dragOffset, handleProps, wrapperProps, startDrag: startHandleDrag };
}

/**
 * Résout l'index de bougie réel d'un point d'overlay sans jamais retomber par défaut
 * sur la bougie #0 (ce qui étirerait l'outil à l'infini vers la gauche lors d'une mise à jour texte).
 */
export function resolveOverlayBarIndex(pt, dataList) {
  if (pt?.dataIndex != null && Number.isFinite(Number(pt.dataIndex)) && dataList?.[Number(pt.dataIndex)]) {
    return Number(pt.dataIndex);
  }
  const ts = Number(pt?.timestamp);
  if (Number.isFinite(ts) && Array.isArray(dataList) && dataList.length > 0) {
    let bestIdx = 0;
    let bestDiff = Math.abs((dataList[0]?.timestamp || 0) - ts);
    for (let i = 1; i < dataList.length; i++) {
      const diff = Math.abs((dataList[i]?.timestamp || 0) - ts);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
  return 0;
}
