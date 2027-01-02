// Edge Function: Vorbild Shot für Shot (D-143).
// { url, language, ideaId? } → { breakdown }; nur öffentliche YouTube-Videos.
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { GeminiBusyError } from '../_shared/gemini.ts';
import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { breakDownVideo, youtubeId } from '../_shared/ideas/breakdown.ts';
import { getAppSecret } from '../_shared/secrets.ts';

const MAX_CALLS_PER_DAY = 8;
const bodySchema = z.object({
  url: z.string().max(300),
  language: z.enum(['de', 'en']),
  ideaId: z.uuid().optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
  const userId = auth.user.id;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);
  const videoId = youtubeId(parsed.data.url);
  if (!videoId) return json({ error: 'not_youtube' }, 400);

  let niche: string | undefined;
  if (parsed.data.ideaId) {
    const { data: idea } = await admin
      .from('daily_ideas')
      .select('brand_id')
      .eq('id', parsed.data.ideaId)
      .eq('user_id', userId)
      .maybeSingle();
    if (idea?.brand_id) {
      const { data: brand } = await admin
        .from('brands')
        .select('niche')
        .eq('id', idea.brand_id)
        .eq('user_id', userId)
        .maybeSingle();
      niche = brand?.niche || undefined;
    }
  }

  const key = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  if (!key) return json({ error: 'no_ai' }, 412);
  const { data: allowed, error: quotaError } = await admin.rpc('consume_ai_quota', {
    uid: userId,
    usage_kind: 'analyze',
    max_per_day: MAX_CALLS_PER_DAY,
  });
  if (quotaError) return json({ error: 'quota_failed' }, 500);
  if (allowed !== true) return json({ error: 'limit_reached' }, 429);

  try {
    const breakdown = await breakDownVideo({
      apiKey: key,
      videoId,
      language: parsed.data.language,
      niche,
      model: Deno.env.get('GEMINI_MODEL') || undefined,
    });
    return json({ breakdown });
  } catch (err) {
    console.error('Videoanalyse fehlgeschlagen', err);
    return json({ error: err instanceof GeminiBusyError ? 'ai_busy' : 'analyze_failed' }, 502);
  }
});
