// Edge Function: automatische Untertitel. Der Browser schickt eine kleine Mono-WAV-Spur (16 kHz)
// des fertigen Schnitts; zurück kommen Untertitel-Abschnitte mit Zeiten.
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { GeminiBusyError } from '../_shared/gemini.ts';
import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { GeminiTranscriber } from '../_shared/media/transcribe.ts';
import { getAppSecret } from '../_shared/secrets.ts';

/** Jeder Aufruf kostet; begrenzt, was ein einzelnes Konto auslösen kann */
const MAX_CALLS_PER_DAY = 40;
const bodySchema = z.object({
  audioBase64: z.string().min(100).max(12_000_000),
  mimeType: z.enum(['audio/wav', 'audio/webm', 'audio/mp4']),
  duration: z.number().positive().max(180),
  language: z.enum(['de', 'en']).default('de'),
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

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body' }, 400);

  const key = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  if (!key) return json({ error: 'no_transcriber' }, 412);
  const { data: allowed, error: quotaError } = await admin.rpc('consume_ai_quota', {
    uid: auth.user.id,
    usage_kind: 'transcribe',
    max_per_day: MAX_CALLS_PER_DAY,
  });
  if (quotaError) return json({ error: 'quota_failed' }, 500);
  if (allowed !== true) return json({ error: 'limit_reached' }, 429);
  try {
    const transcriber = new GeminiTranscriber(key, Deno.env.get('GEMINI_MODEL') || undefined);
    const segments = await transcriber.transcribe(parsed.data);
    return json({ segments, transcriber: transcriber.id });
  } catch (err) {
    console.error('Transkription fehlgeschlagen', err);
    return json({ error: err instanceof GeminiBusyError ? 'ai_busy' : 'transcription_failed' }, 502);
  }
});
