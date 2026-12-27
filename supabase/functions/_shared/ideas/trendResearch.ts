import { APIFY_MAX_USD_PER_CALL, APIFY_USD_PER_ITEM, ApifyError, ApifyTrendSearch, pickViral } from './apifySource.ts';
import type { ReferenceInsert } from './pipeline.ts';
import { mirrorReelMedia, type MediaStore } from './reelMedia.ts';
import type { ViralReference } from './types.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** So viele Trends zeigt die App pro Tag; nur die ersten bekommen ein Video (Speicher: 1 GB im Free Tier). */
export const TRENDS_PER_DAY = 12;
export const LOOPS_PER_DAY = 4;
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
  duration_seconds: number | null;
  posted_at: string | null;
  transcript: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
};

export type ClaimResult = 'claimed' | 'done' | 'running' | 'exhausted' | 'budget';
export type ResearchStatus =
  | 'done'
  | 'empty'
  | 'running'
  | 'exhausted'
  | 'budget'
  | 'not_connected'
  | 'no_tags'
  | 'invalid_key'
  | 'no_credit'
  | 'failed';

/** Datenzugriff der Trend-Suche (in der Edge Function per service_role umgesetzt). */
export interface TrendRepository {
  claim(reserveUsd: number): Promise<ClaimResult>;
  finish(run: { status: 'done' | 'failed'; tags: string[]; items: number; costUsd: number | null }): Promise<void>;
  /** Lauf ohne Kosten zurückgeben, damit er nach einer Korrektur sofort wiederholbar ist */
  release(reserveUsd: number): Promise<void>;
  save(rows: TrendRow[]): Promise<void>;
}

/** Ein Suchlauf für eine Nische: suchen, auswählen, Medien sichern, gesprochenen Text holen, speichern. */
export async function researchTrends(
  deps: {
    token: string | undefined;
    repo: TrendRepository;
    media?: MediaStore;
    transcribe?: (videoUrl: string, durationSeconds: number) => Promise<string | null>;
    fetchImpl?: FetchLike;
    log?: (msg: string) => void;
  },
  input: { userId: string; brandId: string; date: string; tags: string[]; creators: string[] },
): Promise<{ status: ResearchStatus; rows: TrendRow[] }> {
  const { tags, creators, date, brandId, userId } = input;
  const calls = ApifyTrendSearch.calls(tags, creators);
  if (!deps.token) return { status: 'not_connected', rows: [] };
  if (!calls) return { status: 'no_tags', rows: [] };
  const reserve = calls * APIFY_MAX_USD_PER_CALL;
  const claim = await deps.repo.claim(reserve);
  if (claim !== 'claimed') return { status: claim, rows: [] };

  let found;
  try {
    found = await new ApifyTrendSearch(deps.token, deps.fetchImpl).search(tags, creators);
  } catch (err) {
    deps.log?.(`Trend-Suche fehlgeschlagen: ${String(err)}`);
    const status = err instanceof ApifyError ? err.status : 0;
    if ([401, 402, 403].includes(status)) {
      await deps.repo.release(reserve);
      return { status: status === 402 ? 'no_credit' : 'invalid_key', rows: [] };
    }
    // Bei Abbruch oder Zeitüberschreitung kann Apify schon abgerechnet haben: Reservierung bleibt stehen
    await deps.repo.finish({ status: 'failed', tags, items: 0, costUsd: null });
    return { status: 'failed', rows: [] };
  }

  const picked = pickViral(found.reels, TRENDS_PER_DAY);
  const rows = await Promise.all(
    picked.map(async (ref, i): Promise<TrendRow> => {
      const loop = i < LOOPS_PER_DAY;
      const copy = deps.media
        ? await mirrorReelMedia(
            loop ? ref : { ...ref, videoUrl: null },
            `${brandId}/${date}-t${i + 1}`,
            deps.media,
            deps.fetchImpl,
          )
        : null;
      let transcript = ref.transcript ?? null;
      if (!transcript && copy?.videoUrl && deps.transcribe) {
        try {
          transcript = await deps.transcribe(copy.videoUrl, ref.durationSeconds ?? 60);
        } catch (err) {
          deps.log?.(`Transkript fehlgeschlagen: ${String(err)}`);
        }
      }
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
        duration_seconds: ref.durationSeconds ?? null,
        posted_at: ref.postedAt ?? null,
        transcript,
        video_url: copy?.videoUrl ?? null,
        thumbnail_url: copy?.thumbnailUrl ?? null,
      };
    }),
  );
  if (rows.length) await deps.repo.save(rows);
  await deps.repo.finish({
    status: 'done',
    tags,
    items: found.items,
    costUsd: Math.ceil(found.items * APIFY_USD_PER_ITEM * 10_000) / 10_000,
  });
  return { status: rows.length ? 'done' : 'empty', rows };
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
    transcript: row.transcript,
    videoUrl: row.video_url,
    thumbnailUrl: row.thumbnail_url,
    mirrored: true,
  };
}

type IdeaRefs = { id: string; idea_references: { url: string; video_url: string | null }[] };

/**
 * Bestehende Tagesideen ohne Video bekommen je einen anderen viralen Loop als Beispiel. `is_source` bleibt false:
 * Die Idee ist nicht aus diesem Reel entstanden, und so steht es auch in der App.
 */
export function attachTrends(userId: string, ideas: IdeaRefs[], trends: TrendRow[]): ReferenceInsert[] {
  const used = new Set(ideas.flatMap((i) => i.idea_references.map((r) => r.url)));
  const free = trends.filter((t) => t.video_url && !used.has(t.url));
  return ideas
    .filter((i) => !i.idea_references.some((r) => r.video_url))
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
          share_count: null,
          video_url: t.video_url,
          thumbnail_url: t.thumbnail_url,
        },
      ];
    });
}
