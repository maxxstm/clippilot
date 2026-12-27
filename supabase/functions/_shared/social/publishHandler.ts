/**
 * Fertiges Video auf einer verbundenen Plattform veröffentlichen (D-055); Aufruf über die Edge Function publish-post.
 * {action:'create', projectId, platform, caption, accountId?, aiGenerated?} → Eintrag anlegen und hochladen
 * {action:'plan', …, at}      → Beitrag für später vormerken (D-065)
 * {action:'cancel', postId}   → geplanten Beitrag streichen
 * {action:'check', postId}    → Verarbeitung prüfen und Status fortschreiben
 * Cron (x-cron-secret)        → fällige Beiträge hochladen und offene Uploads abschließen
 * Das Konto steht ab dem Anlegen am Beitrag fest; Hochladen und Nachfragen nutzen genau dieses (D-072).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../http.ts';
import { getAppSecret } from '../secrets.ts';
import { chooseAccount } from './account.ts';
import { ConnectError } from './connectError.ts';
import { IG_PROVIDERS, igHost, InstagramClient } from './instagram.ts';
import type { PublishState } from './publishState.ts';
import { TikTokClient } from './tiktok.ts';
import { YouTubeClient } from './youtube.ts';

const target = {
  projectId: z.uuid(),
  platform: z.enum(['instagram', 'tiktok', 'youtube']),
  caption: z.string().max(2200),
  accountId: z.uuid().optional(),
  aiGenerated: z.boolean().default(false),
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
/** Instagram-Token rechtzeitig verlängern: 60 Tage gültig, bei jedem Posten ab 10 Tagen Alter erneuert */
const IG_RENEW_BELOW_MS = 50 * 86_400_000;
const PER_RUN = 5;

type Account = {
  id: string;
  provider: string;
  external_profile_id: string;
  language: string | null;
  status: string;
};
const ACCOUNT_FIELDS = 'id, provider, external_profile_id, language, status';
type Post = {
  id: string;
  user_id: string;
  social_account_id: string | null;
  ai_generated: boolean;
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
  'id, user_id, social_account_id, ai_generated, project_id, platform, status, caption, video_path, container_id, permalink, error, updated_at';
type Video = { url: string; title: string; caption: string; aiGenerated: boolean };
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

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
type Deps = { admin: SupabaseClient; env: (key: string) => string | undefined; fetchImpl?: FetchLike };

export async function handlePublish(req: Request, { admin, env, fetchImpl = fetch }: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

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

  const tokens = async (account: Account) => {
    const { data } = await admin
      .from('social_tokens')
      .select('access_token, refresh_token, expires_at, updated_at')
      .eq('social_account_id', account.id)
      .maybeSingle();
    if (!data) throw new ConnectError('expired');
    return data;
  };
  const saveToken = (account: Account, access: string, expiresIn: number, refresh?: string) =>
    admin
      .from('social_tokens')
      .update({
        access_token: access,
        expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
        ...(refresh ? { refresh_token: refresh } : {}),
      })
      .eq('social_account_id', account.id);

  const publisherFor = async (platform: string, account: Account): Promise<Publisher> => {
    if (account.provider === 'tiktok_login') {
      const clientKey = await getAppSecret(admin, 'tiktok_client_key', env);
      const clientSecret = await getAppSecret(admin, 'tiktok_client_secret', env);
      if (!clientKey || !clientSecret) throw new ConnectError('needs_setup');
      const tiktok = new TikTokClient({ clientKey, clientSecret, redirectUri: '' }, fetchImpl);
      const tok = await tokens(account);
      let access = tok.access_token as string;
      // Zugriff gilt 24 Stunden; kurz vor Ablauf erneuern (auch das Refresh-Token kann sich dabei ändern)
      if (!tok.expires_at || new Date(tok.expires_at).getTime() < Date.now() + UPLOAD_WINDOW_MS) {
        if (!tok.refresh_token) throw new ConnectError('expired');
        const fresh = await tiktok.refresh(tok.refresh_token);
        const { error } = await saveToken(account, fresh.accessToken, fresh.expiresIn, fresh.refreshToken);
        if (error) throw error;
        access = fresh.accessToken;
      }
      return {
        create: async (v) => ({
          containerId: await tiktok.uploadToInbox(access, v.url),
          state: { status: 'processing' },
        }),
        check: (id) => tiktok.publishState(access, id),
      };
    }

    if (account.provider === 'google') {
      const clientId = await getAppSecret(admin, 'google_client_id', env);
      const clientSecret = await getAppSecret(admin, 'google_client_secret', env);
      if (!clientId || !clientSecret) throw new ConnectError('needs_setup');
      const youtube = new YouTubeClient({ clientId, clientSecret, redirectUri: '' }, fetchImpl);
      return {
        create: async (v) => {
          const tok = await tokens(account);
          if (!tok.refresh_token) throw new ConnectError('expired');
          const fresh = await youtube.refresh(tok.refresh_token);
          await saveToken(account, fresh.accessToken, fresh.expiresIn);
          const r = await youtube.upload({
            token: fresh.accessToken,
            videoUrl: v.url,
            title: v.title,
            caption: v.caption,
            aiGenerated: v.aiGenerated,
          });
          return { state: { status: 'published', externalId: r.id, permalink: r.permalink } };
        },
        check: async () => ({ status: 'processing' }),
      };
    }

    // Alte Instagram-Anmeldung (vor D-057): Token passt nicht zur heutigen Schnittstelle
    const host = igHost(account.provider);
    if (!host) throw new ConnectError('expired');
    const ig = new InstagramClient({ appId: '', appSecret: '', configId: '', redirectUri: '' }, fetchImpl, host);
    const tok = await tokens(account);
    let access = tok.access_token as string;
    const left = tok.expires_at ? new Date(tok.expires_at).getTime() - Date.now() : Infinity;
    if (left < 0) throw new ConnectError('expired');
    if (account.provider === IG_PROVIDERS.instagram && left < IG_RENEW_BELOW_MS) {
      try {
        const fresh = await InstagramClient.refreshToken(access, fetchImpl);
        const { error } = await saveToken(account, fresh.accessToken, fresh.expiresIn);
        if (error) throw error;
        access = fresh.accessToken;
      } catch (err) {
        // Das bisherige Token gilt noch, beim nächsten Posten wird es wieder versucht
        console.warn('Instagram-Token nicht verlängert', err);
      }
    }
    return {
      create: async (v) => ({
        containerId: await ig.createReelContainer(account.external_profile_id, access, {
          videoUrl: v.url,
          caption: v.caption,
          aiGenerated: v.aiGenerated,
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
  const upload = async (post: Post, video: { path: string; title: string }, account: Account): Promise<Outcome> => {
    try {
      const { data: signed } = await admin.storage.from('renders').createSignedUrl(video.path, 60 * 60 * 2);
      if (!signed) throw new ConnectError('failed', 'Das fertige Video wurde nicht gefunden');
      const publisher = await publisherFor(post.platform, account);
      const { containerId, state } = await publisher.create({
        url: signed.signedUrl,
        title: video.title,
        caption: post.caption,
        aiGenerated: post.ai_generated,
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
      return settle(post.id, { status: 'failed', message: String((err as Error).message ?? err) });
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
      .select('id, title, output_path, brand_id')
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
        const path = project?.output_path ?? post.video_path;
        const account = await postAccount(post);
        if (!account) return settle(post.id, { status: 'failed', message: 'Das Konto ist nicht mehr verbunden' });
        if (!path) return settle(post.id, { status: 'failed', message: 'Das fertige Video wurde nicht gefunden' });
        return upload(post, { path, title: project?.title ?? '' }, account);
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
    const { error } = await admin
      .from('posts')
      .delete()
      .eq('id', body.postId)
      .eq('user_id', userId)
      .eq('status', 'planned');
    return error ? json({ error: 'not_saved' }, 500) : json({ ok: true });
  }

  if (body.action === 'create' || body.action === 'plan') {
    const project = await findProject(userId, body.projectId);
    if (!project?.output_path) return json({ error: 'no_video' }, 409);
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
      admin.from('posts').select('id').eq('user_id', userId).eq('project_id', project.id).eq('platform', body.platform);
    const values = {
      user_id: userId,
      brand_id: project.brand_id,
      project_id: project.id,
      social_account_id: account.id,
      ai_generated: body.aiGenerated,
      platform: body.platform,
      method: 'api',
      caption: body.caption,
      video_path: project.output_path,
    };
    const { data: planned } = await posts().eq('status', 'planned').maybeSingle();

    if (body.action === 'plan') {
      const at = new Date(body.at).getTime();
      if (at < Date.now() || at > Date.now() + MAX_PLAN_MS) return json({ error: 'invalid_time' }, 400);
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

    const { data: running } = await posts()
      .eq('method', 'api')
      .eq('status', 'scheduled')
      .gt('updated_at', new Date(Date.now() - UPLOAD_WINDOW_MS).toISOString())
      .limit(1)
      .maybeSingle();
    if (running) return json({ postId: running.id, status: 'processing' });
    // Doch sofort posten: der geplante Termin entfällt, sonst ginge das Video doppelt raus
    if (planned) {
      const { error } = await admin.from('posts').delete().eq('id', planned.id).eq('status', 'planned');
      if (error) return json({ error: 'not_saved' }, 500);
    }
    const { data: post, error } = await admin
      .from('posts')
      .insert({ ...values, status: 'scheduled' })
      .select(POST_FIELDS)
      .single();
    if (error || !post) return json({ error: 'not_saved' }, 500);
    return json(await upload(post as Post, { path: project.output_path, title: project.title }, account));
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
