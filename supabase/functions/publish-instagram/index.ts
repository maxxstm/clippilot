// Edge Function: fertiges Video als Reel auf Instagram veröffentlichen.
// {action:'create', projectId, caption} → Upload starten, Post-Eintrag anlegen
// {action:'check', postId}             → Verarbeitung prüfen, bei Fertigstellung veröffentlichen
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { InstagramClient, needsRefresh } from '../_shared/social/instagram.ts';

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), projectId: z.uuid(), caption: z.string().max(2200) }),
  z.object({ action: z.literal('check'), postId: z.uuid() }),
]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const env = (k: string) => Deno.env.get(k);

  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
  const userId = auth.user.id;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);

  const appId = await getAppSecret(admin, 'instagram_app_id', env);
  const appSecret = await getAppSecret(admin, 'instagram_app_secret', env);
  if (!appId || !appSecret) return json({ error: 'not_configured' }, 412);
  const ig = new InstagramClient({ appId, appSecret, redirectUri: `${url}/functions/v1/instagram-oauth` });

  // Verbundenes Konto + Token
  const { data: account } = await admin
    .from('social_accounts')
    .select('id, external_profile_id, status')
    .eq('user_id', userId)
    .eq('platform', 'instagram')
    .eq('status', 'connected')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!account?.external_profile_id) return json({ error: 'not_connected' }, 412);
  const { data: tok } = await admin
    .from('social_tokens')
    .select('access_token, expires_at, updated_at')
    .eq('social_account_id', account.id)
    .maybeSingle();
  if (!tok) return json({ error: 'not_connected' }, 412);
  let accessToken = tok.access_token as string;
  if (needsRefresh(tok.expires_at ? new Date(tok.expires_at) : null, new Date(tok.updated_at))) {
    try {
      const r = await ig.refresh(accessToken);
      accessToken = r.access_token;
      await admin
        .from('social_tokens')
        .update({ access_token: r.access_token, expires_at: new Date(Date.now() + r.expires_in * 1000).toISOString() })
        .eq('social_account_id', account.id);
    } catch (err) {
      console.warn('Token-Erneuerung fehlgeschlagen', err);
    }
  }
  if (tok.expires_at && new Date(tok.expires_at) < new Date()) {
    await admin.from('social_accounts').update({ status: 'expired' }).eq('id', account.id);
    return json({ error: 'token_expired' }, 412);
  }

  const body = parsed.data;
  if (body.action === 'create') {
    const { data: project } = await admin
      .from('projects')
      .select('id, output_path, brand_id')
      .eq('id', body.projectId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!project?.output_path) return json({ error: 'no_video' }, 409);
    const { data: signed, error: signError } = await admin.storage
      .from('renders')
      .createSignedUrl(project.output_path, 60 * 60 * 2);
    if (signError || !signed) return json({ error: 'sign_failed' }, 500);
    try {
      const containerId = await ig.createReelContainer(
        account.external_profile_id,
        accessToken,
        signed.signedUrl,
        body.caption,
      );
      const { data: post, error } = await admin
        .from('posts')
        .insert({
          user_id: userId,
          brand_id: project.brand_id,
          project_id: project.id,
          platform: 'instagram',
          status: 'scheduled',
          method: 'api',
          caption: body.caption,
          video_path: project.output_path,
          container_id: containerId,
        })
        .select('id')
        .single();
      if (error || !post) throw error ?? new Error('Post nicht gespeichert');
      return json({ postId: post.id, status: 'processing' });
    } catch (err) {
      console.error(err);
      return json({ error: 'instagram_failed', message: String((err as Error).message ?? err) }, 502);
    }
  }

  // check
  const { data: post } = await admin
    .from('posts')
    .select('id, status, container_id, permalink')
    .eq('id', body.postId)
    .eq('user_id', userId)
    .eq('method', 'api')
    .maybeSingle();
  if (!post?.container_id) return json({ error: 'not_found' }, 404);
  if (post.status === 'published') return json({ status: 'published', permalink: post.permalink });
  if (post.status === 'failed') return json({ status: 'failed' });
  try {
    const status = await ig.containerStatus(post.container_id, accessToken);
    if (status.code === 'FINISHED') {
      const r = await ig.publish(account.external_profile_id, accessToken, post.container_id);
      await admin
        .from('posts')
        .update({
          status: 'published',
          published_at: new Date().toISOString(),
          external_post_id: r.mediaId,
          permalink: r.permalink,
          error: null,
        })
        .eq('id', post.id);
      return json({ status: 'published', permalink: r.permalink });
    }
    if (status.code === 'ERROR' || status.code === 'EXPIRED') {
      await admin
        .from('posts')
        .update({ status: 'failed', error: status.detail ?? status.code })
        .eq('id', post.id);
      return json({ status: 'failed', message: status.detail });
    }
    return json({ status: 'processing' });
  } catch (err) {
    console.error(err);
    return json({ error: 'instagram_failed', message: String((err as Error).message ?? err) }, 502);
  }
});
