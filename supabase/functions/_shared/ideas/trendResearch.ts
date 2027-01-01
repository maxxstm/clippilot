import {
  APIFY_MAX_USD_PER_CALL,
  APIFY_USD_PER_ITEM,
  ApifyError,
  ApifyTrendSearch,
  isViral,
  rankByReach,
  reelCode,
} from './apifySource.ts';
import { refRow, type ReferenceInsert } from './pipeline.ts';
import { mirrorReelMedia, type MediaStore } from './reelMedia.ts';
import type { ViralReference } from './types.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** So viele Trends zeigt die App pro Tag; nur die ersten bekommen ein Video (Speicher: 1 GB im Free Tier). */
export const TRENDS_PER_DAY = 12;
export const LOOPS_PER_DAY = 6;
/** So viele Vorlagen brauchen die Tagesideen mindestens; reicht Neues nicht, dürfen frühere Hits wiederkommen */
const MIN_TRENDS = 3;
/** Grenze pro Kalendermonat, knapp unter Apifys 5 $ Gratis-Guthaben */
export const MONTH_BUDGET_USD = 4.5;

export type TrendRow = {
  user_id: string;
  brand_id: string;
  found_on: string;
  rank: number;
  url: string;
  platform: string;
  creator_handle: string | null;
  title: string | null;
  hashtags: string[];
  sound: string | null;
  view_count: number | null;
  like_count: number | null;
  comment_count: number | null;
  share_count: number | null;
  duration_seconds: number | null;
  posted_at: string | null;
  transcript: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
};

export type ClaimResult = 'claimed' | 'done' | 'running' | 'exhausted' | 'budget' | 'limit';
export type ResearchStatus =
  | 'done'
  | 'empty'
  | 'running'
  | 'exhausted'
  | 'budget'
  | 'limit'
  | 'not_connected'
  | 'no_tags'
  | 'invalid_key'
  | 'no_credit'
  | 'failed';

/** Datenzugriff der Trend-Suche (in der Edge Function per service_role umgesetzt). */
export interface TrendRepository {
  claim(reserveUsd: number): Promise<ClaimResult>;
  finish(run: {
    status: 'done' | 'failed';
    tags: string[];
    items: number;
    costUsd: number | null;
    reserveUsd: number;
  }): Promise<void>;
  /** Lauf ohne Kosten zurückgeben, damit er nach einer Korrektur sofort wiederholbar ist */
  release(reserveUsd: number): Promise<void>;
  save(rows: TrendRow[]): Promise<void>;
  /** Höchstzahl gezeigter Reels bei Gratis, sonst null (D-089) */
  resultLimit?(): Promise<number | null>;
  /** Links, die an früheren Tagen schon gefunden wurden */
  known(): Promise<Set<string>>;
}

/** Reels der selbst gewählten Vorbild-Creator bleiben, auch wenn ihr Thema abweicht (D-115) */
function fromCreator(reel: ViralReference, creators: string[]): boolean {
  const handle = reel.creatorHandle?.toLowerCase();
  const code = reelCode(reel.url);
  return creators.some((c) => c.toLowerCase() === handle || (code !== null && reelCode(c) === code));
}

/** Ein Suchlauf für eine Nische: suchen, auswählen, Medien sichern, speichern. */
export async function researchTrends(
  deps: {
    token: string | undefined;
    repo: TrendRepository;
    media?: MediaStore;
    /** Adressen der Reels, die nicht zur Nische passen (D-115) */
    offTopic?: (reels: ViralReference[]) => Promise<Set<string>>;
    fetchImpl?: FetchLike;
    log?: (msg: string) => void;
  },
  input: { userId: string; brandId: string; date: string; tags: string[]; creators: string[] },
): Promise<{ status: ResearchStatus; rows: TrendRow[]; sources: Map<string, string>; posts?: ViralReference[] }> {
  const { tags, creators, date, brandId, userId } = input;
  const calls = ApifyTrendSearch.calls(tags, creators);
  if (!deps.token) return { status: 'not_connected', rows: [], sources: new Map() };
  if (!calls) return { status: 'no_tags', rows: [], sources: new Map() };
  // Ein Aufruf mehr für die nachgeladenen Videos
  const reserve = (calls + 1) * APIFY_MAX_USD_PER_CALL;
  const claim = await deps.repo.claim(reserve);
  if (claim !== 'claimed') return { status: claim, rows: [], sources: new Map() };

  const apify = new ApifyTrendSearch(deps.token, deps.fetchImpl);
  let found;
  try {
    found = await apify.search(tags, creators);
  } catch (err) {
    deps.log?.(`Trend-Suche fehlgeschlagen: ${String(err)}`);
    const status = err instanceof ApifyError ? err.status : 0;
    if ([401, 402, 403].includes(status)) {
      await deps.repo.release(reserve);
      return { status: status === 402 ? 'no_credit' : 'invalid_key', rows: [], sources: new Map() };
    }
    // Bei Abbruch oder Zeitüberschreitung kann Apify schon abgerechnet haben: Reservierung bleibt stehen
    await deps.repo.finish({ status: 'failed', tags, items: 0, costUsd: null, reserveUsd: reserve });
    return { status: 'failed', rows: [], sources: new Map() };
  }

  // Beliebte Reels bleiben es oft wochenlang: Neues zuerst, sonst sähen die Tagesideen jeden Tag gleich aus
  const known = await deps.repo.known();
  // Vor den Details: Aussortierte Reels kosten dann nichts mehr und machen Platz für passende
  const viral = rankByReach(found.reels, Infinity);
  const off = (await deps.offTopic?.(viral.filter((r) => !fromCreator(r, creators)))) ?? new Set<string>();
  const ranked = viral.filter((r) => !off.has(r.url));
  const fresh = ranked.filter((r) => !known.has(r.url));
  const repeats = ranked.filter((r) => known.has(r.url)).slice(0, Math.max(0, MIN_TRENDS - fresh.length));
  let candidates = [...fresh, ...repeats].slice(0, TRENDS_PER_DAY);
  let items = found.items;
  const bare = candidates.filter((r) => !r.videoUrl);
  if (bare.length) {
    try {
      const more = await apify.details(bare);
      items += more.items;
      const full = new Map(more.reels.map((r) => [r.url, r]));
      candidates = candidates.map((r) => full.get(r.url) ?? r);
    } catch (err) {
      // Ohne Details bleiben Link, Likes und Instagrams eigener Player; Kosten vorsichtshalber voll buchen
      items += bare.length;
      deps.log?.(`Reel-Details fehlgeschlagen: ${String(err)}`);
    }
  }
  // Mit echten Zahlen noch einmal prüfen und sortieren, abspielbare Reels nach vorn
  const max = (await deps.repo.resultLimit?.()) ?? TRENDS_PER_DAY;
  const picked = rankByReach(candidates.filter(isViral), max).sort(
    (a, b) => Number(!!b.videoUrl) - Number(!!a.videoUrl),
  );
  deps.log?.(
    `Trends: ${found.items} Treffer, ${found.reels.length} viral, ohne Video ${bare.length}, nach Details ${picked.filter((r) => !r.videoUrl).length}`,
  );
  const rows = await Promise.all(
    picked.map(async (ref, i): Promise<TrendRow> => {
      const loop = i < LOOPS_PER_DAY;
      const copy = deps.media
        ? await mirrorReelMedia(
            loop ? ref : { ...ref, videoUrl: null },
            `${brandId}/${date}-t${i + 1}`,
            deps.media,
            deps.fetchImpl,
            deps.log,
          )
        : null;
      return {
        user_id: userId,
        brand_id: brandId,
        found_on: date,
        rank: i + 1,
        url: ref.url,
        platform: ref.platform,
        creator_handle: ref.creatorHandle,
        title: ref.title ?? null,
        hashtags: ref.hashtags ?? [],
        sound: ref.sound ?? null,
        view_count: ref.views ?? null,
        like_count: ref.likes ?? null,
        comment_count: ref.comments ?? null,
        share_count: ref.shares ?? null,
        duration_seconds: ref.durationSeconds ?? null,
        posted_at: ref.postedAt ?? null,
        transcript: ref.transcript ?? null,
        video_url: copy?.videoUrl ?? null,
        thumbnail_url: copy?.thumbnailUrl ?? null,
      };
    }),
  );
  if (rows.length) await deps.repo.save(rows);
  await deps.repo.finish({
    status: 'done',
    tags,
    items,
    costUsd: Math.ceil(items * APIFY_USD_PER_ITEM * 10_000) / 10_000,
    reserveUsd: reserve,
  });
  // Adressen bei Instagram, nur für diesen Aufruf (Spracherkennung); sie werden nicht gespeichert
  const sources = new Map(picked.slice(0, LOOPS_PER_DAY).flatMap((r) => (r.videoUrl ? [[r.url, r.videoUrl]] : [])));
  // Geprüfte Reels zuerst: Sie haben nach den Details die besseren Zahlen
  return {
    status: rows.length ? 'done' : 'empty',
    rows,
    sources,
    posts: [...candidates, ...found.all.filter((r) => !off.has(r.url))],
  };
}

/**
 * Gesprochenen Text der Reels nachtragen. Läuft erst nach dem Speichern: Die Trends sind dann schon in der App,
 * auch wenn die Spracherkennung überlastet ist und die Function ihr Zeitlimit erreicht (D-064).
 */
export async function addTranscripts(
  rows: TrendRow[],
  deps: {
    transcribe: (videoUrl: string, durationSeconds: number) => Promise<string | null>;
    save: (url: string, transcript: string) => Promise<void>;
    log?: (msg: string) => void;
  },
): Promise<number> {
  let added = 0;
  for (const row of rows) {
    if (row.transcript || !row.video_url) continue;
    try {
      const text = await deps.transcribe(row.video_url, row.duration_seconds ?? 60);
      if (!text) continue;
      await deps.save(row.url, text);
      added++;
    } catch (err) {
      // Ist der Dienst gerade überlastet, hilft auch das nächste Video nicht
      deps.log?.(`Transkript fehlgeschlagen: ${String(err)}`);
      break;
    }
  }
  return added;
}

/** Gespeicherter Trend → Vorlage für die Ideen (Medien liegen schon bei uns). */
export function trendReference(row: TrendRow): ViralReference {
  return {
    url: row.url,
    platform: row.platform as ViralReference['platform'],
    creatorHandle: row.creator_handle,
    notes: null,
    title: row.title,
    views: row.view_count,
    likes: row.like_count,
    comments: row.comment_count,
    shares: row.share_count,
    transcript: row.transcript,
    videoUrl: row.video_url,
    thumbnailUrl: row.thumbnail_url,
    mirrored: true,
  };
}

type IdeaRefs = { id: string; idea_references: { url: string; video_url: string | null }[] };

/**
 * Bestehende Tagesideen ohne Video bekommen je ein anderes virales Reel als Beispiel, eigene Kopien zuerst. `is_source` bleibt false:
 * Die Idee ist nicht aus diesem Reel entstanden, und so steht es auch in der App.
 */
export function attachTrends(userId: string, ideas: IdeaRefs[], trends: TrendRow[]): ReferenceInsert[] {
  const used = new Set(ideas.flatMap((i) => i.idea_references.map((r) => r.url)));
  const trendUrls = new Set(trends.map((t) => t.url));
  const rank = (t: TrendRow) => (t.video_url ? 0 : t.thumbnail_url ? 1 : 2);
  const free = trends
    .filter((t) => !used.has(t.url) && (t.video_url || t.thumbnail_url || reelCode(t.url)))
    .sort((a, b) => rank(a) - rank(b));
  return ideas
    .filter((i) => !i.idea_references.some((r) => r.video_url || trendUrls.has(r.url)))
    .flatMap((idea) => {
      const t = free.shift();
      if (!t) return [];
      return [
        {
          user_id: userId,
          idea_id: idea.id,
          url: t.url,
          platform: t.platform,
          creator_handle: t.creator_handle,
          why_it_works: null,
          is_source: false,
          title: t.title,
          view_count: t.view_count,
          like_count: t.like_count,
          comment_count: t.comment_count,
          share_count: t.share_count,
          video_url: t.video_url,
          thumbnail_url: t.thumbnail_url,
        },
      ];
    });
}

type PlatformRefs = { id: string; idea_references: { platform: string }[] };

/**
 * Ideen ohne Beispiel der bevorzugten Plattform bekommen je ein anderes (D-105), damit die Auswahl sofort wirkt.
 * Wie bei `attachTrends` ist es keine Vorlage der Idee.
 */
export function attachExamples(
  userId: string,
  ideas: PlatformRefs[],
  examples: ViralReference[],
  platform: string,
): ReferenceInsert[] {
  const free = examples.filter((e) => e.platform === platform);
  return ideas
    .filter((i) => !i.idea_references.some((r) => r.platform === platform))
    .flatMap((idea) => {
      const ref = free.shift();
      return ref ? [refRow(userId, idea.id, ref, null, false)] : [];
    });
}
