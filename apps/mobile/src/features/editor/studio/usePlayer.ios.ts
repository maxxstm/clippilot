import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { Player } from '../player.ios';
import type { Timeline } from '../timeline';

export function usePlayer(timeline: Timeline, files: Map<string, File>, filesVersion: number) {
  const [player] = useState(() => new Player());
  // Im Browser hängt hier die Zeichenfläche; auf dem iPhone meldet sich die Vorschau selbst an
  const canvasRef = useCallback(() => undefined, []);
  useEffect(() => () => player.destroy(), [player]);
  useEffect(() => player.update(timeline, files), [player, timeline, files, filesVersion]);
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
