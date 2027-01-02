/**
 * Fertiges Video auf einer verbundenen Plattform veröffentlichen (D-055); Aufruf über die Edge Function publish-post.
 * {action:'create', projectId, platform, caption, accountId?, aiGenerated?} → Eintrag anlegen und hochladen
 * trial = Testreel (nur Instagram), variant 'a'/'b' = Einstieg eines Hook-Tests, immer als Testreel (D-148)
 * {action:'plan', …, at}      → Beitrag für später vormerken (D-065)
 * {action:'cancel', postId}   → geplanten Beitrag streichen
 * {action:'check', postId}    → Verarbeitung prüfen und Status fortschreiben
 * Cron (x-cron-secret)        → fällige Beiträge hochladen und offene Uploads abschließen
 * Das Konto steht ab dem Anlegen am Beitrag fest; Hochladen und Nachfragen nutzen genau dieses (D-072).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../http.ts';
import { accessToken, instagramClient, tiktokClient, youtubeClient } from './access.ts';
import { isAd, withAdLabel } from './adLabel.ts';
import { chooseAccount } from './account.ts';
import { ConnectError } from './connectError.ts';
import type { PublishState } from './publishState.ts';

const target = {
  projectId: z.uuid(),
  platform: z.enum(['instagram', 'tiktok', 'youtube']),
  caption: z.string().max(2200),
  accountId: z.uuid().optional(),
  aiGenerated: z.boolean().default(false),
  trial: z.boolean().default(false),
  variant: z.enum(['a', 'b']).optional(),
};
const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), ...target }),
  z.object({ action: z.literal('plan'), ...target, at: z.iso.datetime({ offset: true }) }),
  z.object({ action: z.literal('cancel'), postId: z.uuid() }),
  z.object({ action: z.literal('check'), postId: z.uuid() }),
]);
/** So lange gilt ein laufender Upload als aktiv: kein zweiter Post, danach gilt er als abgebrochen. */
const UPLOAD_WINDOW_MS = 10 * 60_000;
const MAX_PLAN_MS = 90 * 86_400_000;
const PER_RUN = 5;

type Account = {
  id: string;
  provider: string;
  external_profile_id: string;
  language: string | null;
  status: string;
};
const ACCOUNT_FIELDS = 'id, provider, external_profile_id, language, status';
type Variant = 'a' | 'b';
type Post = {
  id: string;
  user_id: string;
  social_account_id: string | null;
  ai_generated: boolean;
  trial: boolean;
  variant: Variant | null;
  project_id: string | null;
  platform: string;
  status: string;
  caption: string;
  video_path: string | null;
  container_id: string | null;
  permalink: string | null;
  error: string | null;
  updated_at: string;
};
const POST_FIELDS =
  'id, user_id, social_account_id, ai_generated, trial, variant, project_id, platform, status, caption, video_path, container_id, permalink, error, updated_at';
type Video = {
  url: string;
  title: string;
  caption: string;
  aiGenerated: boolean;
  trial: boolean;
  ad: boolean;
  coverMs?: number;
};
type Outcome = {
  postId: string;
  status: PublishState['status'] | 'planned';
  permalink?: string | null;
  message?: string;
};
type Publisher = {
  /** Startet den Upload; liefert entweder eine Kennung zum Nachfragen oder direkt das Ergebnis. */
  create(v: Video): Promise<{ containerId?: string; state: PublishState }>;
  check(containerId: string): Promise<PublishState>;
};

/** Gewählte Titelbild-Stelle, begrenzt auf die Länge des Videos: Es kann nach der Wahl gekürzt worden sein. */
const timelineSchema = z.object({
  coverMs: z.number().int().min(0),
  clips: z.array(z.object({ start: z.number(), end: z.number(), speed: z.number().positive().default(1) })),
});
export function coverMs(timeline: unknown): number | undefined {
  const parsed = timelineSchema.safeParse(timeline);
  if (!parsed.success) return undefined;
  const length = parsed.data.clips.reduce((sum, c) => sum + Math.max(0, c.end - c.start) / c.speed, 0);
  const at = Math.min(parsed.data.coverMs, Math.floor(length * 1000) - 100);
  return at > 0 ? at : undefined;
}

/** Eigene Fassung der Plattform (D-146), sonst das gemeinsame Video. */
const versionsSchema = z.object({
  versions: z.record(
    z.string(),
    z
      .object({
        on: z.boolean(),
        hook: z.string().default(''),
        path: z.string().optional(),
        seconds: z.number().optional(),
        test: z
          .object({
            on: z.boolean(),
            hook: z.string(),
            path: z.string().optional(),
            seconds: z.number().optional(),
          })
          .optional(),
      })
      .optional(),
  ),
});
type Project = { title: string; output_path: string | null; timeline_json: unknown };
export function videoFor(
  project: Project,
  platform: string,
  variant?: Variant | null,
): { path: string | null; title: string; hook?: string; coverMs?: number } {
  const parsed = versionsSchema.safeParse(project.timeline_json);
  const version = parsed.success ? parsed.data.versions[platform] : undefined;
  const { title } = project;
  // Ohne fertigen zweiten Einstieg kein Test: Sonst ginge zweimal dasselbe Video raus
  if (variant && !(version?.on && version.path && version.test?.on && version.test.path)) return { path: null, title };
  const own = variant === 'b' && version?.test ? { ...version.test, on: true } : version;
  // Ohne fertiges gemeinsames Video gilt das Projekt als nicht erstellt, auch wenn noch ein alter Verweis da ist
  if (!own?.on || !own.path || !project.output_path)
    return { path: project.output_path, title, coverMs: coverMs(project.timeline_json) };
  const chosen = z.object({ coverMs: z.number().int().positive() }).safeParse(project.timeline_json);
  const at = chosen.success ? Math.min(chosen.data.coverMs, Math.floor((own.seconds ?? 0) * 1000) - 100) : 0;
  return { path: own.path, title, hook: own.hook.slice(0, 120), coverMs: at > 0 ? at : undefined };
}

/** Der Server gibt für das Video einen Link heraus, deshalb nur aus dem eigenen Ordner (D-100). */
export const isOwnFile = (userId: string, path: string) => path.startsWith(`${userId}/`) && !path.includes('..');

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
type Deps = { admin: SupabaseClient; env: (key: string) => string | undefined; fetchImpl?: FetchLike };

export async function handlePublish(req: Request, { admin, env, fetchImpl = fetch }: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const deps = { admin, env, fetchImpl };

  /** Das am Beitrag festgelegte Konto; null = getrennt oder abgelaufen. */
  const postAccount = async (post: Post): Promise<Account | null> => {
    if (!post.social_account_id) return null;
    const { data } = await admin
      .from('social_accounts')
      .select(ACCOUNT_FIELDS)
      .eq('id', post.social_account_id)
      .eq('user_id', post.user_id)
      .eq('status', 'connected')
      .maybeSingle();
    return data as Account | null;
  };

  const publisherFor = async (platform: string, account: Account): Promise<Publisher> => {
    if (account.provider === 'tiktok_login') {
      const tiktok = await tiktokClient(deps);
      const access = await accessToken(account, deps, UPLOAD_WINDOW_MS);
      return {
        create: async (v) => ({
          containerId: await tiktok.uploadToInbox(access, v.url),
          state: { status: 'processing' },
        }),
        check: (id) => tiktok.publishState(access, id),
      };
    }

    if (account.provider === 'google') {
      const youtube = await youtubeClient(deps);
      return {
        create: async (v) => {
          const token = await accessToken(account, deps, UPLOAD_WINDOW_MS);
          const r = await youtube.upload({
            token,
            videoUrl: v.url,
            title: v.title,
            caption: v.caption,
            aiGenerated: v.aiGenerated,
            ad: v.ad,
          });
          return { state: { status: 'published', externalId: r.id, permalink: r.permalink } };
        },
        check: async () => ({ status: 'processing' }),
      };
    }

    const ig = instagramClient(account, deps);
    const access = await accessToken(account, deps, UPLOAD_WINDOW_MS);
    return {
      create: async (v) => ({
        containerId: await ig.createReelContainer(account.external_profile_id, access, {
          videoUrl: v.url,
          caption: v.caption,
          aiGenerated: v.aiGenerated,
          trial: v.trial,
          coverMs: v.coverMs,
        }),
        state: { status: 'processing' },
      }),
      check: async (id) => {
        const s = await ig.containerStatus(id, access);
        if (s.code === 'FINISHED') {
          const r = await ig.publish(account.external_profile_id, access, id);
          return { status: 'published', externalId: r.mediaId, permalink: r.permalink };
        }
        if (s.code === 'ERROR' || s.code === 'EXPIRED') return { status: 'failed', message: s.detail ?? s.code };
        return { status: 'processing' };
      },
    };
  };

  /** Ergebnis im Post-Log festhalten; der Rückgabewert geht so an die App. */
  const settle = async (postId: string, state: PublishState): Promise<Outcome> => {
    const save = async (values: Record<string, unknown>) => {
      const { error } = await admin.from('posts').update(values).eq('id', postId);
      if (error) throw error;
    };
    if (state.status === 'published') {
      await save({
        status: 'published',
        published_at: new Date().toISOString(),
        external_post_id: state.externalId,
        permalink: state.permalink,
        error: null,
      });
      return { postId, status: 'published', permalink: state.permalink };
    }
    if (state.status === 'failed') {
      await save({ status: 'failed', error: state.message });
      return { postId, status: 'failed', message: state.message };
    }
    // Entwurf liegt in der Plattform-App; „veröffentlicht“ folgt, sobald er dort gepostet wurde
    if (state.status === 'inbox') await save({ status: 'draft' });
    return { postId, status: state.status };
  };

  /** Video zur Plattform schicken. Der Post-Eintrag existiert schon und steht auf „scheduled“. */
  const upload = async (
    post: Post,
    video: { path: string; title: string; ad: boolean; coverMs?: number },
    account: Account,
  ): Promise<Outcome> => {
    try {
      if (!isOwnFile(post.user_id, video.path))
        throw new ConnectError('failed', 'Das fertige Video wurde nicht gefunden');
      const { data: signed } = await admin.storage.from('renders').createSignedUrl(video.path, 60 * 60 * 2);
      if (!signed) throw new ConnectError('failed', 'Das fertige Video wurde nicht gefunden');
      const publisher = await publisherFor(post.platform, account);
      const { containerId, state } = await publisher.create({
        url: signed.signedUrl,
        title: video.title,
        caption: post.caption,
        aiGenerated: post.ai_generated,
        trial: post.trial,
        ad: video.ad,
        coverMs: video.coverMs,
      });
      if (containerId) {
        const { error } = await admin.from('posts').update({ container_id: containerId }).eq('id', post.id);
        if (error) throw error;
      }
      return await settle(post.id, state);
    } catch (err) {
      console.error(err);
      if (err instanceof ConnectError && err.code === 'expired')
        await admin.from('social_accounts').update({ status: 'expired' }).eq('id', account.id);
      const message = String((err as Error).message ?? err);
      // Instagram nennt den Grund nicht immer, die Bedingungen stehen nur in seiner Hilfe
      const hint = post.trial ? ' (Testreels gehen nur mit öffentlichem Profikonto und genug Followern)' : '';
      return settle(post.id, { status: 'failed', message: message + hint });
    }
  };

  /** Nachfragen, ob die Plattform fertig ist; null = Konto nicht mehr verbunden. */
  const check = async (post: Post): Promise<Outcome | null> => {
    if (post.status === 'failed') return { postId: post.id, status: 'failed', message: post.error ?? undefined };
    if (post.status === 'published') return { postId: post.id, status: 'published', permalink: post.permalink };
    if (post.status === 'planned') return { postId: post.id, status: 'planned' };
    if (!post.container_id) {
      const stale = Date.now() - new Date(post.updated_at).getTime() > UPLOAD_WINDOW_MS;
      return settle(post.id, stale ? { status: 'failed', message: 'Upload abgebrochen' } : { status: 'processing' });
    }
    try {
      const account = await postAccount(post);
      if (!account) return null;
      return await settle(post.id, await (await publisherFor(post.platform, account)).check(post.container_id));
    } catch (err) {
      // Vorübergehender Fehler beim Nachfragen: Post nicht als fehlgeschlagen markieren
      console.error(err);
      return { postId: post.id, status: post.status === 'draft' ? 'inbox' : 'processing' };
    }
  };

  const findProject = async (userId: string, projectId: string | null) => {
    if (!projectId) return null;
    const { data } = await admin
      .from('projects')
      .select('id, title, output_path, brand_id, timeline_json')
      .eq('id', projectId)
      .eq('user_id', userId)
      .maybeSingle();
    return data;
  };

  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret) {
    const { data: valid, error } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
    if (error || valid !== true) return json({ error: 'unauthorized' }, 401);
    // Erst offene Uploads abschließen, dann neue starten
    const { data: open } = await admin
      .from('posts')
      .select(POST_FIELDS)
      .eq('status', 'scheduled')
      .eq('method', 'api')
      .not('scheduled_at', 'is', null)
      .order('scheduled_at')
      .limit(PER_RUN);
    const checked = await Promise.all(((open ?? []) as Post[]).map(check));
    const { data: due, error: dueError } = await admin.rpc('claim_due_posts', { p_limit: PER_RUN });
    if (dueError) throw dueError;
    const started = await Promise.all(
      ((due ?? []) as Post[]).map(async (post) => {
        const project = await findProject(post.user_id, post.project_id);
        const video = project ? videoFor(project, post.platform, post.variant) : null;
        const path = video?.path ?? post.video_path;
        const account = await postAccount(post);
        if (!account) return settle(post.id, { status: 'failed', message: 'Das Konto ist nicht mehr verbunden' });
        if (!path) return settle(post.id, { status: 'failed', message: 'Das fertige Video wurde nicht gefunden' });
        return upload(
          post,
          { path, title: video?.title ?? '', ad: isAd(project?.timeline_json), coverMs: video?.coverMs },
          account,
        );
      }),
    );
    return json({ checked: checked.length, started: started.length });
  }

  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
  const userId = auth.user.id;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);
  const body = parsed.data;

  if (body.action === 'cancel') {
    const { data: gone, error } = await admin
      .from('posts')
      .delete()
      .eq('id', body.postId)
      .eq('user_id', userId)
      .eq('status', 'planned')
      .select('project_id')
      .maybeSingle();
    if (error) return json({ error: 'not_saved' }, 500);
    if (gone?.project_id) {
      // Doch nicht gepostet: zählt nicht, außer das Video ging schon woanders raus
      const { data: rest } = await admin
        .from('posts')
        .select('id')
        .eq('user_id', userId)
        .eq('project_id', gone.project_id)
        .eq('method', 'api')
        .limit(1)
        .maybeSingle();
      if (!rest) await admin.rpc('refund_usage', { uid: userId, p_kind: 'post', p_ref: gone.project_id });
    }
    return json({ ok: true });
  }

  if (body.action === 'create' || body.action === 'plan') {
    if (body.platform !== 'instagram' && (body.trial || body.variant)) return json({ error: 'invalid_body' }, 400);
    const variant = body.variant ?? null;
    const project = await findProject(userId, body.projectId);
    const video = project && videoFor(project, body.platform, variant);
    if (!project || !video?.path || !isOwnFile(userId, video.path)) return json({ error: 'no_video' }, 409);
    const { data: accounts, error: accountsError } = await admin
      .from('social_accounts')
      .select(ACCOUNT_FIELDS)
      .eq('user_id', userId)
      .eq('platform', body.platform);
    if (accountsError) throw accountsError;
    const { data: brand } = await admin
      .from('brands')
      .select('language')
      .eq('id', project.brand_id)
      .eq('user_id', userId)
      .maybeSingle();
    const choice = chooseAccount((accounts ?? []) as Account[], {
      accountId: body.accountId,
      language: brand?.language ?? null,
    });
    if ('error' in choice) return json({ error: choice.error }, 412);
    const { account } = choice;
    const posts = () =>
      admin
        .from('posts')
        .select('id, variant, status, video_path, permalink, updated_at')
        .eq('user_id', userId)
        .eq('project_id', project.id)
        .eq('platform', body.platform);
    const values = {
      user_id: userId,
      brand_id: project.brand_id,
      project_id: project.id,
      social_account_id: account.id,
      ai_generated: body.aiGenerated,
      trial: body.trial || !!variant,
      variant,
      hook: video.hook ?? null,
      platform: body.platform,
      method: 'api',
      // Bezahlte Videos gehen nie ohne Kennzeichnung raus, auch wenn die KI die Caption umgeschrieben hat (D-150)
      caption: isAd(project.timeline_json) ? withAdLabel(body.caption) : body.caption,
      video_path: video.path,
    };
    const { data: waiting } = await posts().eq('status', 'planned');
    const plannedPosts = (waiting ?? []) as { id: string; variant: Variant | null }[];
    const planned = plannedPosts.find((p) => (p.variant ?? null) === variant);
    /** Ein Hook-Test ersetzt den normalen Termin und umgekehrt, sonst ginge das Video zusätzlich raus */
    const replaced = plannedPosts.filter((p) => !p.variant !== !variant).map((p) => p.id);
    const dropPlanned = async (ids: string[]) => {
      if (!ids.length) return true;
      const { error } = await admin.from('posts').delete().in('id', ids).eq('status', 'planned');
      return !error;
    };

    // Ein Video zählt einmal, egal auf wie vielen Plattformen (D-084)
    const withinLimit = async () => {
      const { data, error } = await admin.rpc('consume_usage', { uid: userId, p_kind: 'post', p_ref: project.id });
      if (error) throw error;
      return (data as { allowed: boolean }).allowed;
    };

    if (body.action === 'plan') {
      const at = new Date(body.at).getTime();
      if (at < Date.now() || at > Date.now() + MAX_PLAN_MS) return json({ error: 'invalid_time' }, 400);
      if (!(await withinLimit())) return json({ error: 'plan_limit' }, 402);
      if (!(await dropPlanned(replaced))) return json({ error: 'not_saved' }, 500);
      const next = { ...values, status: 'planned', scheduled_at: new Date(at).toISOString() };
      // Schon geplant: denselben Eintrag verschieben
      const { data, error } = await (
        planned
          ? admin.from('posts').update(next).eq('id', planned.id).eq('status', 'planned')
          : admin.from('posts').insert(next)
      )
        .select('id')
        .single();
      return error || !data ? json({ error: 'not_saved' }, 500) : json({ postId: data.id, status: 'planned' });
    }

    const { data: uploading } = await posts()
      .eq('method', 'api')
      .eq('status', 'scheduled')
      .gt('updated_at', new Date(Date.now() - UPLOAD_WINDOW_MS).toISOString());
    // Die beiden Einstiege eines Tests laufen nebeneinander, alles andere schließt sich aus
    const running = ((uploading ?? []) as { id: string; variant: Variant | null }[]).find(
      (p) => !p.variant || !variant || p.variant === variant,
    );
    if (running) return json({ postId: running.id, status: 'processing' });
    if (variant) {
      // Zweiter Versuch, wenn nur ein Einstieg durchkam: der andere geht nicht noch einmal raus
      const { data: done } = await posts()
        .eq('variant', variant)
        .eq('video_path', video.path)
        .eq('status', 'published')
        .limit(1)
        .maybeSingle();
      if (done) return json({ postId: done.id, status: 'published', permalink: done.permalink });
    }
    if (!(await withinLimit())) return json({ error: 'plan_limit' }, 402);
    // Doch sofort posten: der geplante Termin entfällt, sonst ginge das Video doppelt raus
    if (!(await dropPlanned([...replaced, ...(planned ? [planned.id] : [])]))) return json({ error: 'not_saved' }, 500);
    const { data: post, error } = await admin
      .from('posts')
      .insert({ ...values, status: 'scheduled' })
      .select(POST_FIELDS)
      .single();
    if (error || !post) return json({ error: 'not_saved' }, 500);
    return json(await upload(post as Post, { ...video, path: video.path, ad: isAd(project.timeline_json) }, account));
  }

  const { data: post } = await admin
    .from('posts')
    .select(POST_FIELDS)
    .eq('id', body.postId)
    .eq('user_id', userId)
    .eq('method', 'api')
    .maybeSingle();
  if (!post) return json({ error: 'not_found' }, 404);
  const outcome = await check(post as Post);
  return outcome ? json(outcome) : json({ error: 'not_connected' }, 412);
}
