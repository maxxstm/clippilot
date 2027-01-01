/** Autocut (D-141): die reine Planung der vier Schritte, ohne Browser und Server, damit sie testbar bleibt. */
import { addBroll, BROLL_LENGTH, type Broll, type BrollSource, type Subtitle, type Timeline } from './timeline';

/** Jeder zweite Schnitt rückt näher heran, so wirkt ein Sprung im Bild gewollt. */
export const PUNCH = 1.12;

export function punchIn(t: Timeline): Timeline {
  if (t.clips.length < 2) return t;
  return { ...t, clips: t.clips.map((c, i) => (i % 2 && c.zoom === 1 ? { ...c, zoom: PUNCH } : c)) };
}

/** Am Anfang bleibt das Gesicht für den Hook, am Ende für den Aufruf. */
const HOOK = 3;
const OUTRO = 1.5;
const GAP = 3.5;
export const MAX_SLOTS = 6;

export type Slot = { start: number; end: number; text: string };

/** Wo B-Roll hinpasst: regelmäßig, möglichst am Beginn eines gesprochenen Satzstücks. */
export function planSlots(total: number, subtitles: Subtitle[]): Slot[] {
  const slots: Slot[] = [];
  let from = HOOK;
  while (slots.length < MAX_SLOTS && from + BROLL_LENGTH <= total - OUTRO) {
    const near = subtitles.find(
      (s) => s.start >= from && s.start <= from + 2 && s.start + BROLL_LENGTH <= total - OUTRO,
    );
    const start = Math.round((near?.start ?? from) * 100) / 100;
    const end = Math.round((start + BROLL_LENGTH) * 100) / 100;
    const text = subtitles
      .filter((s) => s.end > start - 1 && s.start < end)
      .map((s) => s.text)
      .join(' ')
      .slice(0, 300);
    slots.push({ start, end, text });
    from = end + GAP;
  }
  return slots;
}

/** Stellen, an denen noch keine selbst gesetzte B-Roll liegt. */
export function freeSlots(t: Timeline, slots: Slot[]): Slot[] {
  return slots.filter((s) => !t.broll.some((b) => !b.auto && b.start < s.end && b.end > s.start));
}

/** Legt je eine Quelle auf die freien Stellen, der Reihe nach; übrige Stellen bleiben frei. */
export function placeBroll(
  t: Timeline,
  slots: Slot[],
  sources: (BrollSource & { credit?: string })[],
  newId: () => string,
): Timeline {
  let next = t;
  slots.slice(0, sources.length).forEach((slot, i) => {
    const source = sources[i] as BrollSource & { credit?: string };
    const id = newId();
    next = addBroll(next, { ...source, id }, slot.start);
    // Der Anfang einer Aufnahme wackelt oft, deshalb etwas später einsteigen, wenn die Datei reicht
    const from = source.duration >= BROLL_LENGTH + 0.5 ? 0.5 : 0;
    next = { ...next, broll: next.broll.map((b): Broll => (b.id === id ? { ...b, from, auto: true } : b)) };
  });
  return next;
}

/** Entfernt die B-Roll des letzten Laufs, damit ein neuer nichts doppelt stapelt. */
export function withoutAutoBroll(t: Timeline): Timeline {
  return { ...t, broll: t.broll.filter((b) => !b.auto) };
}

export const DUCKED = 0.4;

/** Sprechzeiten aus den Untertiteln, kurze Lücken zusammengefasst, damit die Musik nicht pumpt. */
export function speechSpans(subtitles: Subtitle[], gap = 0.6): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  for (const s of [...subtitles].sort((a, b) => a.start - b.start)) {
    if (!s.text.trim()) continue;
    const last = spans.at(-1);
    if (last && s.start - last.end <= gap) last.end = Math.max(last.end, s.end);
    else spans.push({ start: s.start, end: s.end });
  }
  return spans;
}

/** Faktor der Musiklautstärke an der Stelle `time`. */
export function duckAt(t: Timeline, time: number): number {
  return speechSpans(t.subtitles).some((s) => time >= s.start && time < s.end) ? DUCKED : 1;
}
