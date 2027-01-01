import { uriOf } from './nativeFiles';
import { sourceOf, type Timeline } from './timeline';

/** Der Schnitt als JSON für das native Modul. Ohne Titelbild, das ist groß und für das Video egal. */
export function nativePlan(t: Timeline, files: Map<string, File>): string {
  const ids = [...t.clips.map(sourceOf), ...t.audio.map((a) => a.id)];
  const sources: Record<string, string> = {};
  for (const id of ids) {
    const file = files.get(id);
    if (file) sources[id] = uriOf(file);
  }
  return JSON.stringify({ timeline: { ...t, cover: undefined }, sources });
}

/** Nur, was auf dem Gerät vorhanden ist: Die Vorschau läuft auch, wenn eine Tonspur fehlt. */
export function playable(t: Timeline, files: Map<string, File>): Timeline {
  return {
    ...t,
    clips: t.clips.every((c) => files.has(sourceOf(c))) ? t.clips : [],
    audio: t.audio.filter((a) => files.has(a.id)),
  };
}
