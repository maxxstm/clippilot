import { useRef, type PointerEvent } from 'react';

/** Ziehen mit Finger oder Maus: meldet die Strecke in Pixeln seit dem Anfassen. */
export function useDrag(handlers: {
  onStart?: () => void;
  onMove: (dx: number, dy: number) => void;
  onEnd?: (moved: boolean) => void;
}) {
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const end = () => {
    const moved = from.current?.moved ?? false;
    if (from.current) handlers.onEnd?.(moved);
    from.current = null;
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      from.current = { x: e.clientX, y: e.clientY, moved: false };
      handlers.onStart?.();
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const start = from.current;
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 4) return;
      start.moved = true;
      handlers.onMove(dx, dy);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
