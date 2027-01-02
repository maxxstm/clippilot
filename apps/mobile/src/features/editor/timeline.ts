import { z } from 'zod';

/** Max. Videolänge: hält die fertige Datei unter dem 50-MB-Limit des Free-Speichers (D-034). */
export const MAX_DURATION = 90;
export const MIN_CLIP = 0.5;

const fraction = (fallback: number) => z.number().min(0).max(1).default(fallback);

export const FILTERS = ['none', 'warm', 'cool', 'vivid', 'bright', 'cinema', 'bw'] as const;
export type FilterName = (typeof FILTERS)[number];
export const TEXT_STYLES = ['outline', 'box', 'accent', 'paper'] as const;
export type TextStyle = (typeof TEXT_STYLES)[number];
export const CAPTION_STYLES = ['outline', 'word', 'box', 'accent'] as const;
export type CaptionStyle = (typeof CAPTION_STYLES)[number];
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;

export const clipSchema = z.object({
  id: z.string(),
  /** Kennung der Datei; geteilte Clips teilen sich eine Quelle. Fehlt in Projekten vor D-069. */
  src: z.string().optional(),
  name: z.string(),
  size: z.number().nonnegative(),
  duration: z.number().positive(),
  start: z.number().min(0),
  end: z.number().positive(),
  speed: z.number().min(0.25).max(4).default(1),
  volume: fraction(1),
  /** 1 = Bild füllt das Hochformat, darunter mit Rand, darüber vergrößert */
  zoom: z.number().min(0.2).max(4).default(1),
  /** Ausschnitt: -1 = ganz links/oben, 1 = ganz rechts/unten */
  x: z.number().min(-1).max(1).default(0),
  y: z.number().min(-1).max(1).default(0),
  filter: z.enum(FILTERS).default('none'),
});
export type Clip = z.infer<typeof clipSchema>;
export type NewClip = Pick<Clip, 'id' | 'name' | 'size' | 'duration'>;

export const subtitleSchema = z.object({ start: z.number().min(0), end: z.number().min(0), text: z.string() });
export type Subtitle = z.infer<typeof subtitleSchema>;

export const textSchema = z.object({
  id: z.string(),
  text: z.string(),
  start: z.number().min(0),
  end: z.number().min(0),
  /** Mittelpunkt im Bild */
  x: fraction(0.5),
  y: fraction(0.3),
  size: z.number().min(40).max(220).default(96),
  style: z.enum(TEXT_STYLES).default('outline'),
});
export type TextItem = z.infer<typeof textSchema>;

export const audioSchema = z.object({
  id: z.string(),
  kind: z.enum(['music', 'voice', 'sfx']),
  name: z.string(),
  size: z.number().nonnegative(),
  duration: z.number().positive(),
  /** Beginn im fertigen Video */
  at: z.number().min(0).default(0),
  volume: fraction(1),
  /** Wird leiser, solange laut Untertiteln gesprochen wird */
  duck: z.boolean().default(false),
  /** Kennung der Datei, falls sie von `id` abweicht: Fassungen zerlegen eine Aufnahme in mehrere Stücke (D-146) */
  src: z.string().optional(),
  /** Startstelle in der Datei; `duration` zählt immer ab Dateianfang */
  from: z.number().min(0).optional(),
});
export type AudioItem = z.infer<typeof audioSchema>;

const fileFields = {
  src: z.string(),
  name: z.string(),
  size: z.number().nonnegative(),
  duration: z.number().positive(),
};
/** Zusatzclip, aus dem Autocut B-Roll schneiden darf. */
export const brollSourceSchema = z.object(fileFields);
export type BrollSource = z.infer<typeof brollSourceSchema>;

/** B-Roll: liegt stumm und bildfüllend über dem Schnitt, der Ton darunter läuft weiter (D-141). */
export const brollSchema = z.object({
  ...fileFields,
  id: z.string(),
  start: z.number().min(0),
  end: z.number().positive(),
  /** Startstelle in der Quelle */
  from: z.number().min(0).default(0),
  /** Von Autocut gesetzt: ein neuer Lauf ersetzt sie, selbst gesetzte bleiben */
  auto: z.boolean().default(false),
  /** Urheber bei Stockvideos */
  credit: z.string().optional(),
});
export type Broll = z.infer<typeof brollSchema>;

export const VERSION_PLATFORMS = ['instagram', 'tiktok', 'youtube'] as const;
export type VersionPlatform = (typeof VERSION_PLATFORMS)[number];
const rangeSchema = z.object({ start: z.number().min(0), end: z.number().min(0) });
export type Range = z.infer<typeof rangeSchema>;

/** Fassung für eine Plattform: nur die Abweichungen vom Schnitt, `versions.ts` baut daraus das Video (D-146). */
export const versionSchema = z.object({
  on: z.boolean().default(true),
  /** Text im Bild während der ersten Sekunden */
  hook: z.string().max(120).default(''),
  /** Starke Stelle, die zusätzlich ganz vorn läuft */
  opening: rangeSchema.nullable().default(null),
  useOpening: z.boolean().default(true),
  /** Abschnitte der gekürzten Fassung, leer = nichts zu kürzen */
  keep: z.array(rangeSchema).default([]),
  shorten: z.boolean().default(true),
  caption: z.string().max(2200).default(''),
  /** Der Schnitt hat sich seitdem geändert, `opening` und `keep` passen nicht mehr */
  stale: z.boolean().default(false),
  /** Zweiter Einstieg für den Hook-Test mit Instagram-Testreels (D-148) */
  test: z
    .object({
      on: z.boolean().default(false),
      hook: z.string().max(120).default(''),
      path: z.string().max(500).optional(),
      seconds: z.number().min(0).optional(),
    })
    .optional(),
  /** Fertiges Video dieser Fassung und seine Länge in Sekunden */
  path: z.string().max(500).optional(),
  seconds: z.number().min(0).optional(),
});
export type Version = z.infer<typeof versionSchema>;
export type Versions = Partial<Record<VersionPlatform, Version>>;

export const timelineSchema = z.object({
  clips: z.array(clipSchema).default([]),
  subtitles: z.array(subtitleSchema).default([]),
  subtitlesEnabled: z.boolean().default(true),
  captionStyle: z.enum(CAPTION_STYLES).default('outline'),
  captionY: fraction(0.7),
  texts: z.array(textSchema).default([]),
  audio: z.array(audioSchema).default([]),
  broll: z.array(brollSchema).default([]),
  brollPool: z.array(brollSourceSchema).default([]),
  /** Das fertige Video entspricht genau diesem Stand */
  exported: z.boolean().default(false),
  /** Bezahltes Video: „Werbung“ steht im Bild und in der Caption (D-150) */
  adLabel: z.boolean().default(false),
  /** Kleines Standbild für die Übersicht */
  cover: z.string().max(60_000).optional(),
  /** Stelle im fertigen Video, die auf Instagram das Titelbild wird (D-088) */
  coverMs: z.number().int().min(0).optional(),
  versions: z
    .object({
      instagram: versionSchema.optional(),
      tiktok: versionSchema.optional(),
      youtube: versionSchema.optional(),
    })
    .optional(),
});
export type Timeline = z.infer<typeof timelineSchema>;

export const emptyTimeline = (): Timeline => timelineSchema.parse({});

/** Liest timeline_json robust (alte/fehlerhafte Daten → leere Timeline). */
export function parseTimeline(value: unknown): Timeline {
  const r = timelineSchema.safeParse(value ?? {});
  return r.success ? r.data : emptyTimeline();
}

const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const sourceOf = (c: Clip) => c.src ?? c.id;
export const audioSourceOf = (a: AudioItem) => a.src ?? a.id;

/** Länge im fertigen Video, also nach dem Tempo. */
export function clipLength(c: Clip): number {
  return Math.max(0, c.end - c.start) / c.speed;
}

export function totalDuration(t: Pick<Timeline, 'clips'>): number {
  return round(t.clips.reduce((sum, c) => sum + clipLength(c), 0));
}

/** Startzeit eines Clips im fertigen Video. */
export function clipOffset(t: Pick<Timeline, 'clips'>, index: number): number {
  return t.clips.slice(0, index).reduce((sum, c) => sum + clipLength(c), 0);
}

/** Welcher Clip und welche Stelle der Quelle gehört zu Sekunde `time` des fertigen Videos? */
export function locate(t: Pick<Timeline, 'clips'>, time: number): { index: number; sourceTime: number } | null {
  let offset = 0;
  for (let index = 0; index < t.clips.length; index++) {
    const c = t.clips[index] as Clip;
    const len = clipLength(c);
    if (time < offset + len || index === t.clips.length - 1) {
      if (time > offset + len + 0.01) return null;
      return { index, sourceTime: Math.min(c.end, c.start + Math.max(0, time - offset) * c.speed) };
    }
    offset += len;
  }
  return null;
}

/** Wohin wandert eine Stelle, wenn aus `from` durch einen Schnitt `to` wird? null = herausgeschnitten. */
function mapTime(from: Timeline, to: Timeline, time: number): { time: number; index: number } | null {
  const at = locate(from, time);
  if (!at) return null;
  const old = from.clips[at.index] as Clip;
  const hits = to.clips
    .map((c, index) => ({ c, index }))
    .filter(
      ({ c }) => sourceOf(c) === sourceOf(old) && at.sourceTime >= c.start - 0.005 && at.sourceTime <= c.end + 0.005,
    );
  const hit = hits.find(({ c }) => c.id === old.id) ?? hits[0];
  if (!hit) return null;
  return { index: hit.index, time: clipOffset(to, hit.index) + (at.sourceTime - hit.c.start) / hit.c.speed };
}

function mapSpan<T extends { start: number; end: number }>(from: Timeline, to: Timeline, item: T): T | null {
  const a = mapTime(from, to, item.start + 0.02);
  const b = mapTime(from, to, item.end - 0.02);
  const anchor = a ?? b ?? mapTime(from, to, (item.start + item.end) / 2);
  if (!anchor) return null;
  const clipStart = clipOffset(to, anchor.index);
  const clipEnd = clipStart + clipLength(to.clips[anchor.index] as Clip);
  const start = Math.max(0, a ? a.time - 0.02 : clipStart);
  let end = b ? b.time + 0.02 : clipEnd;
  if (end <= start) end = Math.min(clipEnd, start + item.end - item.start);
  return end - start < 0.05 ? null : { ...item, start: round(start), end: round(end) };
}

/** Neue Clips übernehmen; Untertitel und Texte wandern mit ihrer Stelle im Video mit. */
function withClips(t: Timeline, clips: Clip[]): Timeline {
  const next = { ...t, clips };
  const total = totalDuration(next);
  if (!clips.length) return next;
  next.subtitles = t.subtitles.flatMap((s) => mapSpan(t, next, s) ?? []);
  // Selbst geschriebene Texte gehen nie verloren, auch wenn ihre Stelle herausgeschnitten wurde
  next.texts = t.texts.map((x) => {
    const moved = mapSpan(t, next, x);
    if (moved) return moved;
    const start = clamp(x.start, 0, Math.max(0, total - 1));
    return { ...x, start: round(start), end: round(Math.min(total, start + x.end - x.start)) };
  });
  next.broll = t.broll.flatMap((b) => {
    const moved = mapSpan(t, next, b);
    return moved ? { ...moved, end: round(Math.min(moved.end, moved.start + b.duration - b.from)) } : [];
  });
  next.audio = t.audio.map((a) => (a.at > total - 0.1 ? { ...a, at: Math.max(0, round(total - 1)) } : a));
  return next;
}

export function addClip(t: Timeline, clip: NewClip): Timeline {
  const added = clipSchema.parse({ ...clip, src: clip.id, start: 0, end: round(clip.duration) });
  return { ...t, clips: [...t.clips, added] };
}

export function removeClip(t: Timeline, id: string): Timeline {
  return withClips(
    t,
    t.clips.filter((c) => c.id !== id),
  );
}

export function moveClip(t: Timeline, id: string, delta: -1 | 1): Timeline {
  const i = t.clips.findIndex((c) => c.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= t.clips.length) return t;
  const clips = [...t.clips];
  [clips[i], clips[j]] = [clips[j] as Clip, clips[i] as Clip];
  return withClips(t, clips);
}

/** Tempo, Lautstärke, Ausschnitt oder Filter eines Clips. */
export function updateClip(t: Timeline, id: string, patch: Partial<Omit<Clip, 'id' | 'src'>>): Timeline {
  const clips = t.clips.map((c) => (c.id === id ? { ...c, ...patch } : c));
  // Nur das Tempo verschiebt Texte und Untertitel
  return patch.speed === undefined ? { ...t, clips } : withClips(t, clips);
}

/** Setzt Start oder Ende eines Clips, immer innerhalb der Quelle und mit Mindestlänge. */
export function trimClip(t: Timeline, id: string, edge: 'start' | 'end', value: number): Timeline {
  const min = (c: Clip) => MIN_CLIP * c.speed;
  return withClips(
    t,
    t.clips.map((c) => {
      if (c.id !== id) return c;
      if (edge === 'start') return { ...c, start: round(Math.min(Math.max(0, value), c.end - min(c))) };
      return { ...c, end: round(Math.max(Math.min(c.duration, value), c.start + min(c))) };
    }),
  );
}

/** Lässt sich an dieser Stelle teilen? Beide Hälften müssen lang genug bleiben. */
export function canSplit(t: Timeline, time: number): boolean {
  const at = locate(t, time);
  const c = at && t.clips[at.index];
  return !!c && at.sourceTime - c.start >= MIN_CLIP * c.speed && c.end - at.sourceTime >= MIN_CLIP * c.speed;
}

/** Teilt den Clip unter dem Abspielkopf; die zweite Hälfte bekommt `newId`. */
export function splitAt(t: Timeline, time: number, newId: string): Timeline {
  const at = locate(t, time);
  if (!at || !canSplit(t, time)) return t;
  const cut = round(at.sourceTime);
  return withClips(
    t,
    t.clips.flatMap((c, i) =>
      i === at.index
        ? [
            { ...c, end: cut },
            { ...c, id: newId, src: sourceOf(c), start: cut },
          ]
        : [c],
    ),
  );
}

export function duplicateClip(t: Timeline, id: string, newId: string): Timeline {
  return withClips(
    t,
    t.clips.flatMap((c) => (c.id === id ? [c, { ...c, id: newId, src: sourceOf(c) }] : [c])),
  );
}

/** Behält nur die genannten Abschnitte des fertigen Videos (z. B. alles außer den Sprechpausen). */
export function keepRanges(t: Timeline, ranges: { start: number; end: number }[], newId: () => string): Timeline {
  const clips = t.clips.flatMap((c, i) => {
    const offset = clipOffset(t, i);
    const len = clipLength(c);
    const parts = ranges
      .map((r) => ({ from: Math.max(0, r.start - offset), to: Math.min(len, r.end - offset) }))
      .filter((r) => r.to - r.from >= 0.15);
    return parts.map((r, n) => ({
      ...c,
      id: n === 0 ? c.id : newId(),
      src: sourceOf(c),
      start: round(c.start + r.from * c.speed),
      end: round(c.start + r.to * c.speed),
    }));
  });
  return clips.length ? withClips(t, clips) : t;
}

export function subtitleAt(subs: Subtitle[], time: number): Subtitle | undefined {
  return subs.find((s) => time >= s.start && time < s.end && s.text.trim());
}

export function updateSubtitle(t: Timeline, index: number, patch: Partial<Subtitle>): Timeline {
  return { ...t, subtitles: t.subtitles.map((s, i) => (i === index ? { ...s, ...patch } : s)) };
}

/** Neue Untertitelzeile an der Stelle `time`, höchstens bis zur nächsten Zeile. */
export function addSubtitle(t: Timeline, time: number): { timeline: Timeline; index: number } {
  const total = totalDuration(t);
  const inside = t.subtitles.find((s) => time >= s.start && time < s.end);
  const start = clamp(inside ? inside.end : time, 0, Math.max(0, total - 0.5));
  const next = t.subtitles.find((s) => s.start > start);
  const line = { start: round(start), end: round(Math.min(start + 2, next?.start ?? total, total)), text: '' };
  const subtitles = [...t.subtitles, line].sort((a, b) => a.start - b.start);
  return { timeline: { ...t, subtitles, subtitlesEnabled: true }, index: subtitles.indexOf(line) };
}

export function removeSubtitle(t: Timeline, index: number): Timeline {
  return { ...t, subtitles: t.subtitles.filter((_, i) => i !== index) };
}

export function addText(t: Timeline, id: string, time: number): Timeline {
  const total = totalDuration(t);
  const start = clamp(time, 0, Math.max(0, total - 1));
  const item = textSchema.parse({ id, text: '', start: round(start), end: round(Math.min(total, start + 3)) });
  return { ...t, texts: [...t.texts, item] };
}

export function updateText(t: Timeline, id: string, patch: Partial<Omit<TextItem, 'id'>>): Timeline {
  return { ...t, texts: t.texts.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
}

export function removeText(t: Timeline, id: string): Timeline {
  return { ...t, texts: t.texts.filter((x) => x.id !== id) };
}

const MIN_BLOCK = 0.3;
/** Verschiebt einen Block oder eine seiner Kanten, immer innerhalb des Videos. */
export function shiftSpan<T extends { start: number; end: number }>(
  span: T,
  part: 'start' | 'end' | 'move',
  by: number,
  total: number,
): T {
  if (part === 'start') return { ...span, start: round(clamp(span.start + by, 0, span.end - MIN_BLOCK)) };
  if (part === 'end') return { ...span, end: round(clamp(span.end + by, span.start + MIN_BLOCK, total)) };
  const len = span.end - span.start;
  const start = clamp(span.start + by, 0, Math.max(0, total - len));
  return { ...span, start: round(start), end: round(start + len) };
}

/** Musik gibt es einmal (neue ersetzt alte), Sprachaufnahmen und Soundeffekte beliebig oft. */
export function addAudio(t: Timeline, item: Omit<AudioItem, 'volume' | 'at' | 'duck'> & { at?: number }): Timeline {
  const added = audioSchema.parse({ volume: item.kind === 'music' ? 0.25 : item.kind === 'sfx' ? 0.7 : 1, ...item });
  const rest = item.kind === 'music' ? t.audio.filter((a) => a.kind !== 'music') : t.audio;
  return { ...t, audio: [...rest, added] };
}

export function updateAudio(t: Timeline, id: string, patch: Partial<Omit<AudioItem, 'id'>>): Timeline {
  return { ...t, audio: t.audio.map((a) => (a.id === id ? { ...a, ...patch } : a)) };
}

export function removeAudio(t: Timeline, id: string): Timeline {
  return { ...t, audio: t.audio.filter((a) => a.id !== id) };
}

export const BROLL_LENGTH = 2.5;

/** Setzt B-Roll ab `start`; sie ersetzt, was an dieser Stelle schon liegt. */
export function addBroll(t: Timeline, item: BrollSource & { id: string; credit?: string }, time: number): Timeline {
  const total = totalDuration(t);
  const length = Math.min(BROLL_LENGTH, item.duration, total);
  const start = round(clamp(time, 0, Math.max(0, total - length)));
  const added = brollSchema.parse({ ...item, start, end: round(start + length) });
  const rest = t.broll.filter((b) => b.end <= added.start || b.start >= added.end);
  return { ...t, broll: [...rest, added].sort((a, b) => a.start - b.start) };
}

/** Verschiebt oder kürzt B-Roll, ohne über das Ende ihrer Datei hinauszugehen. */
export function shiftBroll(t: Timeline, id: string, part: 'start' | 'end' | 'move', by: number): Timeline {
  const total = totalDuration(t);
  return {
    ...t,
    broll: t.broll.map((b) => {
      if (b.id !== id) return b;
      const next = { ...shiftSpan(b, part, by, total), auto: false };
      return { ...next, end: round(Math.min(next.end, next.start + b.duration - b.from)) };
    }),
  };
}

export function removeBroll(t: Timeline, id: string): Timeline {
  return { ...t, broll: t.broll.filter((b) => b.id !== id) };
}

export function brollAt(t: Pick<Timeline, 'broll'>, time: number): Broll | undefined {
  return t.broll.find((b) => time >= b.start && time < b.end);
}

/** Hörbare Länge einer Tonspur: bis zu ihrem Ende oder bis zum Ende des Videos. */
export function audioLength(t: Timeline, a: AudioItem): number {
  return Math.max(0, Math.min(a.duration - (a.from ?? 0), totalDuration(t) - a.at));
}

/** Alle Dateien, die das Projekt zum Abspielen und Erstellen braucht. */
export function sourcesOf(t: Timeline): { id: string; name: string; size: number }[] {
  const all = [
    ...t.clips.map((c) => ({ id: sourceOf(c), name: c.name, size: c.size })),
    ...t.audio.map((a) => ({ id: audioSourceOf(a), name: a.name, size: a.size })),
    ...[...t.broll, ...t.brollPool].map((b) => ({ id: b.src, name: b.name, size: b.size })),
  ];
  return [...new Map(all.map((x) => [x.id, { id: x.id, name: x.name, size: x.size }])).values()];
}

export type TimelineProblem = 'no_clips' | 'too_long';

export function validateTimeline(t: Timeline): TimelineProblem | null {
  if (!t.clips.length) return 'no_clips';
  if (totalDuration(t) > MAX_DURATION) return 'too_long';
  return null;
}

/** Bricht Text für den Untertitel in Zeilen um (Messfunktion wird übergeben → testbar). */
export function wrapLines(text: string, maxWidth: number, measure: (s: string) => number, maxLines = 3): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (measure(candidate) <= maxWidth || !line) line = candidate;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]} …`;
  return kept;
}

export function formatSeconds(s: number): string {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`;
}
