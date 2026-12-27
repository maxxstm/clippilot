/**
 * Bestandsaufnahme der eigenen Profile (D-071): öffentliche Zahlen von Instagram und TikTok über die offiziellen
 * Apify-Actors, YouTube über die verbundene Google-Anmeldung. Gespeichert wird nur, was eine Auswertung braucht.
 */
import { APIFY_USD_PER_ITEM } from '../ideas/apifySource.ts';

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;
type Raw = Record<string, unknown>;

export type SnapshotPost = {
  url: string | null;
  text: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  seconds: number | null;
  postedAt: string | null;
  pinned?: boolean;
};
export type ProfileSnapshot = {
  handle: string;
  name: string | null;
  bio: string | null;
  link: string | null;
  followers: number | null;
  following: number | null;
  posts: number | null;
  latest: SnapshotPost[];
};

const OWN_REELS = 20;
const TIKTOK_VIDEOS = 12;
/** Preis pro Video laut Store-Seite des Actors im kostenlosen Tarif (Stand Dezember 2026) */
const TIKTOK_USD_PER_ITEM = 0.005;
const TIMEOUT_SECONDS = 45;
export const MAX_MODELS = 5;

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
};
const str = (v: unknown, max = 600): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
const rec = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(rec) : []);

/** Höchstkosten einer Bestandsaufnahme; danach entscheidet das Monatsbudget. */
export function snapshotCost(instagram: string | null, tiktok: string | null, models: string[]): number {
  const ig = instagram ? 1 + OWN_REELS : 0;
  const items = ig + Math.min(models.length, MAX_MODELS);
  return Math.ceil((items * APIFY_USD_PER_ITEM + (tiktok ? TIKTOK_VIDEOS * TIKTOK_USD_PER_ITEM : 0)) * 10_000) / 10_000;
}

const igPost = (p: Raw): SnapshotPost => ({
  url: str(p.url),
  text: str(p.caption, 300),
  views: num(p.videoPlayCount ?? p.videoViewCount),
  likes: num(p.likesCount),
  comments: num(p.commentsCount),
  shares: num(p.sharesCount),
  seconds: num(p.videoDuration),
  postedAt: str(p.timestamp),
  pinned: p.isPinned === true,
});

export function instagramProfile(p: Raw): ProfileSnapshot | null {
  const handle = str(p.username);
  if (!handle) return null;
  return {
    handle,
    name: str(p.fullName),
    bio: str(p.biography),
    link: str(p.externalUrl),
    followers: num(p.followersCount),
    following: num(p.followsCount),
    posts: num(p.postsCount),
    latest: list(p.latestPosts).map(igPost),
  };
}

export function tiktokProfile(items: Raw[]): ProfileSnapshot | null {
  const author = rec(items[0]?.authorMeta);
  const handle = str(author.name);
  if (!handle) return null;
  return {
    handle,
    name: str(author.nickName),
    bio: str(author.signature),
    link: str(author.bioLink) ?? str(rec(author.bioLink).link),
    followers: num(author.fans),
    following: num(author.following),
    posts: num(author.video),
    // Ein leeres Profil liefert einen Eintrag ohne Video
    latest: items
      .filter((v) => str(v.webVideoUrl))
      .map((v) => ({
        url: str(v.webVideoUrl),
        text: str(v.text, 300),
        views: num(v.playCount),
        likes: num(v.diggCount),
        comments: num(v.commentCount),
        shares: num(v.shareCount),
        seconds: num(rec(v.videoMeta).duration),
        postedAt: str(v.createTimeISO),
        pinned: v.isPinned === true,
      })),
  };
}

export class ApifyProfiles {
  constructor(
    private readonly token: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  /** Eigenes Profil und Vorbilder zum Vergleich. */
  async instagram(handles: string[]): Promise<ProfileSnapshot[]> {
    const items = await this.run('apify~instagram-profile-scraper', { usernames: handles }, handles.length, 0.05);
    return items.map(instagramProfile).filter((p): p is ProfileSnapshot => !!p);
  }

  /** Eigene Reels mit Aufrufen, die das Profil allein nicht zeigt. */
  async reels(handle: string): Promise<SnapshotPost[]> {
    const input = { username: [handle], resultsLimit: OWN_REELS };
    return (await this.run('apify~instagram-reel-scraper', input, OWN_REELS, 0.06)).filter((p) => p.url).map(igPost);
  }

  async tiktok(handle: string): Promise<ProfileSnapshot | null> {
    const input = {
      profiles: [handle],
      resultsPerPage: TIKTOK_VIDEOS,
      shouldDownloadCovers: false,
      shouldDownloadSlideshowImages: false,
      shouldDownloadSubtitles: false,
      shouldDownloadVideos: false,
    };
    return tiktokProfile(await this.run('clockworks~tiktok-profile-scraper', input, TIKTOK_VIDEOS, 0.07));
  }

  private async run(actor: string, input: Raw, maxItems: number, maxUsd: number): Promise<Raw[]> {
    const q = new URLSearchParams({
      timeout: String(TIMEOUT_SECONDS),
      maxItems: String(maxItems),
      maxTotalChargeUsd: String(maxUsd),
    });
    const res = await this.fetchImpl(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?${q}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`Apify ${actor} HTTP ${res.status}`);
    }
    return list(await res.json());
  }
}

/** Sekunden aus YouTubes Dauer, z. B. PT1M5S. */
export function isoSeconds(duration: unknown): number | null {
  const m = typeof duration === 'string' ? duration.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/) : null;
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0));
  return d! * 86_400 + h! * 3_600 + min! * 60 + s!;
}

/** Eigener Kanal mit den letzten Uploads; kostenlos über die verbundene Anmeldung (Recht `youtube.readonly`). */
export async function youtubeProfile(token: string, fetchImpl: FetchLike = fetch): Promise<ProfileSnapshot | null> {
  const get = async (path: string): Promise<Raw[]> => {
    const res = await fetchImpl(`https://www.googleapis.com/youtube/v3/${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`YouTube HTTP ${res.status}`);
    }
    return list(rec(await res.json()).items);
  };
  const [channel] = await get('channels?part=snippet,statistics,contentDetails&mine=true');
  if (!channel) return null;
  const info = rec(channel.snippet);
  const stats = rec(channel.statistics);
  const uploads = str(rec(rec(channel.contentDetails).relatedPlaylists).uploads);
  let videos: Raw[] = [];
  // Ein leerer Kanal hat keine Uploads-Liste, YouTube antwortet dann mit 404
  if (uploads && num(stats.videoCount)) {
    const items = await get(
      `playlistItems?part=contentDetails&maxResults=25&playlistId=${encodeURIComponent(uploads)}`,
    );
    const ids = items.map((i) => str(rec(i.contentDetails).videoId)).filter(Boolean);
    if (ids.length) videos = await get(`videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}`);
  }
  return {
    handle: str(info.customUrl) ?? String(channel.id),
    name: str(info.title),
    bio: str(info.description),
    link: null,
    followers: num(stats.subscriberCount),
    following: null,
    posts: num(stats.videoCount),
    latest: videos.map((v) => ({
      url: `https://www.youtube.com/watch?v=${String(v.id)}`,
      text: str(rec(v.snippet).title, 300),
      views: num(rec(v.statistics).viewCount),
      likes: num(rec(v.statistics).likeCount),
      comments: num(rec(v.statistics).commentCount),
      shares: null,
      seconds: isoSeconds(rec(v.contentDetails).duration),
      postedAt: str(rec(v.snippet).publishedAt),
    })),
  };
}
