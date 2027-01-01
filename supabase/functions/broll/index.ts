// Edge Function: Stockvideos für die B-Roll des Autocut (D-141). Der Browser schickt je Stelle den gesprochenen
// Text; zurück kommt je Stelle ein Pexels-Video oder null. Die Datei lädt der Browser selbst.
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { searchStock, searchTerms, type StockClip } from '../_shared/media/broll.ts';
import { getAppSecret } from '../_shared/secrets.ts';

const MAX_CALLS_PER_DAY = 30;
const bodySchema = z.object({
  topic: z.string().max(200).default(''),
  texts: z.array(z.string().max(300)).min(1).max(6),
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
  const { topic, texts } = parsed.data;

  const env = (k: string) => Deno.env.get(k);
  const pexels = await getAppSecret(admin, 'pexels_api_key', env);
  if (!pexels) return json({ error: 'no_stock' }, 412);
  const { data: allowed, error: quotaError } = await admin.rpc('consume_ai_quota', {
    uid: auth.user.id,
    usage_kind: 'broll',
    max_per_day: MAX_CALLS_PER_DAY,
  });
  if (quotaError) return json({ error: 'quota_failed' }, 500);
  if (allowed !== true) return json({ error: 'limit_reached' }, 429);

  // Ohne KI (kein Schlüssel, überlastet) sucht Pexels nach dem Thema
  const gemini = await getAppSecret(admin, 'gemini_api_key', env);
  const queries = gemini
    ? await searchTerms(gemini, topic, texts, undefined, env('GEMINI_MODEL') || undefined).catch((err) => {
        console.error('Suchbegriffe fehlgeschlagen', err);
        return [];
      })
    : [];
  try {
    const used = new Set<number>();
    const items: (StockClip | null)[] = [];
    for (let i = 0; i < texts.length; i++)
      items.push(await searchStock(pexels, queries[i] || topic || 'lifestyle', used));
    return json({ items });
  } catch (err) {
    console.error('Pexels fehlgeschlagen', err);
    return json({ error: 'stock_failed' }, 502);
  }
});
