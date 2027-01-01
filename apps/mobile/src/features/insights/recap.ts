/** Wochenrückblick und beste Uhrzeit ohne UI (D-119). */
import type { Day, Tile, Video } from './model';

const DAY = 86_400_000;
const isoDay = (at: number) => new Date(at).toISOString().slice(0, 10);

/* ---------- Beste Uhrzeit ---------- */

/** Zeitfenster in der Uhrzeit des Geräts; nachts wird nie empfohlen */
const SLOTS = [
  [6, 9],
  [9, 12],
  [12, 15],
  [15, 18],
  [18, 21],
  [21, 24],
] as const;
/** Darunter ist ein Unterschied Zufall */
const MIN_VIDEOS = 8;
const MIN_PER_SIDE = 3;
const MIN_LIFT = 1.2;
/** Jüngere Videos haben ihre Aufrufe noch vor sich */
const SETTLE_MS = 2 * DAY;

export type BestTime = {
  from: number;
  to: number;
  /** Vorschlag zum Einplanen */
  time: string;
  /** Wievielmal so viele Aufrufe wie die übrigen Videos */
  lift: number;
  videos: number;
};

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

type Timed = Pick<Video, 'group_id' | 'platform' | 'published_at' | 'views'>;

/**
 * In welchem Zeitfenster veröffentlichte Videos mehr Aufrufe hatten als die übrigen. Gemessen am Üblichen der
 * jeweiligen Plattform; dasselbe Video auf mehreren Plattformen zählt einmal. null = kein klarer Unterschied.
 */
export function bestTime(videos: Timed[], now = Date.now()): BestTime | null {
  const usable = videos.filter((v) => v.views !== null && Date.parse(v.published_at) <= now - SETTLE_MS);
  const perPlatform = new Map<string, number[]>();
  for (const v of usable) perPlatform.set(v.platform, [...(perPlatform.get(v.platform) ?? []), v.views as number]);
  const usual = new Map([...perPlatform].map(([p, values]) => [p, median(values)]));

  const groups = new Map<string, { at: string; ratios: number[] }>();
  for (const v of usable) {
    const base = usual.get(v.platform);
    if (!base) continue;
    const group = groups.get(v.group_id) ?? { at: v.published_at, ratios: [] };
    if (v.published_at < group.at) group.at = v.published_at;
    group.ratios.push((v.views as number) / base);
    groups.set(v.group_id, group);
  }
  if (groups.size < MIN_VIDEOS) return null;

  const scored = [...groups.values()].map((g) => ({
    hour: new Date(g.at).getHours(),
    score: g.ratios.reduce((a, b) => a + b, 0) / g.ratios.length,
  }));
  let best: BestTime | null = null;
  for (const [from, to] of SLOTS) {
    const inside = scored.filter((s) => s.hour >= from && s.hour < to);
    const rest = scored.filter((s) => s.hour < from || s.hour >= to);
    if (inside.length < MIN_PER_SIDE || rest.length < MIN_PER_SIDE) continue;
    const base = median(rest.map((s) => s.score));
    const lift = base ? median(inside.map((s) => s.score)) / base : 0;
    if (lift >= MIN_LIFT && lift > (best?.lift ?? 0))
      best = { from, to, time: `${String(from + 1).padStart(2, '0')}:00`, lift, videos: groups.size };
  }
  return best;
}

/* ---------- Wochenrückblick ---------- */

export type Week = {
  published: number;
  publishedBefore: number;
  /** Neu dazugekommene Aufrufe; null = für die Woche fehlen Tageszahlen */
  views: number | null;
  viewsBefore: number | null;
  top: { tileId: string; title: string; views: number } | null;
};

/** So alt darf der Vergleichsstand vor Beginn einer Woche höchstens sein */
const MAX_GAP_DAYS = 3;

/**
 * Zuwachs eines Videos zwischen zwei Tagen (beide einschließlich). Die Plattformen nennen nur Gesamtzahlen, also
 * zählt der Unterschied zum letzten Stand davor. Ohne solchen Stand gilt er nur für gerade erst veröffentlichte.
 */
function gain(publishedAt: string, days: Day[], start: string, end: string): number | null {
  const last = days.filter((d) => d.day >= start && d.day <= end).at(-1);
  if (!last) return null;
  const before = days.filter((d) => d.day < start).at(-1);
  const oldest = isoDay(Date.parse(start) - MAX_GAP_DAYS * DAY);
  if (before && before.day >= oldest) return Math.max(0, last.views - before.views);
  return publishedAt.slice(0, 10) >= isoDay(Date.parse(start) - DAY) ? last.views : null;
}

const total = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) : null);

/** Die letzten sieben Tage gegen die sieben davor. */
export function weekRecap(tiles: Tile[], days: Day[], now = Date.now()): Week {
  const today = Date.parse(isoDay(now));
  const window = (weeksAgo: number) => [isoDay(today - (weeksAgo * 7 + 6) * DAY), isoDay(today - weeksAgo * 7 * DAY)];
  const [start = '', end = ''] = window(0);
  const [startBefore = '', endBefore = ''] = window(1);

  const byVideo = new Map<string, Day[]>();
  for (const d of [...days].sort((a, b) => a.day.localeCompare(b.day)))
    byVideo.set(d.video_id, [...(byVideo.get(d.video_id) ?? []), d]);

  const gains = (from: string, to: string) =>
    tiles.map((tile) => ({
      tile,
      views: total(
        tile.entries.flatMap((e) =>
          e.video ? (gain(e.video.published_at, byVideo.get(e.video.id) ?? [], from, to) ?? []) : [],
        ),
      ),
    }));
  const current = gains(start, end);
  const published = (from: string, to: string) =>
    tiles.filter((t) => {
      const day = t.at.slice(0, 10);
      return day >= from && day <= to && t.entries.some((e) => e.status === 'published');
    }).length;
  const top = current.reduce<{ tile: Tile; views: number } | null>(
    (best, x) => (x.views && x.views > (best?.views ?? 0) ? { tile: x.tile, views: x.views } : best),
    null,
  );
  const sumOf = (list: { views: number | null }[]) => total(list.flatMap((x) => x.views ?? []));

  return {
    published: published(start, end),
    publishedBefore: published(startBefore, endBefore),
    views: sumOf(current),
    viewsBefore: sumOf(gains(startBefore, endBefore)),
    top: top ? { tileId: top.tile.id, title: top.tile.title, views: top.views } : null,
  };
}
