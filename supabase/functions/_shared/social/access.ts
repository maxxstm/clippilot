import type { SupabaseClient } from '@supabase/supabase-js';

import { getAppSecret } from '../secrets.ts';
import { ConnectError } from './connectError.ts';
import { IG_PROVIDERS, igHost, InstagramClient } from './instagram.ts';
import type { FetchLike } from './publishState.ts';
import { TikTokClient } from './tiktok.ts';
import { YouTubeClient } from './youtube.ts';

/** Instagram-Token rechtzeitig verlängern: 60 Tage gültig, bei jedem Zugriff ab 10 Tagen Alter erneuert */
const IG_RENEW_BELOW_MS = 50 * 86_400_000;

export type AccessDeps = { admin: SupabaseClient; env: (key: string) => string | undefined; fetchImpl: FetchLike };
export type TokenAccount = { id: string; provider: string };

/** Anbieter-Clients mit den hinterlegten App-Schlüsseln. */
export async function tiktokClient({ admin, env, fetchImpl }: AccessDeps): Promise<TikTokClient> {
  const clientKey = await getAppSecret(admin, 'tiktok_client_key', env);
  const clientSecret = await getAppSecret(admin, 'tiktok_client_secret', env);
  if (!clientKey || !clientSecret) throw new ConnectError('needs_setup');
  return new TikTokClient({ clientKey, clientSecret, redirectUri: '' }, fetchImpl);
}

export async function youtubeClient({ admin, env, fetchImpl }: AccessDeps): Promise<YouTubeClient> {
  const clientId = await getAppSecret(admin, 'google_client_id', env);
  const clientSecret = await getAppSecret(admin, 'google_client_secret', env);
  if (!clientId || !clientSecret) throw new ConnectError('needs_setup');
  return new YouTubeClient({ clientId, clientSecret, redirectUri: '' }, fetchImpl);
}

export function instagramClient(account: TokenAccount, { fetchImpl }: AccessDeps): InstagramClient {
  // Alte Instagram-Anmeldung (vor D-057): Token passt nicht zur heutigen Schnittstelle
  const host = igHost(account.provider);
  if (!host) throw new ConnectError('expired');
  return new InstagramClient({ appId: '', appSecret: '', configId: '', redirectUri: '' }, fetchImpl, host);
}

/** Gültiges Zugriffstoken eines Kontos; erneuert es, wenn es keine `reserveMs` mehr gilt. */
export async function accessToken(account: TokenAccount, deps: AccessDeps, reserveMs: number): Promise<string> {
  const { admin, fetchImpl } = deps;
  const stored = async () => {
    const { data } = await admin
      .from('social_tokens')
      .select('access_token, refresh_token, expires_at, updated_at')
      .eq('social_account_id', account.id)
      .maybeSingle();
    if (!data) throw new ConnectError('expired');
    return data as { access_token: string; refresh_token: string | null; expires_at: string | null };
  };
  const save = async (access: string, expiresIn: number, refresh?: string) => {
    const { error } = await admin
      .from('social_tokens')
      .update({
        access_token: access,
        expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
        ...(refresh ? { refresh_token: refresh } : {}),
      })
      .eq('social_account_id', account.id);
    if (error) throw error;
    return access;
  };
  const tok = await stored();
  const left = tok.expires_at ? new Date(tok.expires_at).getTime() - Date.now() : null;

  if (account.provider === 'tiktok_login') {
    // Zugriff gilt 24 Stunden; kurz vor Ablauf erneuern (auch das Refresh-Token kann sich dabei ändern)
    if (left !== null && left >= reserveMs) return tok.access_token;
    if (!tok.refresh_token) throw new ConnectError('expired');
    const client = await tiktokClient(deps);
    try {
      const fresh = await client.refresh(tok.refresh_token);
      return await save(fresh.accessToken, fresh.expiresIn, fresh.refreshToken);
    } catch (err) {
      // Posten und Insights laufen getrennt: hat der andere gerade erneuert, gilt dessen Token
      const now = await stored();
      if (now.access_token !== tok.access_token) return now.access_token;
      throw err;
    }
  }

  if (account.provider === 'google') {
    if (!tok.refresh_token) throw new ConnectError('expired');
    const fresh = await (await youtubeClient(deps)).refresh(tok.refresh_token);
    return save(fresh.accessToken, fresh.expiresIn);
  }

  if (left !== null && left < 0) throw new ConnectError('expired');
  if (account.provider === IG_PROVIDERS.instagram && left !== null && left < IG_RENEW_BELOW_MS) {
    try {
      const fresh = await InstagramClient.refreshToken(tok.access_token, fetchImpl);
      return await save(fresh.accessToken, fresh.expiresIn);
    } catch (err) {
      // Das bisherige Token gilt noch, beim nächsten Zugriff wird es wieder versucht
      console.warn('Instagram-Token nicht verlängert', err);
    }
  }
  return tok.access_token;
}
