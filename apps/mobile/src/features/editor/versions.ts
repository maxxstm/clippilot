/**
 * Eigene Fassung je Plattform (D-146): aus einem Schnitt und wenigen Abweichungen entsteht der fertige Schnitt
 * einer Plattform. Reine Rechnung ohne Browser, Vorschau und Export nutzen dasselbe Ergebnis.
 */
import { OUT_H } from './compose';
import {
  audioLength,
  clipLength,
  clipOffset,
  sourceOf,
  audioSourceOf,
  totalDuration,
  VERSION_PLATFORMS,
  versionSchema,
  type Range,
  type Timeline,
  type Version,
  type VersionPlatform,
  type Versions,
} from './timeline';

const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Ränder, auf denen Knöpfe und Beschreibung liegen (1080 × 1920). Richtwerte, die Plattformen nennen keine festen. */
const EDGES: Record<VersionPlatform, { top: number; bottom: number }> = {
  instagram: { top: 220, bottom: 330 },
  tiktok: { top: 120, bottom: 370 },
  youtube: { top: 140, bottom: 360 },
};
const HOOK_SIZE = 92;
const HOOK_SECONDS = 3;
/** Ein längerer Vorgriff wirkt wie ein Fehler im Schnitt */
export const MAX_OPENING = 5;
/** Kürzer wird eine Fassung nicht, sonst bleibt vom Video nichts übrig */
export const MIN_SECONDS = 8;
/** TikTok zahlt nur für Videos über einer Minute */
export const TIKTOK_PAID_FROM = 60;

const overlap = (a: Range, b: Range): Range | null => {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  return end - start < 0.05 ? null : { start, end };
};

/** Spielt die genannten Abschnitte des Schnitts in dieser Reihenfolge; ein Abschnitt darf mehrfach vorkommen. */
export function playRanges(t: Timeline, ranges: Range[]): Timeline {
  const next: Timeline = { ...t, clips: [], subtitles: [], texts: [], broll: [], audio: [] };
  ranges.forEach((range, n) => {
    const base = totalDuration(next);
    t.clips.forEach((c, i) => {
      const offset = clipOffset(t, i);
      const part = overlap(range, { start: offset, end: offset + clipLength(c) });
      if (!part) return;
      next.clips.push({
        ...c,
        id: `${c.id}~${n}`,
        src: sourceOf(c),
        start: round(c.start + (part.start - offset) * c.speed),
        end: round(c.start + (part.end - offset) * c.speed),
      });
    });
    const place = (span: Range) => {
      const part = overlap(range, span);
      return (
        part && {
          start: round(base + part.start - range.start),
          end: round(base + part.end - range.start),
          skipped: part.start - span.start,
        }
      );
    };
    for (const s of t.subtitles) {
      const at = place(s);
      if (at) next.subtitles.push({ ...s, start: at.start, end: at.end });
    }
    for (const x of t.texts) {
      const at = place(x);
      if (at) next.texts.push({ ...x, id: `${x.id}~${n}`, start: at.start, end: at.end });
    }
    for (const b of t.broll) {
      const at = place(b);
      if (at)
        next.broll.push({ ...b, id: `${b.id}~${n}`, start: at.start, end: at.end, from: round(b.from + at.skipped) });
    }
    // Aufnahmen gehören zu ihrer Stelle im Bild und werden mitgeschnitten
    for (const a of t.audio) {
      if (a.kind === 'music') continue;
      const at = place({ start: a.at, end: a.at + audioLength(t, a) });
      if (!at) continue;
      const from = round((a.from ?? 0) + at.skipped);
      next.audio.push({
        ...a,
        id: `${a.id}~${n}`,
        src: audioSourceOf(a),
        at: at.start,
        from,
        duration: round(from + at.end - at.start),
      });
    }
  });
  // Musik läuft unter den Schnitten durch
  const total = totalDuration(next);
  next.audio.push(...t.audio.filter((a) => a.kind === 'music').map((a) => ({ ...a, at: a.at > total - 1 ? 0 : a.at })));
  return next;
}

const lengthOf = (ranges: Range[]) => ranges.reduce((sum, r) => sum + r.end - r.start, 0);

/** Der vollständige Schnitt einer Plattform. */
export function buildVersion(t: Timeline, platform: VersionPlatform, v: Version): Timeline {
  const total = totalDuration(t);
  const fits = !v.stale;
  const body = fits && v.shorten && v.keep.length ? v.keep : [{ start: 0, end: total }];
  const opening = fits && v.useOpening ? v.opening : null;
  const plain = body.length === 1 && lengthOf(body) >= total && !opening;
  let next: Timeline = plain ? t : playRanges(t, opening ? [opening, ...body] : body);
  const { top, bottom } = EDGES[platform];
  const inside = (y: number, size: number) => round(clamp(y, (top + size) / OUT_H, (OUT_H - bottom - size) / OUT_H));
  const hook = v.hook.trim();
  const startsAt = opening ? opening.end - opening.start : 0;
  const texts = next.texts
    // Der eigene Einstieg ersetzt Text, der sonst gleichzeitig am Anfang stünde
    .filter((x) => !hook || (x.start >= startsAt && x.start - startsAt >= 0.5))
    .map((x) => ({ ...x, y: inside(x.y, x.size) }));
  if (hook) {
    const end = round(Math.min(HOOK_SECONDS, totalDuration(next)));
    const y = inside((top + 190) / OUT_H, HOOK_SIZE);
    texts.push({ id: 'version-hook', text: hook, start: 0, end, x: 0.5, y, size: HOOK_SIZE, style: 'box' });
  }
  next = { ...next, texts, captionY: inside(next.captionY, 130), versions: undefined };
  return next;
}

export const activeVersions = (t: Timeline): VersionPlatform[] => VERSION_PLATFORMS.filter((p) => t.versions?.[p]?.on);

/** Ein Test braucht zwei verschiedene Einstiege. */
export const hasHookTest = (v: Version | undefined): boolean =>
  !!v?.on && !!v.test?.on && !!v.test.hook.trim() && v.test.hook.trim() !== v.hook.trim();

/** Die Fassung mit dem zweiten Einstieg, sonst unverändert. */
export const secondHook = (v: Version): Version => ({ ...v, hook: v.test?.hook ?? v.hook });

/** `test` = zweiter Einstieg des Hook-Tests, gehört immer zu Instagram */
export type Output = { platforms: VersionPlatform[]; test?: boolean; timeline: Timeline };

/** Was erstellt werden muss; gleiche Fassungen nur einmal. Ohne Fassungen der Schnitt selbst. */
export function outputsOf(t: Timeline): Output[] {
  const outputs = new Map<string, Output>();
  for (const platform of activeVersions(t)) {
    const timeline = buildVersion(t, platform, t.versions?.[platform] as Version);
    const key = JSON.stringify(timeline);
    const same = outputs.get(key);
    if (same) same.platforms.push(platform);
    else outputs.set(key, { platforms: [platform], timeline });
  }
  const all: Output[] = outputs.size ? [...outputs.values()] : [{ platforms: [], timeline: t }];
  const instagram = t.versions?.instagram;
  if (instagram && hasHookTest(instagram))
    all.push({ platforms: [], test: true, timeline: buildVersion(t, 'instagram', secondHook(instagram)) });
  return all;
}

/** Fertige Dateien an den Fassungen vermerken; alte Verweise verschwinden. */
export function withPaths(
  t: Timeline,
  done: { platforms: VersionPlatform[]; test?: boolean; path: string; seconds: number }[],
): Timeline {
  if (!t.versions) return t;
  const versions: Versions = {};
  for (const p of VERSION_PLATFORMS) {
    const v = t.versions[p];
    if (!v) continue;
    const made = done.find((d) => d.platforms.includes(p));
    const second = p === 'instagram' ? done.find((d) => d.test) : undefined;
    versions[p] = {
      ...v,
      path: made?.path,
      seconds: made?.seconds,
      ...(v.test ? { test: { ...v.test, path: second?.path, seconds: second?.seconds } } : {}),
    };
  }
  return { ...t, versions };
}

/** Alle fertigen Dateien der Fassungen. */
export const versionPaths = (t: Timeline): string[] => [
  ...new Set(
    VERSION_PLATFORMS.flatMap((p) =>
      [t.versions?.[p]?.path, t.versions?.[p]?.test?.path].filter((x) => x !== undefined),
    ),
  ),
];

/** Nach einer Änderung am Schnitt zeigen gemerkte Stellen ins Leere, Hook und Caption bleiben gültig. */
export function keepVersions(before: Timeline, after: Timeline): Timeline {
  if (!after.versions || before.clips === after.clips) return after;
  const shape = (t: Timeline) => t.clips.map((c) => `${c.id}:${c.start}:${c.end}:${c.speed}`).join();
  if (shape(before) === shape(after)) return after;
  const versions: Versions = {};
  for (const p of VERSION_PLATFORMS) {
    const v = after.versions[p];
    if (v) versions[p] = { ...v, stale: v.stale || !!v.opening || v.keep.length > 0 };
  }
  return { ...after, versions };
}

/** Verwirft Stellen, die nicht mehr zum Schnitt passen. */
export function withoutStale(versions: Versions): Versions {
  const next: Versions = {};
  for (const p of VERSION_PLATFORMS) {
    const v = versions[p];
    if (v) next[p] = v.stale ? { ...v, stale: false, opening: null, keep: [] } : v;
  }
  return next;
}

/** Vorschlag der KI: Zeilennummern der Untertitel statt Sekunden, damit nie mitten im Wort geschnitten wird. */
export type Proposal = {
  hook: string;
  hookB?: string;
  opening: { from: number; to: number } | null;
  drop: number[];
  caption: string;
};

export function fromProposal(t: Timeline, p: Proposal): Version {
  const lines = t.subtitles;
  const total = totalDuration(t);
  const first = p.opening && lines[p.opening.from];
  const last = p.opening && lines[p.opening.to];
  const opening = first && last && first.start >= 1 ? { start: first.start, end: last.end } : null;
  const length = opening ? opening.end - opening.start : 0;
  const keep = keepWithout(t, new Set(p.drop));
  return versionSchema.parse({
    hook: p.hook.slice(0, 120),
    opening: length >= 0.6 && length <= MAX_OPENING ? opening : null,
    keep: lengthOf(keep) >= MIN_SECONDS && lengthOf(keep) < total - 0.5 ? keep : [],
    caption: p.caption.slice(0, 2200),
    ...(p.hookB ? { test: { on: false, hook: p.hookB.slice(0, 120) } } : {}),
  });
}

/** Der Schnitt ohne die genannten Untertitelzeilen; eine Zeile reicht bis zum Beginn der nächsten. */
function keepWithout(t: Timeline, drop: Set<number>): Range[] {
  const total = totalDuration(t);
  const keep: Range[] = [];
  let from = 0;
  t.subtitles.forEach((line, i) => {
    if (!drop.has(i)) return;
    if (line.start - from >= 0.3) keep.push({ start: round(from), end: round(line.start) });
    from = Math.max(from, t.subtitles[i + 1]?.start ?? line.end);
  });
  if (total - from >= 0.3) keep.push({ start: round(from), end: round(total) });
  return keep;
}

/** Ohne KI: überall derselbe Einstieg, den der Nutzer selbst anpasst. */
export function plainVersion(hook: string): Version {
  return versionSchema.parse({ hook: hook.trim().slice(0, 120) });
}
