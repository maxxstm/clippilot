import type { Tables } from '@/lib/database.types';

export type Trend = Tables<'trend_reels'>;

export type TopicReel = {
  url: string;
  platform: string;
  creator_handle: string | null;
  title: string | null;
  view_count: number | null;
  like_count: number | null;
  comment_count: number | null;
  share_count: number | null;
  /** Nur im Demo-Modus; echte Reels zeigt der Player der Plattform (D-097) */
  video_url?: string | null;
  thumbnail_url?: string | null;
};
export type TopicCreator = { handle: string; posts: number; views: number | null };
export type Topic = Omit<Tables<'trend_topics'>, 'reels' | 'creators'> & {
  reels: TopicReel[];
  creators: TopicCreator[];
};

export function toTopic(row: Tables<'trend_topics'>): Topic {
  const list = <T>(value: unknown) => (Array.isArray(value) ? (value as T[]) : []);
  return { ...row, reels: list<TopicReel>(row.reels), creators: list<TopicCreator>(row.creators) };
}

/** Antworten der Function research-trends, zu denen es einen eigenen Hinweis gibt. */
export const RESEARCH_HINTS = [
  'not_connected',
  'budget',
  'limit',
  'invalid_key',
  'no_credit',
  'no_tags',
  'exhausted',
  'failed',
  'empty',
  'running',
] as const;
export type ResearchHint = (typeof RESEARCH_HINTS)[number];

export function toResearchHint(status: string | undefined): ResearchHint | null {
  return (RESEARCH_HINTS as readonly (string | undefined)[]).includes(status) ? (status as ResearchHint) : null;
}

function ranked(values: string[], limit: number): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Hashtags, die in mehreren viralen Reels vorkommen; ein einzelnes Reel macht noch keinen Trend. */
export function topHashtags(trends: Pick<Trend, 'hashtags'>[], limit = 12): string[] {
  const all = ranked(
    trends.flatMap((t) => t.hashtags),
    limit,
  );
  const shared = all.filter((x) => x.count > 1);
  return (shared.length >= 3 ? shared : all).map((x) => `#${x.value}`);
}

export function topSounds(trends: Pick<Trend, 'sound'>[], limit = 5): { value: string; count: number }[] {
  return ranked(
    trends.flatMap((t) => (t.sound ? [t.sound] : [])),
    limit,
  );
}

/** Eingabefeld „ki tools, coding" → höchstens drei saubere Suchbegriffe. */
export function parseTags(value: string): string[] {
  const tags = value
    .split(/[,\n#]+/)
    .map((t) =>
      t
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_ ]/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40),
    )
    .filter((t) => t.length >= 2);
  return [...new Set(tags)].slice(0, 3);
}

export type TrendSort = 'new' | 'views' | 'likes';

/** „Neu“ ist die Reihenfolge vom Server; sonst nach Zahl, Unbekanntes ans Ende. */
export function sortTrends<T extends Pick<Trend, 'view_count' | 'like_count'>>(trends: T[], sort: TrendSort): T[] {
  if (sort === 'new') return trends;
  const key = sort === 'views' ? 'view_count' : 'like_count';
  return [...trends].sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1));
}

export type CreatorStat = { handle: string; reels: number; bestViews: number | null };

type CreatorTrend = Pick<Trend, 'creator_handle' | 'view_count'>;

/** Was die Trend-Suche je Creator gefunden hat, die stärksten zuerst. Schlüssel: Name in Kleinbuchstaben. */
export function creatorStats(trends: CreatorTrend[]): Map<string, CreatorStat> {
  const stats = new Map<string, CreatorStat>();
  for (const trend of trends) {
    if (!trend.creator_handle) continue;
    const key = trend.creator_handle.toLowerCase();
    const old = stats.get(key) ?? { handle: trend.creator_handle, reels: 0, bestViews: null };
    const best = Math.max(old.bestViews ?? -1, trend.view_count ?? -1);
    stats.set(key, { ...old, reels: old.reels + 1, bestViews: best < 0 ? null : best });
  }
  return new Map([...stats].sort(([, a], [, b]) => (b.bestViews ?? 0) - (a.bestViews ?? 0)));
}

/** Creator-Name aus einem gespeicherten Profil-Link; Reel-Links haben keinen. */
export function profileHandle(url: string): string | null {
  const handle = url.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.-]{1,30})\/?$/i)?.[1];
  return handle && !['reel', 'reels', 'p'].includes(handle.toLowerCase()) ? handle : null;
}

export const MAX_SUGGESTIONS = 10;

/**
 * Creator, die noch kein Vorbild sind: zuerst die mit starken Reels, dann aufgefüllt mit weiteren
 * aus den Themen der Suche.
 */
export function suggestedCreators(
  trends: CreatorTrend[],
  savedUrls: string[],
  topics: Pick<Topic, 'creators'>[] = [],
  limit = MAX_SUGGESTIONS,
): CreatorStat[] {
  const all = creatorStats(trends);
  const more = new Map<string, CreatorStat>();
  for (const c of topics.flatMap((t) => t.creators)) {
    const key = c.handle.toLowerCase();
    if (all.has(key)) continue;
    const old = more.get(key);
    more.set(key, {
      handle: c.handle,
      reels: (old?.reels ?? 0) + c.posts,
      bestViews: c.views == null ? (old?.bestViews ?? null) : Math.max(c.views, old?.bestViews ?? 0),
    });
  }
  const saved = new Set(savedUrls.map((u) => profileHandle(u)?.toLowerCase()));
  return [...all, ...[...more].sort(([, a], [, b]) => (b.bestViews ?? 0) - (a.bestViews ?? 0))]
    .filter(([key]) => !saved.has(key) && /^[\w.-]{1,30}$/.test(key))
    .map(([, stat]) => stat)
    .slice(0, limit);
}
