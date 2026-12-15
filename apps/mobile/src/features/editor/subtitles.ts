import type { Subtitle } from './timeline';

/** Clientseitige Absicherung der Server-Antwort (Zeiten im Rahmen, sortiert). */
export function normalizeLocal(segs: Subtitle[], duration: number): Subtitle[] {
  return segs
    .filter((s) => typeof s.text === 'string' && s.text.trim() && Number.isFinite(s.start) && Number.isFinite(s.end))
    .map((s) => ({ start: Math.max(0, s.start), end: Math.min(duration, s.end), text: s.text.trim() }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start);
}
