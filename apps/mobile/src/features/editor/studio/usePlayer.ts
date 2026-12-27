import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { Player } from '../player';
import { emptyTimeline, type Timeline } from '../timeline';

/** Verbindet den Player mit der Zeichenfläche und dem aktuellen Schnitt. */
export function usePlayer(timeline: Timeline, files: Map<string, File>, filesVersion: number) {
  const [player, setPlayer] = useState<Player | null>(null);
  const canvasRef = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const next = new Player(canvas, emptyTimeline());
    setPlayer(next);
    return () => {
      next.destroy();
      setPlayer(null);
    };
  }, []);
  useEffect(() => {
    if (!player) return;
    player.update(timeline, files);
    // Eigene Schriften sind beim ersten Zeichnen oft noch nicht da
    let alive = true;
    void document.fonts.ready.then(() => alive && !player.playing && player.seek(player.time));
    return () => {
      alive = false;
    };
  }, [player, timeline, files, filesVersion]);
  return { player, canvasRef };
}

const never = () => () => undefined;
/** Zeit auf Zehntelsekunden: So rendert die Anzeige beim Abspielen nur zehnmal pro Sekunde. */
export function usePlayerTime(player: Player | null): number {
  return useSyncExternalStore(player ? (fn) => player.subscribe(fn) : never, () =>
    player ? Math.round(player.time * 10) / 10 : 0,
  );
}
export function usePlaying(player: Player | null): boolean {
  return useSyncExternalStore(player ? (fn) => player.subscribe(fn) : never, () => player?.playing ?? false);
}
