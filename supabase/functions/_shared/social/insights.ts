/** Insights (D-078): gemeinsames Format der Plattformen und die Zuordnung „dasselbe Video“. Ohne Netz und Datenbank testbar. */

/** null = die Plattform nennt diese Zahl nicht. Niemals 0 dafür einsetzen. */
export type Stats = {
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  avgWatchMs: number | null;
  /** Prozent, die in den ersten 3 Sekunden weiterwischen; nur bei Instagram-Testreels abgefragt (D-148) */
  skipRate: number | null;
};
export type PlatformVideo = Stats & {
  externalId: string;
  title: string;
  caption: string;
  permalink: string | null;
  coverUrl: string | null;
  publishedAt: string;
  /** Testreel: nur Nicht-Follower sehen es */
  trial?: boolean;
};
export const NO_STATS: Stats = {
  views: null,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  reach: null,
  avgWatchMs: null,
  skipRate: null,
};

export function count(value: unknown): number | null {
  const n = typeof value === 'string' && value !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

/** Instagram nennt die Einheit nicht: Werte bis 1 gelten als Anteil, darüber als Prozent. */
export function percent(value: unknown): number | null {
  const n = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round((n <= 1 ? n * 100 : n) * 100) / 100;
}

/** Zwei Texte unter dieser Länge sagen zu wenig, um Videos daran wiederzuerkennen. */
const MIN_TEXT = 12;
/** Gekürzte Texte (YouTube-Titel, TikTok) müssen mindestens so weit übereinstimmen. */
const MIN_PREFIX = 24;
const COMPARE = 80;
/** So weit dürfen Uploads desselben Videos auseinanderliegen. */
const WINDOW_MS = 3 * 86_400_000;

/** Nur Wörter und Ziffern, ohne Hashtags, Links und Erwähnungen: Die unterscheiden sich je Plattform. */
export function plainText(value: string): string {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#@][\p{L}\p{N}_.]+/gu, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function sameText(a: string, b: string): boolean {
  const [short, long] = [plainText(a), plainText(b)].sort((x, y) => x.length - y.length) as [string, string];
  if (short.length < MIN_TEXT) return false;
  if (short === long || (short.length >= COMPARE && short.slice(0, COMPARE) === long.slice(0, COMPARE))) return true;
  // Am Wortende abgeschnitten, damit „Folge 1“ nicht zu „Folge 12“ passt
  return short.length >= MIN_PREFIX && long.startsWith(`${short} `);
}

type Texts = { title: string; caption: string; at: string };
const sameVideo = (a: Texts, b: Texts) =>
  Math.abs(Date.parse(a.at) - Date.parse(b.at)) <= WINDOW_MS &&
  [a.title, a.caption].some((x) => [b.title, b.caption].some((y) => sameText(x, y)));

/** Unter mehreren passenden das zeitlich nächste, z. B. bei einer täglichen Serie mit gleicher Caption. */
function nearest<T extends Texts>(to: Texts, candidates: T[]): T | undefined {
  const gap = (x: T) => Math.abs(Date.parse(x.at) - Date.parse(to.at));
  return candidates.filter((c) => sameVideo(to, c)).sort((a, b) => gap(a) - gap(b))[0];
}

export type KnownPost = Texts & {
  id: string;
  projectId: string | null;
  platform: string;
  accountId: string | null;
  externalId: string | null;
};
export type KnownVideo = Texts & {
  accountId: string;
  externalId: string;
  platform: string;
  postId: string | null;
  groupId: string;
};
export type Link = { postId: string | null; groupId: string };

/**
 * Ordnet frisch geladene Videos eines Kontos zu.
 * postId: der Max-Media-AI-Beitrag, sicher über die ID der Plattform, sonst über Text und Zeit.
 * groupId: alle Plattformen desselben Videos. Bei Max-Media-AI-Videos das Projekt, sonst ein Video mit gleichem Text.
 * Im Zweifel bleibt ein Video allein, denn falsch addierte Zahlen sind schlimmer als zwei Kacheln.
 */
export function linkVideos(
  account: { id: string; platform: string },
  fetched: PlatformVideo[],
  known: KnownVideo[],
  posts: KnownPost[],
  newId: () => string = () => crypto.randomUUID(),
): Map<string, Link> {
  const texts = (v: PlatformVideo): Texts => ({ title: v.title, caption: v.caption, at: v.publishedAt });
  const before = new Map(known.filter((k) => k.accountId === account.id).map((k) => [k.externalId, k]));
  const byId = new Map(posts.map((p) => [p.id, p]));
  const own = posts.filter((p) => p.platform === account.platform && (!p.accountId || p.accountId === account.id));
  const taken = new Set(known.flatMap((k) => (k.postId ? [k.postId] : [])));

  const postOf = new Map<string, KnownPost>();
  for (const v of fetched) {
    const post =
      own.find((p) => p.externalId === v.externalId) ?? byId.get(before.get(v.externalId)?.postId ?? '') ?? null;
    if (!post) continue;
    postOf.set(v.externalId, post);
    taken.add(post.id);
  }
  for (const v of fetched) {
    if (postOf.has(v.externalId)) continue;
    const post = nearest(
      texts(v),
      own.filter((p) => !p.externalId && !taken.has(p.id)),
    );
    if (!post) continue;
    postOf.set(v.externalId, post);
    taken.add(post.id);
  }

  const links = new Map<string, Link>();
  /** Je Gruppe höchstens ein Video pro Plattform, außer Max Media AI hat es selbst auf zwei Konten gepostet */
  const used = new Set(known.filter((k) => k.platform === account.platform).map((k) => k.groupId));
  for (const v of fetched) {
    const post = postOf.get(v.externalId);
    const old = before.get(v.externalId);
    // Projekt gelöscht: die bisherige Gruppe hält die Plattformen zusammen
    if (!post) continue;
    const groupId = post.projectId ?? old?.groupId ?? post.id;
    links.set(v.externalId, { postId: post.id, groupId });
    used.add(groupId);
  }
  for (const v of fetched) {
    if (links.has(v.externalId)) continue;
    const old = before.get(v.externalId);
    const free = (group: string | null) => !!group && (group === old?.groupId || !used.has(group));
    const project = nearest(
      texts(v),
      posts.filter((p) => p.platform !== account.platform && free(p.projectId)),
    )?.projectId;
    const twin = () =>
      nearest(
        texts(v),
        known.filter((k) => k.platform !== account.platform && free(k.groupId)),
      )?.groupId;
    const groupId = project ?? twin() ?? old?.groupId ?? newId();
    links.set(v.externalId, { postId: null, groupId });
    used.add(groupId);
  }
  return links;
}
