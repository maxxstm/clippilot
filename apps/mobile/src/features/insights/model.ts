/** Insights ohne UI (D-078): aus Beiträgen und Plattform-Zahlen wird eine Kachel pro Video. */

export const METRICS = ['likes', 'comments', 'shares', 'saves', 'reach', 'avg_watch_ms'] as const;
export type Metric = (typeof METRICS)[number];

export type Video = {
  id: string;
  post_id: string | null;
  group_id: string;
  social_account_id: string;
  platform: string;
  title: string;
  caption: string;
  permalink: string | null;
  cover_url: string | null;
  published_at: string;
  synced_at: string;
  views: number | null;
  /** Anteil in Prozent, der in den ersten 3 Sekunden weiterwischt */
  skip_rate?: number | null;
  trial?: boolean;
} & Record<Metric, number | null>;
export type InsightPost = {
  id: string;
  project_id: string | null;
  social_account_id: string | null;
  platform: string;
  status: string;
  caption: string;
  permalink: string | null;
  published_at: string | null;
  created_at: string;
  error: string | null;
  /** Einstieg eines Hook-Tests (D-148) */
  variant?: string | null;
  hook?: string | null;
  projects: { title: string; cover: string | null } | null;
};
export type Account = {
  id: string;
  platform: string;
  display_name: string | null;
  status: string;
  insights_error: string | null;
};
export type Day = { video_id: string; day: string; views: number };

export type EntryStatus = 'published' | 'processing' | 'inbox' | 'failed';
/** Warum es (noch) keine Aufrufe gibt */
export type Missing = 'unsupported' | 'connect' | 'expired' | 'permission' | 'pending';
export type Entry = {
  key: string;
  platform: string;
  account: string | null;
  status: EntryStatus;
  at: string;
  permalink: string | null;
  error: string | null;
  video: Video | null;
  views: number | null;
  variant?: string | null;
  missing: Missing | null;
};
export type Tile = {
  id: string;
  projectId: string | null;
  title: string;
  cover: string | null;
  /** Erste Veröffentlichung */
  at: string;
  /** Sortiert nach Aufrufen */
  entries: Entry[];
  views: number | null;
};

const WITH_NUMBERS = ['instagram', 'tiktok', 'youtube'];
const STATUS: Record<string, EntryStatus> = {
  published: 'published',
  scheduled: 'processing',
  draft: 'inbox',
  failed: 'failed',
};

/** Summe der bekannten Werte; null, wenn keiner bekannt ist. Unbekannt ist nicht 0. */
export function sum(values: (number | null)[]): number | null {
  const known = values.filter((v) => v !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

const firstLine = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#')) ?? '';

function missingFor(platform: string, accountId: string | null, accounts: Account[], video: Video | null) {
  if (!WITH_NUMBERS.includes(platform)) return 'unsupported';
  const own = accounts.filter((a) => a.platform === platform);
  const candidates = accountId ? own.filter((a) => a.id === accountId) : own;
  if (!candidates.length) return 'connect';
  if (candidates.every((a) => a.status !== 'connected')) return 'expired';
  if (candidates.some((a) => a.insights_error === 'missing_permission')) return 'permission';
  return video ? null : 'pending';
}

export function buildTiles(videos: Video[], posts: InsightPost[], accounts: Account[]): Tile[] {
  const nameOf = new Map(accounts.map((a) => [a.id, a.display_name]));
  const videoOfPost = new Map(videos.flatMap((v) => (v.post_id ? [[v.post_id, v] as const] : [])));
  const postById = new Map(posts.map((p) => [p.id, p]));
  const groups = new Map<string, { videos: Video[]; posts: InsightPost[] }>();
  const group = (id: string) => {
    const g = groups.get(id) ?? { videos: [], posts: [] };
    groups.set(id, g);
    return g;
  };
  for (const v of videos) group(v.group_id).videos.push(v);
  for (const p of posts) {
    // Geplantes steht im Planer
    if (!STATUS[p.status]) continue;
    group(videoOfPost.get(p.id)?.group_id ?? p.project_id ?? p.id).posts.push(p);
  }

  const tiles = [...groups].map(([id, g]): Tile => {
    const entries = g.videos.map((v): Entry => ({
      key: v.id,
      platform: v.platform,
      account: nameOf.get(v.social_account_id) ?? null,
      status: 'published',
      at: v.published_at,
      permalink: v.permalink,
      error: null,
      video: v,
      views: v.views,
      variant: postById.get(v.post_id ?? '')?.variant ?? null,
      missing: v.views === null ? (missingFor(v.platform, v.social_account_id, accounts, v) ?? 'pending') : null,
    }));
    // Beiträge ohne Zahlen, je Plattform und Konto nur der letzte Stand
    const rest = g.posts.filter((p) => !videoOfPost.has(p.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
    for (const p of rest) {
      const same = (accountId: string | null) =>
        !p.social_account_id || !accountId || accountId === p.social_account_id;
      const newer = rest.slice(0, rest.indexOf(p));
      // Beim Hook-Test laufen zwei Beiträge auf demselben Konto
      const variant = p.variant ?? null;
      const other = (id: string | null) => variant !== null && (postById.get(id ?? '')?.variant ?? null) !== variant;
      if (g.videos.some((v) => v.platform === p.platform && same(v.social_account_id) && !other(v.post_id))) continue;
      if (newer.some((n) => n.platform === p.platform && same(n.social_account_id) && !other(n.id))) continue;
      const status = STATUS[p.status] as EntryStatus;
      entries.push({
        key: p.id,
        platform: p.platform,
        account: nameOf.get(p.social_account_id ?? '') ?? null,
        status,
        at: p.published_at ?? p.created_at,
        permalink: p.permalink,
        error: p.error,
        video: null,
        views: null,
        variant: p.variant ?? null,
        missing: status === 'published' ? missingFor(p.platform, p.social_account_id, accounts, null) : null,
      });
    }
    entries.sort((a, b) => (b.views ?? -1) - (a.views ?? -1) || a.platform.localeCompare(b.platform));
    const linked = [...g.posts, ...g.videos.flatMap((v) => postById.get(v.post_id ?? '') ?? [])];
    const project = linked.find((p) => p.projects);
    const texts = [
      project?.projects?.title,
      ...g.videos.map((v) => v.title),
      ...g.videos.map((v) => firstLine(v.caption)),
      ...linked.map((p) => firstLine(p.caption)),
    ];
    return {
      id,
      projectId: project?.project_id ?? null,
      title: texts.find(Boolean) ?? '',
      cover: project?.projects?.cover || g.videos.find((v) => v.cover_url)?.cover_url || null,
      at: entries.map((e) => e.at).sort()[0] ?? '',
      entries,
      views: sum(entries.map((e) => e.views)),
    };
  });
  return tiles.sort((a, b) => b.at.localeCompare(a.at));
}

export type Period = '30' | '90' | 'all';
export function inPeriod(tiles: Tile[], period: Period, now = Date.now()): Tile[] {
  if (period === 'all') return tiles;
  const from = now - Number(period) * 86_400_000;
  return tiles.filter((t) => Date.parse(t.at) >= from);
}

export type AccountTotal = { key: string; platform: string; account: string | null; views: number };
/** Aufrufe je Konto, größtes zuerst. */
export function byAccount(tiles: Tile[]): AccountTotal[] {
  const totals = new Map<string, AccountTotal>();
  for (const { video, platform, account, views } of tiles.flatMap((t) => t.entries)) {
    if (!video || views === null) continue;
    const key = video.social_account_id;
    const old = totals.get(key);
    totals.set(key, { key, platform, account, views: (old?.views ?? 0) + views });
  }
  return [...totals.values()].sort((a, b) => b.views - a.views);
}

const nextDay = (day: string) => new Date(Date.parse(day) + 86_400_000).toISOString().slice(0, 10);

/**
 * Neue Aufrufe pro Tag über alle Plattformen eines Videos. Die Plattformen nennen nur Gesamtzahlen, also zählt der
 * Unterschied zum Vortag. Am ersten Tag gilt das nur, wenn das Video da gerade erst online ging.
 */
export function viewsPerDay(videos: Pick<Video, 'id' | 'published_at'>[], days: Day[], limit = 14) {
  const gains = new Map<string, number>();
  for (const v of videos) {
    const own = days.filter((d) => d.video_id === v.id).sort((a, b) => a.day.localeCompare(b.day));
    let before: Day | null = null;
    for (const d of own) {
      const fresh = !before && nextDay(v.published_at.slice(0, 10)) >= d.day;
      // Plattformen korrigieren Zahlen auch nach unten
      if (before || fresh) gains.set(d.day, (gains.get(d.day) ?? 0) + Math.max(0, d.views - (before?.views ?? 0)));
      before = d;
    }
  }
  const known = [...gains.keys()].sort();
  const last = known.at(-1);
  const out: { day: string; views: number }[] = [];
  for (let day = known[0]; day && last && day <= last; day = nextDay(day))
    out.push({ day, views: gains.get(day) ?? 0 });
  return out.slice(-limit);
}
