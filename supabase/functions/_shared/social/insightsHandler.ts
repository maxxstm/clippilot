/**
 * Zahlen der Videos von den verbundenen Konten holen (D-078); Aufruf über die Edge Function sync-insights.
 * POST mit Anmeldung        → die eigenen Konten, jedes höchstens alle zehn Minuten
 * Cron (x-cron-secret)      → alle Konten, deren letzter Abgleich rund sechs Stunden her ist
 * Geladen werden alle öffentlichen Videos der Konten, auch solche, die nicht über Max Media AI gepostet wurden.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { bearer, corsHeaders, json } from '../http.ts';
import { mirrorImage } from '../ideas/reelMedia.ts';
import { reelStore } from '../reelStore.ts';
import { accessToken, instagramClient, tiktokClient, youtubeClient, type AccessDeps } from './access.ts';
import { ConnectError } from './connectError.ts';
import { linkVideos, type KnownPost, type KnownVideo, type PlatformVideo } from './insights.ts';
import type { FetchLike } from './publishState.ts';

const USER_EVERY_MIN = 10;
const CRON_EVERY_MIN = 350;
const PER_RUN = 20;
/** Ältere Beiträge gleicht nur noch die ID der Plattform ab */
const POSTS = 500;
const VIDEOS = 1000;
/** So lange lohnt die Frage nach der Beitrags-ID, die TikTok erst nach seiner Prüfung nennt */
const TIKTOK_ID_MS = 7 * 86_400_000;
const TRIAL_MS = 30 * 86_400_000;
const TOKEN_RESERVE_MS = 2 * 60_000;

type Account = { id: string; user_id: string; platform: string; provider: string; external_profile_id: string };
type Loaded = { videos: PlatformVideo[]; incomplete: boolean };
type PostRow = {
  id: string;
  project_id: string | null;
  platform: string;
  status: string;
  social_account_id: string | null;
  external_post_id: string | null;
  container_id: string | null;
  caption: string;
  published_at: string | null;
  created_at: string;
  projects: { title: string } | null;
};
type VideoRow = {
  id: string;
  social_account_id: string;
  external_id: string;
  platform: string;
  post_id: string | null;
  group_id: string;
  title: string;
  caption: string;
  cover_url: string | null;
  published_at: string;
  trial: boolean;
} & Record<(typeof NUMBERS)[number], number | null>;
const NUMBERS = ['views', 'likes', 'comments', 'shares', 'saves', 'reach', 'avg_watch_ms', 'skip_rate'] as const;

type Deps = { admin: SupabaseClient; env: (key: string) => string | undefined; fetchImpl?: FetchLike };

export const coverFolder = (accountId: string) => `insights-${accountId}`;

export async function handleInsights(req: Request, { admin, env, fetchImpl = fetch }: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const deps: AccessDeps = { admin, env, fetchImpl };

  let userId: string | null = null;
  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret) {
    const { data: valid, error } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
    if (error || valid !== true) return json({ error: 'unauthorized' }, 401);
  } else {
    const token = bearer(req);
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data: auth, error } = await admin.auth.getUser(token);
    if (error || !auth.user) return json({ error: 'unauthorized' }, 401);
    userId = auth.user.id;
  }

  const { data: claimed, error } = await admin.rpc('claim_insight_accounts', {
    p_user: userId,
    p_min_age_minutes: userId ? USER_EVERY_MIN : CRON_EVERY_MIN,
    p_limit: PER_RUN,
  });
  if (error) throw error;
  const accounts = (claimed ?? []) as Account[];

  const loaded = await Promise.all(
    accounts.map(async (account) => {
      try {
        return { account, result: await load(account, deps) };
      } catch (err) {
        console.error(`Insights ${account.platform}`, err);
        return { account, failure: err };
      }
    }),
  );
  let synced = 0;
  // Nacheinander, damit dasselbe Video auf zwei Plattformen im selben Lauf zusammenfindet
  for (const { account, result, failure } of loaded) {
    let problem = failure ? errorCode(failure) : result?.incomplete ? 'missing_permission' : null;
    if (result) {
      try {
        await store(account, result.videos, deps);
        synced++;
      } catch (err) {
        console.error(`Insights ${account.platform} speichern`, err);
        problem = 'failed';
      }
    }
    await admin
      .from('social_accounts')
      .update({ insights_error: problem, ...(problem === 'expired' ? { status: 'expired' } : {}) })
      .eq('id', account.id);
  }
  return json({ synced, failed: accounts.length - synced });
}

function errorCode(err: unknown): 'missing_permission' | 'expired' | 'failed' {
  const code = err instanceof ConnectError ? err.code : null;
  return code === 'missing_permission' || code === 'expired' ? code : 'failed';
}

async function load(account: Account, deps: AccessDeps): Promise<Loaded> {
  const token = await accessToken(account, deps, TOKEN_RESERVE_MS);
  if (account.provider === 'tiktok_login') {
    const client = await tiktokClient(deps);
    await fillTikTokIds(account, token, deps);
    return { videos: await client.videos(token), incomplete: false };
  }
  if (account.provider === 'google') {
    const { data } = await deps.admin
      .from('posts')
      .select('external_post_id')
      .eq('social_account_id', account.id)
      .not('external_post_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(50);
    const ids = ((data ?? []) as { external_post_id: string }[]).map((p) => p.external_post_id);
    return { videos: await (await youtubeClient(deps)).videos(token, ids), incomplete: false };
  }
  // Nach einem Monat ist ein Test entschieden, danach zählt nur noch die normale Liste
  const { data: trials } = await deps.admin
    .from('posts')
    .select('external_post_id')
    .eq('social_account_id', account.id)
    .eq('trial', true)
    .not('external_post_id', 'is', null)
    .gt('created_at', new Date(Date.now() - TRIAL_MS).toISOString())
    .order('created_at', { ascending: false })
    .limit(20);
  const ids = ((trials ?? []) as { external_post_id: string }[]).map((p) => p.external_post_id);
  return instagramClient(account, deps).videos(account.external_profile_id, token, ids);
}

/** Aus dem TikTok-Posteingang gepostete Videos: Die Beitrags-ID gibt es erst, wenn TikTok das Video geprüft hat. */
async function fillTikTokIds(account: Account, token: string, deps: AccessDeps) {
  const { data } = await deps.admin
    .from('posts')
    .select('id, container_id, external_post_id')
    .eq('social_account_id', account.id)
    .eq('status', 'published')
    .gt('created_at', new Date(Date.now() - TIKTOK_ID_MS).toISOString())
    .not('container_id', 'is', null)
    .limit(20);
  const open = ((data ?? []) as Pick<PostRow, 'id' | 'container_id' | 'external_post_id'>[]).filter(
    (p) => !p.external_post_id,
  );
  if (!open.length) return;
  const client = await tiktokClient(deps);
  for (const post of open) {
    // Ohne ID hilft noch der Vergleich von Text und Zeit
    const state = await client.publishState(token, post.container_id as string).catch(() => null);
    if (state?.status === 'published' && state.externalId)
      await deps.admin.from('posts').update({ external_post_id: state.externalId }).eq('id', post.id);
  }
}

async function store(account: Account, videos: PlatformVideo[], { admin, fetchImpl }: AccessDeps) {
  if (!videos.length) return;
  const [postRows, videoRows] = await Promise.all([
    admin
      .from('posts')
      .select(
        'id, project_id, platform, status, social_account_id, external_post_id, container_id, caption, published_at, created_at, projects(title)',
      )
      .eq('user_id', account.user_id)
      .in('status', ['published', 'draft'])
      .order('created_at', { ascending: false })
      .limit(POSTS),
    admin
      .from('social_videos')
      .select(
        `id, social_account_id, external_id, platform, post_id, group_id, title, caption, cover_url, published_at, trial, ${NUMBERS.join(', ')}`,
      )
      .eq('user_id', account.user_id)
      .order('published_at', { ascending: false })
      .limit(VIDEOS),
  ]);
  if (postRows.error) throw postRows.error;
  if (videoRows.error) throw videoRows.error;
  const posts = (postRows.data as unknown as PostRow[]).map((p): KnownPost => ({
    id: p.id,
    projectId: p.project_id,
    platform: p.platform,
    accountId: p.social_account_id,
    externalId: p.external_post_id,
    title: p.projects?.title ?? '',
    caption: p.caption,
    at: p.published_at ?? p.created_at,
  }));
  const rows = videoRows.data as unknown as VideoRow[];
  const known = rows.map((v): KnownVideo => ({
    accountId: v.social_account_id,
    externalId: v.external_id,
    platform: v.platform,
    postId: v.post_id,
    groupId: v.group_id,
    title: v.title,
    caption: v.caption,
    at: v.published_at,
  }));
  const before = new Map(rows.filter((v) => v.social_account_id === account.id).map((v) => [v.external_id, v]));
  const links = linkVideos(account, videos, known, posts);
  const now = new Date().toISOString();

  const values = await Promise.all(
    videos.map(async (v) => {
      const old = before.get(v.externalId);
      const link = links.get(v.externalId);
      return {
        user_id: account.user_id,
        social_account_id: account.id,
        platform: account.platform,
        external_id: v.externalId,
        post_id: link?.postId ?? null,
        group_id: link?.groupId,
        title: [...v.title].slice(0, 300).join(''),
        caption: [...v.caption].slice(0, 2500).join(''),
        permalink: v.permalink,
        cover_url: account.platform === 'youtube' ? v.coverUrl : (old?.cover_url ?? (await cover(v))),
        published_at: v.publishedAt,
        // Kam eine Zahl diesmal nicht an, bleibt die letzte bekannte stehen
        views: v.views ?? old?.views ?? null,
        likes: v.likes ?? old?.likes ?? null,
        comments: v.comments ?? old?.comments ?? null,
        shares: v.shares ?? old?.shares ?? null,
        saves: v.saves ?? old?.saves ?? null,
        reach: v.reach ?? old?.reach ?? null,
        avg_watch_ms: v.avgWatchMs ?? old?.avg_watch_ms ?? null,
        skip_rate: v.skipRate ?? old?.skip_rate ?? null,
        trial: v.trial || old?.trial || false,
        synced_at: now,
      };
    }),
  );
  const { data: saved, error } = await admin
    .from('social_videos')
    .upsert(values, { onConflict: 'social_account_id,external_id' })
    .select('id, external_id');
  if (error) throw error;
  const fresh = new Map(videos.map((v) => [v.externalId, v.views]));
  const days = ((saved ?? []) as { id: string; external_id: string }[]).flatMap((row) => {
    const views = fresh.get(row.external_id);
    return views == null ? [] : [{ video_id: row.id, user_id: account.user_id, day: now.slice(0, 10), views }];
  });
  if (!days.length) return;
  const { error: dayError } = await admin.from('social_video_days').upsert(days, { onConflict: 'video_id,day' });
  if (dayError) throw dayError;

  /** Bild-Links von Instagram und TikTok laufen ab und lassen sich nicht einbinden, deshalb eine eigene Kopie. */
  function cover(v: PlatformVideo): Promise<string | null> {
    if (!v.coverUrl) return Promise.resolve(null);
    const name = v.externalId.replace(/\W/g, '');
    return mirrorImage(v.coverUrl, `${coverFolder(account.id)}/${name}`, reelStore(admin), fetchImpl).catch((err) => {
      console.warn('Vorschaubild nicht kopiert', err);
      return null;
    });
  }
}
