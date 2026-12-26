// Edge Function: fertiges Video auf einer verbundenen Plattform veröffentlichen (D-055).
// {action:'create', projectId, platform, caption} → Post-Eintrag anlegen und hochladen
// {action:'check', postId}                        → Verarbeitung prüfen und Status fortschreiben
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { ConnectError } from '../_shared/social/connectError.ts';
import { InstagramClient, needsRefresh } from '../_shared/social/instagram.ts';
import type { PublishState } from '../_shared/social/publishState.ts';
import { TikTokClient } from '../_shared/social/tiktok.ts';
import { YouTubeClient } from '../_shared/social/youtube.ts';

const bodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create'),
    projectId: z.uuid(),
    platform: z.enum(['instagram', 'tiktok', 'youtube']),
    caption: z.string().max(2200),
  }),
  z.object({ action: z.literal('check'), postId: z.uuid() }),
]);
/** So lange gilt ein laufender Upload als aktiv: kein zweiter Post, danach gilt er als abgebrochen. */
const UPLOAD_WINDOW_MS = 10 * 60_000;

type Account = { id: string; provider: string; external_profile_id: string };
type Video = { url: string; title: string; caption: string; postId: string };
type Publisher = {
  /** Startet den Upload; liefert entweder eine Kennung zum Nachfragen oder direkt das Ergebnis. */
  create(v: Video): Promise<{ containerId?: string; state: PublishState }>;
  check(containerId: string): Promise<PublishState>;
};

const env = (k: string) => Deno.env.get(k);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
  const userId = auth.user.id;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);
  const body = parsed.data;

  const findAccount = async (platform: string) => {
    const { data } = await admin
      .from('social_accounts')
      .select('id, provider, external_profile_id')
      .eq('user_id', userId)
      .eq('platform', platform)
      .eq('status', 'connected')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.external_profile_id ? (data as Account) : null;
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
      const tiktok = new TikTokClient({ clientKey, clientSecret, redirectUri: '' });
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
      const youtube = new YouTubeClient({ clientId, clientSecret, redirectUri: '' });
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
          });
          return { state: { status: 'published', externalId: r.id, permalink: r.permalink } };
        },
        check: async () => ({ status: 'processing' }),
      };
    }

    const appId = await getAppSecret(admin, 'instagram_app_id', env);
    const appSecret = await getAppSecret(admin, 'instagram_app_secret', env);
    if (!appId || !appSecret) throw new ConnectError('needs_setup');
    const ig = new InstagramClient({ appId, appSecret, redirectUri: '' });
    const tok = await tokens(account);
    let access = tok.access_token as string;
    if (tok.expires_at && new Date(tok.expires_at) < new Date()) throw new ConnectError('expired');
    if (needsRefresh(tok.expires_at ? new Date(tok.expires_at) : null, new Date(tok.updated_at))) {
      try {
        const r = await ig.refresh(access);
        access = r.access_token;
        await saveToken(account, r.access_token, r.expires_in);
      } catch (err) {
        console.warn('Token-Erneuerung fehlgeschlagen', err);
      }
    }
    return {
      create: async (v) => ({
        containerId: await ig.createReelContainer(account.external_profile_id, access, v.url, v.caption),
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

  /** Ergebnis im Post-Log festhalten und an die App melden. */
  const settle = async (postId: string, state: PublishState) => {
    if (state.status === 'published') {
      const { error } = await admin
        .from('posts')
        .update({
          status: 'published',
          published_at: new Date().toISOString(),
          external_post_id: state.externalId,
          permalink: state.permalink,
          error: null,
        })
        .eq('id', postId);
      if (error) throw error;
      return json({ postId, status: 'published', permalink: state.permalink });
    }
    if (state.status === 'failed') {
      await admin.from('posts').update({ status: 'failed', error: state.message }).eq('id', postId);
      return json({ postId, status: 'failed', message: state.message });
    }
    if (state.status === 'inbox') {
      // Entwurf liegt in der Plattform-App; „veröffentlicht“ folgt, sobald er dort gepostet wurde
      await admin.from('posts').update({ status: 'draft' }).eq('id', postId);
      return json({ postId, status: 'inbox' });
    }
    return json({ postId, status: 'processing' });
  };

  if (body.action === 'create') {
    const account = await findAccount(body.platform);
    if (!account) return json({ error: 'not_connected' }, 412);
    const { data: project } = await admin
      .from('projects')
      .select('id, title, output_path, brand_id')
      .eq('id', body.projectId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!project?.output_path) return json({ error: 'no_video' }, 409);

    const { data: running } = await admin
      .from('posts')
      .select('id')
      .eq('user_id', userId)
      .eq('project_id', project.id)
      .eq('platform', body.platform)
      .eq('method', 'api')
      .eq('status', 'scheduled')
      .gt('created_at', new Date(Date.now() - UPLOAD_WINDOW_MS).toISOString())
      .limit(1)
      .maybeSingle();
    if (running) return json({ postId: running.id, status: 'processing' });

    const { data: signed } = await admin.storage.from('renders').createSignedUrl(project.output_path, 60 * 60 * 2);
    if (!signed) return json({ error: 'sign_failed' }, 500);
    const { data: post, error } = await admin
      .from('posts')
      .insert({
        user_id: userId,
        brand_id: project.brand_id,
        project_id: project.id,
        platform: body.platform,
        status: 'scheduled',
        method: 'api',
        caption: body.caption,
        video_path: project.output_path,
      })
      .select('id')
      .single();
    if (error || !post) return json({ error: 'not_saved' }, 500);

    try {
      const publisher = await publisherFor(body.platform, account);
      const { containerId, state } = await publisher.create({
        url: signed.signedUrl,
        title: project.title,
        caption: body.caption,
        postId: post.id,
      });
      if (containerId) {
        const { error: saveError } = await admin.from('posts').update({ container_id: containerId }).eq('id', post.id);
        if (saveError) throw saveError;
      }
      return await settle(post.id, state);
    } catch (err) {
      console.error(err);
      if (err instanceof ConnectError && err.code === 'expired')
        await admin.from('social_accounts').update({ status: 'expired' }).eq('id', account.id);
      return settle(post.id, { status: 'failed', message: String((err as Error).message ?? err) });
    }
  }

  const { data: post } = await admin
    .from('posts')
    .select('id, platform, status, container_id, permalink, error, created_at')
    .eq('id', body.postId)
    .eq('user_id', userId)
    .eq('method', 'api')
    .maybeSingle();
  if (!post) return json({ error: 'not_found' }, 404);
  if (post.status === 'failed') return json({ postId: post.id, status: 'failed', message: post.error });
  if (post.status === 'published') return json({ postId: post.id, status: 'published', permalink: post.permalink });
  if (!post.container_id) {
    const stale = Date.now() - new Date(post.created_at).getTime() > UPLOAD_WINDOW_MS;
    return settle(post.id, stale ? { status: 'failed', message: 'Upload abgebrochen' } : { status: 'processing' });
  }
  try {
    const account = await findAccount(post.platform);
    if (!account) return json({ error: 'not_connected' }, 412);
    const state = await (await publisherFor(post.platform, account)).check(post.container_id);
    return await settle(post.id, state);
  } catch (err) {
    // Vorübergehender Fehler beim Nachfragen: Post nicht als fehlgeschlagen markieren
    console.error(err);
    return json({ postId: post.id, status: post.status === 'draft' ? 'inbox' : 'processing' });
  }
});
