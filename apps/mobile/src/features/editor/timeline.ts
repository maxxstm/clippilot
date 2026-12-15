import { z } from 'zod';

/** Max. Videolänge: hält die fertige Datei unter dem 50-MB-Limit des Free-Speichers (D-034). */
export const MAX_DURATION = 90;
export const MIN_CLIP = 0.5;

export const clipSchema = z.object({
  id: z.string(),
  name: z.string(),
  size: z.number().nonnegative(),
  duration: z.number().positive(),
  start: z.number().min(0),
  end: z.number().positive(),
});
export type Clip = z.infer<typeof clipSchema>;

export const subtitleSchema = z.object({ start: z.number().min(0), end: z.number().min(0), text: z.string() });
export type Subtitle = z.infer<typeof subtitleSchema>;

export const timelineSchema = z.object({
  clips: z.array(clipSchema).default([]),
  subtitles: z.array(subtitleSchema).default([]),
  subtitlesEnabled: z.boolean().default(true),
});
export type Timeline = z.infer<typeof timelineSchema>;

export const emptyTimeline = (): Timeline => ({ clips: [], subtitles: [], subtitlesEnabled: true });

/** Liest timeline_json robust (alte/fehlerhafte Daten → leere Timeline). */
export function parseTimeline(value: unknown): Timeline {
  const r = timelineSchema.safeParse(value ?? {});
  return r.success ? r.data : emptyTimeline();
}

const round = (n: number) => Math.round(n * 100) / 100;

export function clipLength(c: Clip): number {
  return Math.max(0, c.end - c.start);
}

export function totalDuration(t: Timeline): number {
  return round(t.clips.reduce((sum, c) => sum + clipLength(c), 0));
}

export function addClip(t: Timeline, clip: Omit<Clip, 'start' | 'end'>): Timeline {
  return { ...t, clips: [...t.clips, { ...clip, start: 0, end: round(clip.duration) }] };
}

export function removeClip(t: Timeline, id: string): Timeline {
  return { ...t, clips: t.clips.filter((c) => c.id !== id) };
}

export function moveClip(t: Timeline, id: string, delta: -1 | 1): Timeline {
  const i = t.clips.findIndex((c) => c.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= t.clips.length) return t;
  const clips = [...t.clips];
  [clips[i], clips[j]] = [clips[j] as Clip, clips[i] as Clip];
  return { ...t, clips };
}

/** Setzt Start oder Ende eines Clips, immer innerhalb der Quelle und mit Mindestlänge. */
export function trimClip(t: Timeline, id: string, edge: 'start' | 'end', value: number): Timeline {
  return {
    ...t,
    clips: t.clips.map((c) => {
      if (c.id !== id) return c;
      if (edge === 'start') return { ...c, start: round(Math.min(Math.max(0, value), c.end - MIN_CLIP)) };
      return { ...c, end: round(Math.max(Math.min(c.duration, value), c.start + MIN_CLIP)) };
    }),
  };
}

/** Welche Quelle und Stelle gehört zu Sekunde `time` des fertigen Videos? */
export function locate(t: Timeline, time: number): { index: number; sourceTime: number } | null {
  let offset = 0;
  for (let index = 0; index < t.clips.length; index++) {
    const c = t.clips[index] as Clip;
    const len = clipLength(c);
    if (time < offset + len || index === t.clips.length - 1) {
      if (time > offset + len) return null;
      return { index, sourceTime: c.start + Math.max(0, time - offset) };
    }
    offset += len;
  }
  return null;
}

export function subtitleAt(subs: Subtitle[], time: number): Subtitle | undefined {
  return subs.find((s) => time >= s.start && time < s.end && s.text.trim());
}

export function updateSubtitle(t: Timeline, index: number, patch: Partial<Subtitle>): Timeline {
  return { ...t, subtitles: t.subtitles.map((s, i) => (i === index ? { ...s, ...patch } : s)) };
}

export function addSubtitle(t: Timeline): Timeline {
  const last = t.subtitles[t.subtitles.length - 1];
  const start = round(Math.min(last ? last.end : 0, Math.max(0, totalDuration(t) - 1)));
  return { ...t, subtitles: [...t.subtitles, { start, end: round(start + 2), text: '' }] };
}

export function removeSubtitle(t: Timeline, index: number): Timeline {
  return { ...t, subtitles: t.subtitles.filter((_, i) => i !== index) };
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
