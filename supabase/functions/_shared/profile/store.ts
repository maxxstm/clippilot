import type { SupabaseClient } from '@supabase/supabase-js';

import { apifyTarget } from '../ideas/apifySource.ts';
import { MONTH_BUDGET_USD } from '../ideas/trendResearch.ts';
import { getAppSecret } from '../secrets.ts';
import { YouTubeClient } from '../social/youtube.ts';
import { ApifyProfiles, MAX_MODELS, snapshotCost, youtubeProfile } from './snapshot.ts';

const ACTION = 'profile_snapshot';
const EVERY_DAYS = 28;

type Env = (key: string) => string | undefined;
type Job = { userId: string; brandId: string; date: string; apifyToken: string | undefined; env: Env };

/** Liest die eigenen Profile einer Nische aus und speichert das Ergebnis, höchstens alle 28 Tage (D-071). */
export async function takeSnapshot(
  admin: SupabaseClient,
  { userId, brandId, date, apifyToken, env }: Job,
): Promise<void> {
  const since = new Date(Date.now() - EVERY_DAYS * 86_400_000).toISOString();
  const { data: recent, error: recentError } = await admin
    .from('agent_runs')
    .select('id')
    .eq('user_id', userId)
    .eq('action', ACTION)
    .eq('payload->>brandId', brandId)
    .gte('created_at', since)
    .limit(1);
  if (recentError) throw recentError;
  if (recent.length) return;

  const [accounts, models, spent] = await Promise.all([
    admin.from('brand_accounts').select('platform, handle').eq('brand_id', brandId),
    admin.from('viral_references').select('url').eq('brand_id', brandId),
    admin
      .from('trend_runs')
      .select('cost_usd')
      .gte('run_date', `${date.slice(0, 7)}-01`),
  ]);
  const failed = accounts.error ?? models.error ?? spent.error;
  if (failed) throw failed;
  const handle = (platform: string) =>
    ((accounts.data ?? []).find((a) => a.platform === platform)?.handle as string | undefined)?.replace(/^@/, '') ??
    null;
  const own = handle('instagram');
  const tiktok = handle('tiktok');
  const others = [
    ...new Set(
      (models.data ?? [])
        .map((m) => apifyTarget(m.url as string))
        .filter((t): t is string => !!t && !t.startsWith('https://') && t !== own),
    ),
  ].slice(0, MAX_MODELS);

  const cost = snapshotCost(own, tiktok, others);
  const total = (spent.data ?? []).reduce((sum, r) => sum + Number(r.cost_usd), 0);
  const apify = apifyToken && total + cost <= MONTH_BUDGET_USD ? new ApifyProfiles(apifyToken) : null;

  // Zuerst vermerken: Bricht der Lauf ab, startet er nicht bei jedem Öffnen der App neu
  const { data: row, error } = await admin
    .from('agent_runs')
    .insert({ user_id: userId, action: ACTION, payload: { brandId, instagram: own, tiktok, models: others } })
    .select('id')
    .single();
  if (error) throw error;
  if (apify && cost) {
    const { data: run } = await admin
      .from('trend_runs')
      .select('id, cost_usd')
      .eq('brand_id', brandId)
      .eq('run_date', date)
      .maybeSingle();
    if (run)
      await admin
        .from('trend_runs')
        .update({ cost_usd: Number(run.cost_usd) + cost })
        .eq('id', run.id);
  }

  const result: Record<string, unknown> = {};
  const names: (string | null)[] = [own, ...others];
  const jobs: Record<string, (() => Promise<unknown>) | null> = {
    instagram: apify && (own || others.length) ? () => apify.instagram(names.filter((n): n is string => !!n)) : null,
    reels: apify && own ? () => apify.reels(own) : null,
    tiktok: apify && tiktok ? () => apify.tiktok(tiktok) : null,
    youtube: () => connectedYoutube(admin, userId, env),
  };
  await Promise.all(
    Object.entries(jobs).map(async ([key, job]) => {
      if (!job) return;
      try {
        result[key] = await job();
      } catch (err) {
        console.warn(`Bestandsaufnahme ${key} fehlgeschlagen`, err);
        result[key] = { error: String(err).slice(0, 200) };
      }
    }),
  );
  const { error: saveError } = await admin.from('agent_runs').update({ result }).eq('id', row.id);
  if (saveError) throw saveError;
}

async function connectedYoutube(admin: SupabaseClient, userId: string, env: Env) {
  const { data: account } = await admin
    .from('social_accounts')
    .select('id')
    .eq('user_id', userId)
    .eq('provider', 'google')
    .eq('status', 'connected')
    .limit(1)
    .maybeSingle();
  if (!account) return null;
  const [clientId, clientSecret, tokens] = await Promise.all([
    getAppSecret(admin, 'google_client_id', env),
    getAppSecret(admin, 'google_client_secret', env),
    admin.from('social_tokens').select('refresh_token').eq('social_account_id', account.id).maybeSingle(),
  ]);
  const refresh = tokens.data?.refresh_token as string | undefined;
  if (!clientId || !clientSecret || !refresh) return null;
  const { accessToken } = await new YouTubeClient({ clientId, clientSecret, redirectUri: '' }).refresh(refresh);
  return youtubeProfile(accessToken);
}
