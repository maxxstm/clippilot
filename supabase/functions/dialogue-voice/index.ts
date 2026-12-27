// Edge Function: vertont einen Dialog mit zwei Stimmen und legt ihn im privaten Bucket `voice-takes` ab (D-074).
// Nur serverseitig aufrufbar (Cron-Secret). Derselbe Dialog wird nie zweimal erzeugt.
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { json } from '../_shared/http.ts';
import { GeminiTranscriber } from '../_shared/media/transcribe.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { dialogueSchema, GeminiDialogueVoice, takeName, wavStats } from '../_shared/voice/dialogue.ts';

const LINK_SECONDS = 14 * 24 * 3600;
const bodySchema = z.object({ userId: z.uuid(), language: z.enum(['de', 'en']), dialogue: dialogueSchema });

function base64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 32_768) out += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(out);
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const cronSecret = req.headers.get('x-cron-secret');
  if (!cronSecret) return json({ error: 'unauthorized' }, 401);
  const { data: valid, error: authError } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
  if (authError || valid !== true) return json({ error: 'unauthorized' }, 401);

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'invalid_body', issues: parsed.error.issues.map((i) => i.message) }, 400);
  const { userId, language, dialogue } = parsed.data;

  const key = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  if (!key) return json({ error: 'no_voice' }, 412);
  const voice = new GeminiDialogueVoice(key, Deno.env.get('GEMINI_TTS_MODEL') || undefined);
  const bucket = admin.storage.from('voice-takes');
  const path = `${userId}/${await takeName(voice.id, dialogue)}.wav`;
  try {
    const stored = await bucket.download(path);
    const reused = !stored.error;
    const audio = stored.data ? new Uint8Array(await stored.data.arrayBuffer()) : await voice.speak(dialogue);
    const stats = wavStats(audio);
    if (!reused) {
      const { error } = await bucket.upload(path, audio, { contentType: 'audio/wav' });
      if (error) throw error;
    }
    const { data: link, error: linkError } = await bucket.createSignedUrl(path, LINK_SECONDS);
    if (linkError) throw linkError;
    // Gegenprobe: Was ist wirklich zu hören? Ein Ausfall hier entwertet den Ton nicht.
    const heard = await new GeminiTranscriber(key, 'gemini-3.5-flash-lite')
      .transcribe({ audioBase64: base64(audio), mimeType: 'audio/wav', duration: stats.seconds, language })
      .catch((err) => {
        console.warn('Gegenprobe fehlgeschlagen', err);
        return null;
      });
    return json({ path, url: link.signedUrl, voice: voice.id, reused, stats, heard });
  } catch (err) {
    console.error('Vertonung fehlgeschlagen', err);
    return json({ error: 'voice_failed', detail: err instanceof Error ? err.message : 'unknown' }, 502);
  }
});
