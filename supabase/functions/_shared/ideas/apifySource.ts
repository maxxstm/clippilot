import type { ViralReference } from './types.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Rohdaten eines Reels aus dem Apify-Actor (Feldnamen tolerant, D-048). */
export type ApifyReel = Record<string, unknown>;

const num = (...values: unknown[]): number | null => {
  for (const v of values) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return Math.round(v);
  return null;
};
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const str = (...values: unknown[]): string | null => {
  for (const v of values) if (typeof v === 'string' && v.trim()) return v.trim();
  return null;
};

function hashtagsOf(list: unknown, caption: string | null): string[] {
  const raw =
    Array.isArray(list) && list.length ? list : [...(caption ?? '').matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1]);
  const tags = raw.filter((t): t is string => typeof t === 'string').map((t) => t.replace(/^#/, '').toLowerCase());
  return [...new Set(tags.filter(Boolean))].slice(0, 30);
}

export function toReference(item: ApifyReel): ViralReference | null {
  const url = str(item.url, item.postUrl);
  if (!url || !/^https:\/\/(www\.)?instagram\.com\//i.test(url)) return null;
  const caption = str(item.caption, item.text);
  const music = rec(item.musicInfo);
  const song = str(music.song_name, music.songName, music.title);
  const posted = str(item.timestamp, item.takenAt);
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
    hashtags: hashtagsOf(item.hashtags, caption),
    // „Original audio" ist kein Trend-Sound, den andere wiederfinden
    sound:
      song && !/^original\b/i.test(song)
        ? [song, str(music.artist_name, music.artistName)].filter(Boolean).join(' · ').slice(0, 160)
        : null,
    durationSeconds: num(item.videoDuration, item.duration),
    postedAt: posted && !Number.isNaN(Date.parse(posted)) ? new Date(posted).toISOString() : null,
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

/** Fehler von Apify mit dem HTTP-Status; 401/403 = Token ungültig. */
export class ApifyError extends Error {
  constructor(readonly status: number) {
    super(`Apify HTTP ${status}`);
  }
}

/** Preis pro Ergebnis der offiziellen Instagram-Actors im kostenlosen Tarif (Stand Dezember 2026). */
export const APIFY_USD_PER_ITEM = 0.0026;
/** Harte Grenze pro Actor-Aufruf, die Apify selbst durchsetzt */
export const APIFY_MAX_USD_PER_CALL = 0.06;
const FRESH_DAYS = 60;

export type TrendSearch = { items: number; reels: ViralReference[]; calls: number };

/**
 * Trend-Suche über die offiziellen Apify-Actors (D-061): Hashtags der Nische und, falls hinterlegt,
 * Vorbild-Creator. Bewusst ohne `includeSharesCount` (nur Bezahltarif) und ohne Transkript
 * (kostet pro Minute extra); den Text liefert unsere eigene Transkription.
 */
export class ApifyTrendSearch {
  static readonly MAX_CREATORS = 4;
  static readonly PER_CREATOR = 3;
  static readonly PER_TAG = 6;

  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly timeoutSeconds = 90,
  ) {}

  /** Wie viele Aufrufe `search` macht; damit wird das Budget vorab reserviert. */
  static calls(tags: string[], creators: string[]): number {
    return Number(tags.length > 0) + Number(creators.length > 0);
  }

  async search(tags: string[], creators: string[], now = new Date()): Promise<TrendSearch> {
    const targets = creators.slice(0, ApifyTrendSearch.MAX_CREATORS);
    const jobs: Promise<ApifyReel[]>[] = [];
    if (tags.length)
      jobs.push(
        this.run(
          'apify~instagram-hashtag-scraper',
          { hashtags: tags, resultsType: 'reels', resultsLimit: ApifyTrendSearch.PER_TAG },
          tags.length * ApifyTrendSearch.PER_TAG,
        ),
      );
    if (targets.length)
      jobs.push(
        this.run(
          'apify~instagram-reel-scraper',
          {
            username: targets,
            resultsLimit: ApifyTrendSearch.PER_CREATOR,
            onlyPostsNewerThan: `${FRESH_DAYS} days`,
            skipPinnedPosts: true,
          },
          targets.length * ApifyTrendSearch.PER_CREATOR,
        ),
      );
    // Fällt eine Quelle aus, reicht die andere; erst wenn nichts geht, ist der Lauf gescheitert
    const settled = await Promise.allSettled(jobs);
    const ok = settled.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
    const failed = settled.find((r) => r.status === 'rejected');
    if (!ok.length && failed) throw failed.reason;
    const raw = ok.flat();
    const byUrl = new Map<string, ViralReference>();
    for (const item of raw) {
      const ref = toReference(item);
      if (ref) byUrl.set(ref.url, ref);
    }
    const all = [...byUrl.values()];
    const oldest = now.getTime() - FRESH_DAYS * 86_400_000;
    const fresh = all.filter((r) => !r.postedAt || Date.parse(r.postedAt) >= oldest);
    return { items: raw.length, reels: fresh.length >= 3 ? fresh : all, calls: jobs.length };
  }

  private async run(actor: string, input: Record<string, unknown>, maxItems: number): Promise<ApifyReel[]> {
    const q = new URLSearchParams({
      timeout: String(this.timeoutSeconds),
      maxItems: String(maxItems),
      maxTotalChargeUsd: String(APIFY_MAX_USD_PER_CALL),
    });
    const res = await this.fetchImpl(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new ApifyError(res.status);
    }
    const items: unknown = await res.json();
    return Array.isArray(items) ? (items as ApifyReel[]) : [];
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
