import type { Tables } from '@/lib/database.types';

export type Trend = Tables<'trend_reels'>;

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
