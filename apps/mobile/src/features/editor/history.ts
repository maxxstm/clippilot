/** Bearbeitungsstand mit Rückgängig und Wiederholen. */
export type History<T> = { past: T[]; present: T; future: T[]; key: string | null };

const LIMIT = 60;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], key: null });

/**
 * Neuer Stand. Mit gleichem `key` hintereinander (Ziehen, Tippen, Regler) bleibt es ein einziger Schritt,
 * damit Rückgängig nicht jede Zwischenstufe einzeln zurücknimmt.
 */
export function commit<T>(h: History<T>, next: T, key: string | null = null): History<T> {
  if (next === h.present) return h;
  if (key && key === h.key) return { ...h, present: next, future: [] };
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [], key };
}

export function undo<T>(h: History<T>): History<T> {
  const previous = h.past.at(-1);
  if (previous === undefined) return h;
  return { past: h.past.slice(0, -1), present: previous, future: [h.present, ...h.future], key: null };
}

export function redo<T>(h: History<T>): History<T> {
  const [next, ...future] = h.future;
  if (next === undefined) return h;
  return { past: [...h.past, h.present], present: next, future, key: null };
}
