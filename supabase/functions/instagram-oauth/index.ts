// Edge Function: Instagram verbinden (Business Login for Instagram).
// POST (mit Nutzer-JWT) {returnTo} → {url} zum Anmelden bei Instagram
// GET  ?code&state (Rücksprung von Instagram) → Token speichern → zurück in die App
import { createClient } from '@supabase/supabase-js';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { InstagramClient } from '../_shared/social/instagram.ts';
import { safeReturnUrl, signState, verifyState } from '../_shared/social/state.ts';

function back(ret: string, status: string): Response {
  return new Response(null, { status: 302, headers: { Location: `${ret}/connections?instagram=${status}` } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const env = (k: string) => Deno.env.get(k);

  const appId = await getAppSecret(admin, 'instagram_app_id', env);
  const appSecret = await getAppSecret(admin, 'instagram_app_secret', env);
  const redirectUri = `${url}/functions/v1/instagram-oauth`;
  const allowed = (env('APP_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (req.method === 'POST') {
    const token = bearer(req);
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: 'unauthorized' }, 401);
    if (!appId || !appSecret) return json({ error: 'not_configured' }, 412);
    const body = (await req.json().catch(() => ({}))) as { returnTo?: string };
    const ret = safeReturnUrl(body.returnTo, allowed);
    if (!ret) return json({ error: 'invalid_return' }, 400);
    const state = await signState({ uid: data.user.id, ret, exp: Date.now() + 15 * 60 * 1000 }, appSecret);
    const ig = new InstagramClient({ appId, appSecret, redirectUri });
    return json({ url: ig.authorizeUrl(state) });
  }

  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  const params = new URL(req.url).searchParams;
  if (!appId || !appSecret) return json({ error: 'not_configured' }, 412);
  const state = await verifyState(params.get('state') ?? '', appSecret);
  if (!state) return json({ error: 'invalid_state' }, 400);
  const code = params.get('code');
  if (!code) return back(state.ret, 'abgebrochen');

  try {
    const ig = new InstagramClient({ appId, appSecret, redirectUri });
    const result = await ig.exchangeCode(code);
    const { data: account, error: accError } = await admin
      .from('social_accounts')
      .upsert(
        {
          user_id: state.uid,
          platform: 'instagram',
          provider: 'instagram_login',
          external_profile_id: String(result.userId),
          display_name: result.username,
          status: 'connected',
        },
        { onConflict: 'user_id,platform,provider,external_profile_id' },
      )
      .select('id')
      .single();
    if (accError || !account) throw accError ?? new Error('Konto nicht gespeichert');
    const { error: tokError } = await admin.from('social_tokens').upsert({
      social_account_id: account.id,
      user_id: state.uid,
      access_token: result.accessToken,
      expires_at: new Date(Date.now() + result.expiresIn * 1000).toISOString(),
    });
    if (tokError) throw tokError;
    return back(state.ret, 'verbunden');
  } catch (err) {
    console.error('Instagram-Verbindung fehlgeschlagen', err);
    return back(state.ret, 'fehler');
  }
});
