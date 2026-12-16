import type { ViralReference, ViralSource } from './types.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Rohdaten eines Reels aus dem Apify-Actor (Feldnamen tolerant, D-048). */
export type ApifyReel = Record<string, unknown>;

const num = (...values: unknown[]): number | null => {
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.round(v);
  return null;
};
const str = (...values: unknown[]): string | null => {
  for (const v of values) if (typeof v === 'string' && v.trim()) return v.trim();
  return null;
};

export function toReference(item: ApifyReel): ViralReference | null {
  const url = str(item.url, item.postUrl);
  if (!url || !/^https:\/\/(www\.)?instagram\.com\//i.test(url)) return null;
  const caption = str(item.caption, item.text);
  return {
    url,
    platform: 'instagram',
    creatorHandle: str(item.ownerUsername, item.authorUsername),
    notes: null,
    title: caption ? caption.split('\n')[0]!.slice(0, 300) : null,
    views: num(item.videoPlayCount, item.videoViewCount, item.playCount, item.viewCount),
    likes: num(item.likesCount, item.likeCount),
    comments: num(item.commentsCount, item.commentCount),
    shares: num(item.sharesCount, item.shareCount),
    transcript: str(item.transcript)?.slice(0, 3000) ?? null,
    videoUrl: str(item.videoUrl, item.video_url),
    thumbnailUrl: str(item.displayUrl, item.thumbnailUrl, item.coverUrl),
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/**
 * Wählt die viralsten Reels: Aufrufe im Verhältnis zum üblichen Niveau des Creators (Ausreißer),
 * gewichtet mit der absoluten Reichweite und den Shares. Pro Creator höchstens ein Reel, damit die
 * drei Ideen unterschiedliche Vorlagen bekommen.
 */
export function pickViral(refs: ViralReference[], limit: number): ViralReference[] {
  const byOwner = new Map<string, number[]>();
  for (const r of refs) {
    const k = r.creatorHandle ?? r.url;
    byOwner.set(k, [...(byOwner.get(k) ?? []), r.views ?? 0]);
  }
  const scored = refs
    .filter((r) => (r.views ?? 0) > 0 || (r.likes ?? 0) > 0)
    .map((r) => {
      const views = r.views ?? (r.likes ?? 0) * 20;
      const base = Math.max(1, median(byOwner.get(r.creatorHandle ?? r.url) ?? [views]));
      const outlier = views / base;
      const shareBoost = 1 + Math.min(1, (r.shares ?? 0) / Math.max(1, views / 100));
      return { r, score: outlier * Math.log10(views + 10) * shareBoost };
    })
    .sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const picked: ViralReference[] = [];
  for (const { r } of scored) {
    const owner = r.creatorHandle ?? r.url;
    if (seen.has(owner)) continue;
    seen.add(owner);
    picked.push(r);
    if (picked.length >= limit) break;
  }
  for (const { r } of scored) {
    if (picked.length >= limit) break;
    if (!picked.includes(r)) picked.push(r);
  }
  return picked;
}

/**
 * Virale Instagram-Reels mit Kennzahlen über den offiziellen Apify-Actor `apify/instagram-reel-scraper`
 * (Max, 2026-12-16: Scraping-Dienst gewählt). Eingabe sind die Vorbild-Creator und -Reels der Nische.
 * Kosten begrenzt: höchstens 6 Konten × 5 Reels pro Tag und Nische.
 */
export class ApifyReelSource implements ViralSource {
  static readonly MAX_ACCOUNTS = 6;
  static readonly PER_ACCOUNT = 5;

  constructor(
    private readonly token: string,
    private readonly targets: string[],
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async findForNiche(_niche: string, _platforms: string[], limit: number): Promise<ViralReference[]> {
    const usernames = this.targets.slice(0, ApifyReelSource.MAX_ACCOUNTS);
    if (!usernames.length) return [];
    const res = await this.fetchImpl(
      'https://api.apify.com/v2/acts/apify~instagram-reel-scraper/run-sync-get-dataset-items?timeout=120',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
        body: JSON.stringify({
          username: usernames,
          resultsLimit: ApifyReelSource.PER_ACCOUNT,
          onlyPostsNewerThan: '60 days',
          skipPinnedPosts: true,
          includeSharesCount: true,
          includeTranscript: true,
          includeDownloadedVideo: false,
        }),
      },
    );
    if (!res.ok) throw new Error(`Apify HTTP ${res.status}`);
    const items = (await res.json()) as ApifyReel[];
    const refs = (Array.isArray(items) ? items : []).map(toReference).filter((r): r is ViralReference => !!r);
    return pickViral(refs, limit);
  }
}

/** Instagram-Profil- oder Reel-Link → Eingabe für den Actor (Profilname oder Reel-URL). */
export function apifyTarget(url: string): string | null {
  const reel = url.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:reels?|p)\/[\w-]{5,40}/i);
  if (reel) return reel[0];
  const profile = url.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.]{1,30})\/?(?:\?.*)?$/i);
  if (profile && !['explore', 'reels', 'p', 'stories', 'accounts'].includes(profile[1]!.toLowerCase()))
    return profile[1]!;
  return null;
}
