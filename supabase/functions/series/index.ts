// Edge Function: Autopilot der Serien (D-082). Nur per Cron-Secret, gerufen von invoke_series().
// Ein Aufruf vertont höchstens eine Fassung, erledigt eine Arbeit am Themenvorrat (D-086) und räumt alte Dateien weg.
// Alles andere macht die Datenbank.
import { createClient } from '@supabase/supabase-js';

import { json } from '../_shared/http.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import { GeminiHackTester } from '../_shared/series/hack/proof.ts';
import { GeminiHackSource } from '../_shared/series/hack/source.ts';
import { GeminiScriptWriter } from '../_shared/series/script.ts';
import { GeminiTopicSource } from '../_shared/series/topicSource.ts';
import { runTopicWork } from '../_shared/series/topicWork.ts';
import { GeminiDialogueVoice } from '../_shared/voice/dialogue.ts';
import { claimSchema, toDialogue } from '../_shared/voice/seriesVoice.ts';
import { isComplete, listen, recordTake } from '../_shared/voice/take.ts';

type Expired = { variant_id: string; video_path: string | null; audio_path: string };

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

  const takes = admin.storage.from('voice-takes');

  const cleanUp = async () => {
    const { data, error } = await admin.rpc('expired_series_files');
    if (error) throw error;
    let removed = 0;
    for (const file of (data ?? []) as Expired[]) {
      const results = await Promise.all([
        takes.remove([file.audio_path]),
        ...(file.video_path ? [admin.storage.from('renders').remove([file.video_path])] : []),
      ]);
      // Erst austragen, wenn wirklich gelöscht ist; sonst versucht es der nächste Lauf
      if (results.some((r) => r.error)) continue;
      const { error: cleared } = await admin.rpc('clear_series_files', { p_variant: file.variant_id });
      if (!cleared) removed++;
    }
    return removed;
  };

  const speak = async () => {
    const { data, error } = await admin.rpc('claim_series_voice', { p_limit: 1 });
    if (error) throw error;
    const row = (data as { variant_id: string }[] | null)?.[0];
    if (!row) return null;
    try {
      const claim = claimSchema.parse(row);
      const key = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
      if (!key) throw new Error('Der Gemini-Schlüssel fehlt');
      const dialogue = toDialogue(claim);
      const voice = new GeminiDialogueVoice(key, Deno.env.get('GEMINI_TTS_MODEL') || undefined);
      const { path, audio, stats } = await recordTake(takes, voice, claim.owner_id, dialogue, claim.take);
      // Die Zeiten braucht die Lippenbewegung, deshalb geht es hier ohne Gegenprobe nicht weiter
      const heard = await listen(key, audio, stats.seconds, claim.language);
      if (!isComplete(dialogue, heard)) {
        await takes.remove([path]);
        throw new Error('In der Aufnahme fehlt Text');
      }
      const { error: saveError } = await admin.rpc('save_series_voice', {
        p_variant: claim.variant_id,
        p_audio: path,
        p_heard: heard.map(({ start, text }) => ({ start, text })),
      });
      if (saveError) throw saveError;
      return { variant: claim.variant_id, seconds: stats.seconds };
    } catch (err) {
      console.error('Vertonung fehlgeschlagen', err);
      const message = err instanceof Error ? err.message : 'Vertonung fehlgeschlagen';
      await admin.rpc('fail_series_voice', { p_variant: row.variant_id, p_error: message });
      return { variant: row.variant_id, error: message };
    }
  };

  const topics = async () => {
    const apiKey = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
    if (!apiKey) return null;
    return runTopicWork({
      admin,
      writer: new GeminiScriptWriter({ apiKey }),
      source: new GeminiTopicSource({ apiKey }),
      hack: { source: new GeminiHackSource({ apiKey }), tester: new GeminiHackTester({ apiKey }) },
      today: new Date().toISOString().slice(0, 10),
    });
  };

  try {
    const [voice, topic, removed] = await Promise.all([
      speak(),
      topics().catch((err) => {
        console.error('Themenvorrat fehlgeschlagen', err);
        return { error: 'failed' };
      }),
      cleanUp().catch((err) => {
        console.error('Aufräumen fehlgeschlagen', err);
        return 0;
      }),
    ]);
    return json({ voice, topic, removed });
  } catch (err) {
    console.error(err);
    return json({ error: 'failed' }, 500);
  }
});
