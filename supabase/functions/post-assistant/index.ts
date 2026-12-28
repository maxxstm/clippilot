// Edge Function: Helfer rund ums Posten (D-085).
// { action: 'captions', caption, platforms, language } → Caption je Plattform
// { action: 'hooks', ideaId } → drei andere Hooks zu einer eigenen Idee
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { GeminiBusyError } from '../_shared/gemini.ts';
import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { CAPTION_PLATFORMS, GeminiPostAssistant } from '../_shared/post/assistant.ts';
import { getAppSecret } from '../_shared/secrets.ts';

const MAX_CALLS_PER_DAY = 30;
const bodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('captions'),
    caption: z.string().trim().min(3).max(2200),
    platforms: z.array(z.enum(CAPTION_PLATFORMS)).min(1).max(4),
    language: z.enum(['de', 'en']),
  }),
  z.object({ action: z.literal('hooks'), ideaId: z.uuid() }),
]);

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
  const body = parsed.data;

  let idea: { title: string; hook: string; script: string; brand_id: string | null } | null = null;
  if (body.action === 'hooks') {
    const { data } = await admin
      .from('daily_ideas')
      .select('title, hook, script, brand_id')
      .eq('id', body.ideaId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!data) return json({ error: 'not_found' }, 404);
    idea = data;
  }

  const key = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  if (!key) return json({ error: 'no_ai' }, 412);
  const { data: allowed, error: quotaError } = await admin.rpc('consume_ai_quota', {
    uid: userId,
    usage_kind: 'post',
    max_per_day: MAX_CALLS_PER_DAY,
  });
  if (quotaError) return json({ error: 'quota_failed' }, 500);
  if (allowed !== true) return json({ error: 'limit_reached' }, 429);

  const assistant = new GeminiPostAssistant(key, Deno.env.get('GEMINI_MODEL') || undefined);
  try {
    if (body.action === 'captions') return json({ captions: await assistant.captions(body) });
    const { data: brand } = await admin
      .from('brands')
      .select('language')
      .eq('id', idea?.brand_id ?? '')
      .maybeSingle();
    return json({
      hooks: await assistant.hooks({ ...idea!, language: brand?.language === 'en' ? 'en' : 'de' }),
    });
  } catch (err) {
    console.error('Post-Helfer fehlgeschlagen', err);
    return json({ error: err instanceof GeminiBusyError ? 'ai_busy' : 'assistant_failed' }, 502);
  }
});
