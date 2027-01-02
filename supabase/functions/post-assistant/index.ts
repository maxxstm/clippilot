// Edge Function: Helfer rund ums Posten (D-085).
// { action: 'captions', caption, platforms, language } → Caption je Plattform
// { action: 'hooks', ideaId } → drei andere Hooks zu einer eigenen Idee
// { action: 'versions', projectId, platforms, seconds, title, caption, lines } → Fassung je Plattform (D-145)
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { GeminiBusyError } from '../_shared/gemini.ts';
import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { CAPTION_PLATFORMS, GeminiPostAssistant, VERSION_PLATFORMS } from '../_shared/post/assistant.ts';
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
  z.object({
    action: z.literal('versions'),
    projectId: z.uuid(),
    platforms: z.array(z.enum(VERSION_PLATFORMS)).min(1).max(3),
    seconds: z.number().min(1).max(600),
    title: z.string().max(200),
    caption: z.string().max(2200),
    lines: z.array(z.object({ start: z.number().min(0), end: z.number().min(0), text: z.string().max(300) })).max(200),
  }),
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

  let project: { idea_id: string | null; brand_id: string | null } | null = null;
  if (body.action === 'versions') {
    const { data } = await admin
      .from('projects')
      .select('idea_id, brand_id')
      .eq('id', body.projectId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!data) return json({ error: 'not_found' }, 404);
    project = data;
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
    if (body.action === 'versions') {
      const own = (table: string, fields: string, id: string | null | undefined) =>
        id
          ? admin.from(table).select(fields).eq('id', id).eq('user_id', userId).maybeSingle()
          : Promise.resolve({ data: null });
      const [brand, source] = (
        await Promise.all([
          own('brands', 'niche, audience_description, audience_groups, tone, language', project?.brand_id),
          own('daily_ideas', 'hook', project?.idea_id),
        ])
      ).map((r) => r.data as Record<string, string | string[] | null> | null);
      const text = (value: string | string[] | null | undefined) => [value ?? ''].flat().join(', ').slice(0, 600);
      return json({
        versions: await assistant.versions({
          platforms: body.platforms,
          seconds: body.seconds,
          title: body.title,
          caption: body.caption,
          lines: body.lines,
          hook: text(source?.hook),
          niche: text(brand?.niche),
          audience: [text(brand?.audience_groups), text(brand?.audience_description)].filter(Boolean).join('. '),
          tone: text(brand?.tone),
          language: brand?.language === 'en' ? 'en' : 'de',
        }),
      });
    }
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
