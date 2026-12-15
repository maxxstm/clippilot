// Edge Function: erzeugt die 3 täglichen Ideen.
// - Cron (pg_cron → Header x-cron-secret): für alle Nutzer mit abgeschlossenem Onboarding
// - Nutzer (Authorization: Bearer <JWT>): nur für sich selbst, z. B. direkt nach dem Onboarding
import { createClient } from '@supabase/supabase-js';

import { berlinDate } from '../_shared/ideas/date.ts';
import { createIdeaGenerator } from '../_shared/ideas/factory.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { generateForUser, type IdeasRepository, type ProfileRow, type RunResult } from '../_shared/ideas/pipeline.ts';
import type { ViralSource } from '../_shared/ideas/types.ts';
import { TableViralSource, type ViralRow } from '../_shared/ideas/viralSource.ts';
import { CombinedViralSource, YouTubeShortsViralSource } from '../_shared/ideas/youtubeViralSource.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const PROFILE_COLUMNS =
  'user_id, display_name, niche, audience_description, audience_age_min, audience_age_max, audience_interests, audience_pain_points, tone, platforms, language, onboarding_completed_at';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // --- Auth: Cron-Secret ODER Nutzer-JWT ---
  let onlyUserId: string | null = null;
  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret) {
    const { data: valid, error } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
    if (error || valid !== true) return json({ error: 'unauthorized' }, 401);
  } else {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: 'unauthorized' }, 401);
    onlyUserId = data.user.id;
  }

  const date = berlinDate();
  const repo: IdeasRepository = {
    async hasIdeas(userId, d) {
      const { count, error } = await admin
        .from('daily_ideas')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('idea_date', d);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
    async insertIdeas(rows) {
      const { data, error } = await admin.from('daily_ideas').insert(rows).select('id, position');
      if (error) throw error;
      return data ?? [];
    },
    async insertReferences(rows) {
      const { error } = await admin.from('idea_references').insert(rows);
      if (error) throw error;
    },
  };

  let profilesQuery = admin.from('profiles').select(PROFILE_COLUMNS).not('onboarding_completed_at', 'is', null);
  if (onlyUserId) profilesQuery = profilesQuery.eq('user_id', onlyUserId);
  const { data: profiles, error: profileError } = await profilesQuery;
  if (profileError) return json({ error: 'profiles_failed' }, 500);

  let viralCache: ViralRow[] | null = null;
  // Schlüssel aus Function-Secrets oder aus den App-Einstellungen (Vault, D-035)
  const geminiKey = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  const generator = createIdeaGenerator((k) => (k === 'GEMINI_API_KEY' ? geminiKey : Deno.env.get(k)));
  const results: RunResult[] = [];

  const youtubeKey = await getAppSecret(admin, 'youtube_api_key', (k) => Deno.env.get(k));

  for (const row of (profiles ?? []) as ProfileRow[]) {
    const table = new TableViralSource(async () => {
      if (!viralCache) {
        const { data, error } = await admin
          .from('viral_references')
          .select('niche, url, platform, creator_handle, notes, user_id')
          .is('user_id', null);
        if (error) throw error;
        viralCache = (data ?? []) as ViralRow[];
      }
      const { data: own } = await admin
        .from('viral_references')
        .select('niche, url, platform, creator_handle, notes, user_id')
        .eq('user_id', row.user_id);
      return [...((own ?? []) as ViralRow[]), ...viralCache];
    });
    // Automatisch + kostenlos: bis zu 2 aktuelle virale YouTube Shorts, Rest aus der kuratierten Liste (D-031)
    const viral: ViralSource = youtubeKey
      ? new CombinedViralSource(
          [
            { source: new YouTubeShortsViralSource(youtubeKey), max: 2 },
            { source: table, max: 3 },
          ],
          (err) => console.warn('YouTube-Suche fehlgeschlagen', err),
        )
      : table;
    try {
      results.push(await generateForUser({ repo, generator, viral, log: console.warn }, row, date));
    } catch (err) {
      console.error(`Ideen für ${row.user_id} fehlgeschlagen`, err);
      results.push({ userId: row.user_id, status: 'skipped' });
    }
  }

  const created = results.filter((r) => r.status === 'created').length;
  return json({ date, generator: generator.id, users: results.length, created });
});
