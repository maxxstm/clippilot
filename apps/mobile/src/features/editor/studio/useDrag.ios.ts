import { useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

export type Point = { x: number; y: number };

/**
 * Ziehen mit dem Finger: meldet die Strecke in Punkten seit dem Anfassen. Die Handler gehören direkt auf eine
 * `View`; sie sind bei jedem Rendern frisch, die Startstelle liegt in einer Referenz.
 */
export function useDrag(handlers: {
  /** `at`: Stelle innerhalb der angefassten Fläche */
  onStart?: (at: Point) => void;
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
    onStartShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const { pageX, pageY, locationX, locationY } = e.nativeEvent;
      from.current = { x: pageX, y: pageY, moved: false };
      handlers.onStart?.({ x: locationX, y: locationY });
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const start = from.current;
      if (!start) return;
      const dx = e.nativeEvent.pageX - start.x;
      const dy = e.nativeEvent.pageY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 4) return;
      start.moved = true;
      handlers.onMove(dx, dy);
    },
    onResponderRelease: end,
    onResponderTerminate: end,
  };
}
