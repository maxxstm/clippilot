// Edge Function: Plattformen verbinden (geführter Ablauf, D-055).
// POST {action:'start', platform, returnTo}  → {url} zum Anmelden
// POST {action:'finish', code, state}        → Anmeldung abschließen, nur im selben Konto, das sie begonnen hat (D-100)
// POST {action:'verify', service, …}         → Schlüssel beim Anbieter prüfen, bevor die App ihn speichert
// POST {action:'token', token, accountId?}   → eigenes Instagram mit einem Token aus dem Meta-Dashboard verbinden (D-067);
//                                              bei mehreren Konten kommt erst {choices} zurück (D-072)
// POST {action:'disconnect', accountId}      → beim Anbieter abmelden und Konto entfernen
// POST {action:'avatar', accountId}          → Profilbild des Kontos als {image} für die Nische (D-103)
// GET  (Rücksprung vom Anbieter)             → zurück in die App, die mit 'finish' abschließt
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { accountAvatar } from '../_shared/social/avatar.ts';
import { ConnectError, connectErrorCode, type ConnectErrorCode } from '../_shared/social/connectError.ts';
import { coverFolder } from '../_shared/social/insightsHandler.ts';
import { InstagramClient } from '../_shared/social/instagram.ts';
import { appOrigins, safeReturnUrl, signState, verifyState } from '../_shared/social/state.ts';
import { TikTokClient } from '../_shared/social/tiktok.ts';
import { YouTubeClient } from '../_shared/social/youtube.ts';

const platformSchema = z.enum(['instagram', 'tiktok', 'youtube']);
type Platform = z.infer<typeof platformSchema>;

const key = z.string().trim().min(4).max(500);
const bodySchema = z.union([
  z.object({
    action: z.literal('start'),
    platform: platformSchema,
    returnTo: z.string().max(500),
    handoff: z.boolean().default(false),
  }),
  z.object({ action: z.literal('finish'), code: z.string().min(1).max(4000), state: z.string().min(1).max(4000) }),
  z.object({ action: z.literal('verify'), service: z.enum(['gemini', 'apify']), id: key }),
  z.object({ action: z.literal('verify'), service: platformSchema, id: key, secret: key }),
  z.object({
    action: z.literal('token'),
    platform: z.literal('instagram'),
    token: z.string().trim().min(40).max(1000),
    accountId: z
      .string()
      .regex(/^\d{1,30}$/)
      .optional(),
  }),
  z.object({ action: z.literal('disconnect'), accountId: z.uuid() }),
  z.object({ action: z.literal('avatar'), accountId: z.uuid() }),
]);

const env = (k: string) => Deno.env.get(k);

function back(ret: string, platform: string, code?: ConnectErrorCode): Response {
  const q = new URLSearchParams({ result: code ?? 'connected' });
  return new Response(null, { status: 302, headers: { Location: `${ret}/connect/${platform}?${q}` } });
}

type NewAccount = { platform: Platform; provider: string; externalId: string; name: string };

async function saveAccount(
  admin: SupabaseClient,
  userId: string,
  a: NewAccount,
  tokens: { access: string; refresh?: string; expiresAt: Date | null },
) {
  const { data, error } = await admin
    .from('social_accounts')
    .upsert(
      {
        user_id: userId,
        platform: a.platform,
        provider: a.provider,
        external_profile_id: a.externalId,
        display_name: a.name,
        status: 'connected',
      },
      { onConflict: 'user_id,platform,provider,external_profile_id' },
    )
    .select('id')
    .single();
  if (error || !data) throw error ?? new Error('Konto nicht gespeichert');
  const { error: tokenError } = await admin.from('social_tokens').upsert({
    social_account_id: data.id,
    user_id: userId,
    access_token: tokens.access,
    refresh_token: tokens.refresh ?? null,
    expires_at: tokens.expiresAt?.toISOString() ?? null,
  });
  if (tokenError) throw tokenError;
}

/** Mit dem Konto gehen auch die kopierten Vorschaubilder aus Insights (D-078). */
async function removeCovers(admin: SupabaseClient, accountId: string) {
  const bucket = admin.storage.from('reel-media');
  const { data } = await bucket.list(coverFolder(accountId), { limit: 1000 });
  if (data?.length) await bucket.remove(data.map((f) => `${coverFolder(accountId)}/${f.name}`));
}

const inSeconds = (s: number) => new Date(Date.now() + s * 1000);

type Keys = { id: string; secret: string; config?: string };
/** Welche App-Schlüssel zu welcher Plattform gehören (hinterlegt vom Betreiber). */
const KEY_NAMES = {
  instagram: ['instagram_app_id', 'instagram_app_secret'],
  tiktok: ['tiktok_client_key', 'tiktok_client_secret'],
  youtube: ['google_client_id', 'google_client_secret'],
} as const;

function clients(redirectUri: string) {
  return {
    instagram: (k: Keys) =>
      new InstagramClient({ appId: k.id, appSecret: k.secret, configId: k.config ?? '', redirectUri }),
    tiktok: (k: Keys) => new TikTokClient({ clientKey: k.id, clientSecret: k.secret, redirectUri }),
    youtube: (k: Keys) => new YouTubeClient({ clientId: k.id, clientSecret: k.secret, redirectUri }),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
  const redirectUri = `${url}/functions/v1/social-connect`;

  const client = clients(redirectUri);
  const keys = async (platform: Platform): Promise<Keys> => {
    const [idName, secretName] = KEY_NAMES[platform];
    const id = await getAppSecret(admin, idName, env);
    const secret = await getAppSecret(admin, secretName, env);
    if (!id || !secret) throw new ConnectError('needs_setup');
    if (platform !== 'instagram') return { id, secret };
    const config = await getAppSecret(admin, 'instagram_config_id', env);
    if (!config) throw new ConnectError('needs_setup');
    return { id, secret, config };
  };

  /** Code des Anbieters einlösen und die freigegebenen Konten speichern. */
  const connectWithCode = async (userId: string, platform: Platform, code: string) => {
    const k = await keys(platform);
    if (platform === 'youtube') {
      const r = await client.youtube(k).exchangeCode(code);
      await saveAccount(
        admin,
        userId,
        { platform: 'youtube', provider: 'google', externalId: r.channel.id, name: r.channel.title },
        { access: r.accessToken, refresh: r.refreshToken, expiresAt: inSeconds(r.expiresIn) },
      );
    } else if (platform === 'tiktok') {
      const r = await client.tiktok(k).exchangeCode(code);
      await saveAccount(
        admin,
        userId,
        { platform: 'tiktok', provider: 'tiktok_login', externalId: r.openId, name: r.name },
        { access: r.accessToken, refresh: r.refreshToken, expiresAt: inSeconds(r.expiresIn) },
      );
    } else {
      const r = await client.instagram(k).exchangeCode(code);
      // Bei Meta wurden genau diese Konten freigegeben; welche Nische welches nutzt, wählt der Nutzer in der App
      for (const a of r.accounts)
        await saveAccount(
          admin,
          userId,
          { platform: 'instagram', provider: 'instagram_unified', externalId: a.id, name: a.username },
          { access: r.accessToken, expiresAt: r.expiresAt },
        );
    }
  };

  if (req.method === 'GET') {
    const params = new URL(req.url).searchParams;
    // Adresse von Hand geöffnet, ohne Anmeldung: zur Übersicht statt zu einer Fehlermeldung
    if (!params.size)
      return new Response(null, {
        status: 302,
        headers: { Location: `${appOrigins(env('APP_ORIGINS'))[0]}/connections` },
      });
    const state = await verifyState(params.get('state') ?? '', serviceKey);
    const platform = platformSchema.safeParse(state?.platform);
    if (!state || !platform.success) return back(appOrigins(env('APP_ORIGINS'))[0] as string, 'instagram', 'expired');
    try {
      const code = params.get('code');
      if (!code) throw new ConnectError('cancelled', params.get('error_description') ?? 'Anmeldung abgebrochen');
      // Nur wer angemeldet ist und selbst begonnen hat, darf abschließen. Sonst könnte jemand einem anderen seinen
      // eigenen Anmelde-Link schicken und bekäme dessen Konto verbunden.
      if (!state.handoff) {
        const q = new URLSearchParams({ code, state: params.get('state') as string });
        return new Response(null, {
          status: 302,
          headers: { Location: `${state.ret}/connect/${platform.data}?${q}`, 'Referrer-Policy': 'no-referrer' },
        });
      }
      await connectWithCode(state.uid, platform.data, code);
      return back(state.ret, platform.data);
    } catch (err) {
      console.error('Verbinden fehlgeschlagen', err);
      return back(state.ret, platform.data, connectErrorCode(err));
    }
  }

  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
  const userId = auth.user.id;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_key' }, 400);
  const body = parsed.data;
  const isAdmin = async () =>
    !!(await admin.from('app_admins').select('user_id').eq('user_id', userId).maybeSingle()).data;

  try {
    if (body.action === 'finish') {
      const state = await verifyState(body.state, serviceKey);
      const platform = platformSchema.safeParse(state?.platform);
      if (!state || !platform.success || state.uid !== userId) throw new ConnectError('expired');
      await connectWithCode(userId, platform.data, body.code);
      return json({ ok: true });
    }

    if (body.action === 'disconnect') {
      const { data: account } = await admin
        .from('social_accounts')
        .select('id, platform')
        .eq('id', body.accountId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!account) return json({ ok: true });
      const { data: tok } = await admin
        .from('social_tokens')
        .select('access_token, refresh_token')
        .eq('social_account_id', account.id)
        .maybeSingle();
      // Beim Anbieter abmelden, soweit möglich; das Trennen in der App klappt in jedem Fall
      try {
        if (tok && account.platform === 'youtube')
          await client.youtube(await keys('youtube')).revoke(tok.refresh_token ?? tok.access_token);
        else if (tok && account.platform === 'tiktok')
          await client.tiktok(await keys('tiktok')).revoke(tok.access_token);
      } catch (err) {
        console.warn('Abmeldung beim Anbieter fehlgeschlagen', err);
      }
      const { error } = await admin.from('social_accounts').delete().eq('id', account.id);
      if (error) throw error;
      await removeCovers(admin, account.id);
      return json({ ok: true });
    }

    if (body.action === 'avatar') {
      const { data: account } = await admin
        .from('social_accounts')
        .select('id, platform, provider, external_profile_id')
        .eq('id', body.accountId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!account) throw new ConnectError('expired');
      return json({ image: await accountAvatar(account, { admin, env, fetchImpl: fetch }) });
    }

    if (body.action === 'token') {
      const r = await InstagramClient.connectToken(body.token, body.accountId);
      if ('choices' in r) return json({ choices: r.choices });
      await saveAccount(
        admin,
        userId,
        { platform: 'instagram', provider: r.provider, externalId: r.userId, name: r.username },
        { access: body.token, expiresAt: r.expiresAt },
      );
      return json({ ok: true, name: r.username });
    }

    if (body.action === 'verify') {
      if (!(await isAdmin())) throw new ConnectError('not_admin');
      if (body.service === 'gemini' || body.service === 'apify') {
        const res =
          body.service === 'gemini'
            ? await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
                headers: { 'x-goog-api-key': body.id },
              })
            : await fetch('https://api.apify.com/v2/users/me', { headers: { Authorization: `Bearer ${body.id}` } });
        await res.body?.cancel();
        if ([400, 401, 403].includes(res.status)) throw new ConnectError('invalid_key');
        if (!res.ok) throw new ConnectError('failed');
      } else {
        await client[body.service]({ id: body.id, secret: body.secret }).verifyClient();
      }
      return json({ ok: true });
    }

    const ret = safeReturnUrl(body.returnTo, appOrigins(env('APP_ORIGINS')));
    if (!ret) return json({ error: 'invalid_return' }, 400);
    // Kopierter Link für einen anderen Browser: dort fehlt die Anmeldung, deshalb nur für den Betreiber
    if (body.handoff && !(await isAdmin())) throw new ConnectError('not_admin');
    const k = await keys(body.platform).catch(async (err) => {
      // Nur der Betreiber kann die Schlüssel einrichten; alle anderen sehen „noch nicht freigeschaltet“
      throw (await isAdmin()) ? err : new ConnectError('not_admin');
    });
    const state = await signState(
      { uid: userId, ret, platform: body.platform, handoff: body.handoff, exp: Date.now() + 15 * 60_000 },
      serviceKey,
    );
    return json({ url: client[body.platform](k).authorizeUrl(state) });
  } catch (err) {
    console.error(err);
    return json({ error: connectErrorCode(err) }, 422);
  }
});
