// Edge Function: KI-Hilfe im geführten Setup (D-054).
// { action: 'suggest', niche, audience } → Vorschläge für Probleme der Zielgruppe
// { action: 'import', text } → verteilt einen fertigen Text auf die Profil-Felder
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { GeminiSetupAssistant } from '../_shared/setup/assistant.ts';

const MAX_CALLS_PER_DAY = 20;
const bodySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('suggest'),
    niche: z.string().trim().min(1).max(500),
    audience: z.string().trim().max(4000).default(''),
  }),
  z.object({ action: z.literal('import'), text: z.string().trim().min(20).max(8000) }),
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

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);

  const key = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  if (!key) return json({ error: 'no_ai' }, 412);
  const { data: allowed, error: quotaError } = await admin.rpc('consume_ai_quota', {
    uid: auth.user.id,
    usage_kind: 'setup',
    max_per_day: MAX_CALLS_PER_DAY,
  });
  if (quotaError) return json({ error: 'quota_failed' }, 500);
  if (allowed !== true) return json({ error: 'limit_reached' }, 429);

  try {
    const assistant = new GeminiSetupAssistant(key, Deno.env.get('GEMINI_MODEL') || undefined);
    if (parsed.data.action === 'suggest') return json({ painPoints: await assistant.suggestPainPoints(parsed.data) });
    return json({ profile: await assistant.importText(parsed.data.text) });
  } catch (err) {
    console.error('Setup-Assistent fehlgeschlagen', err);
    return json({ error: 'assistant_failed' }, 502);
  }
});
