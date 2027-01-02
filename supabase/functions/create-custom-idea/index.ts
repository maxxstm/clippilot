// Edge Function: "Eigene Idee" – der Nutzer tippt ein Thema, die KI baut daraus eine komplette Idee
// (Skript, Shot-Liste, Drehort, Caption, Beispiele) für die aktive Marke. Limit pro Tag laut Tarif (D-040).
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import type { Campaign } from '../_shared/ideas/campaign.ts';
import { berlinDate } from '../_shared/ideas/date.ts';
import { createIdeaGenerator } from '../_shared/ideas/factory.ts';
import { loadOwnVideos } from '../_shared/ideas/ownVideos.ts';
import { generateCustomIdea, type IdeasRepository, type ProfileRow } from '../_shared/ideas/pipeline.ts';
import { trendReference, type TrendRow } from '../_shared/ideas/trendResearch.ts';
import type { ViralReference } from '../_shared/ideas/types.ts';
import { TableViralSource, type ViralRow } from '../_shared/ideas/viralSource.ts';
import { getAppSecret } from '../_shared/secrets.ts';

/** Über allen Tarifen: mehr löst ein einzelnes Konto am Tag nicht aus, auch wenn es Nischen löscht und neu anlegt */
const MAX_CALLS_PER_DAY = 100;
/** Zugestimmt, nach dem Limit mit Münzen zu bezahlen */
const coins = z.boolean().default(false);
const bodySchema = z.union([
  z.object({ topic: z.string().trim().min(3).max(500), coins }),
  // Aus einem Reel der Trends-Seite (D-061)
  z.object({ trendId: z.uuid(), coins }),
  // Für eine bezahlte Kampagne (D-150)
  z.object({ campaignId: z.uuid(), coins }),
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

  const { data: profile } = await admin
    .from('profiles')
    .select('active_brand_id, onboarding_completed_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (!profile?.active_brand_id) return json({ error: 'no_brand' }, 409);
  const { data: brand } = await admin
    .from('brands')
    .select('*')
    .eq('id', profile.active_brand_id)
    .eq('user_id', userId)
    .maybeSingle();
  if (!brand) return json({ error: 'no_brand' }, 409);

  let topic: string;
  let source: ViralReference | undefined;
  let campaign: Campaign | undefined;
  if ('trendId' in parsed.data) {
    const { data: trend } = await admin
      .from('trend_reels')
      .select('*')
      .eq('id', parsed.data.trendId)
      .eq('user_id', userId)
      .eq('brand_id', brand.id)
      .maybeSingle();
    if (!trend) return json({ error: 'trend_not_found' }, 404);
    source = trendReference(trend as TrendRow);
    // Mindestlänge der Spalte prompt: Reels ohne Caption brauchen einen eigenen Text
    const about = source.title ?? (source.creatorHandle ? `Reel von @${source.creatorHandle}` : 'Reel aus den Trends');
    topic = `Trend: ${about}`.slice(0, 500);
  } else if ('campaignId' in parsed.data) {
    const { data } = await admin
      .from('campaigns')
      .select('id, name, brief, tags')
      .eq('id', parsed.data.campaignId)
      .eq('user_id', userId)
      .eq('brand_id', brand.id)
      .maybeSingle();
    if (!data) return json({ error: 'campaign_not_found' }, 404);
    campaign = data as Campaign;
    topic = `Kampagne: ${campaign.name}`;
  } else topic = parsed.data.topic;

  const { data: withinDay, error: quotaError } = await admin.rpc('consume_ai_quota', {
    uid: userId,
    usage_kind: 'custom_idea',
    max_per_day: MAX_CALLS_PER_DAY,
  });
  if (quotaError) return json({ error: 'generation_failed' }, 502);
  if (withinDay !== true) return json({ error: 'limit_reached' }, 429);

  // Kontingent bzw. Tageslimit (Admins unbegrenzt), mit Zustimmung auch per Münzen (D-089)
  const date = berlinDate();
  const { data: booking, error: bookingError } = await admin.rpc('start_custom_idea', {
    uid: userId,
    p_coins: parsed.data.coins,
  });
  if (bookingError) return json({ error: 'generation_failed' }, 502);
  if (!booking.allowed) return json({ error: 'limit_reached', info: booking }, 429);
  const refund = async () => {
    if (!booking.ref) return;
    const { error } = await admin.rpc('refund_usage', { uid: userId, p_kind: 'ideas', p_ref: booking.ref });
    if (error) console.error('Kontingent nicht zurückgegeben', error);
  };

  const repo: IdeasRepository = {
    hasIdeas: () => Promise.resolve(false),
    async insertIdeas(rows) {
      const { data, error } = await admin.from('daily_ideas').insert(rows).select('id, position');
      if (error) throw error;
      return data ?? [];
    },
    async insertReferences(rows) {
      const { error } = await admin.from('idea_references').insert(rows);
      if (error) throw error;
    },
    advanceFormat: () => Promise.resolve(),
  };
  const viral = new TableViralSource(async () => {
    const { data, error } = await admin
      .from('viral_references')
      .select('niche, url, platform, creator_handle, notes, user_id')
      .or(`user_id.is.null,brand_id.eq.${brand.id},and(user_id.eq.${userId},brand_id.is.null)`);
    if (error) throw error;
    return (data ?? []) as ViralRow[];
  });
  const geminiKey = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  const generator = createIdeaGenerator((k) => (k === 'GEMINI_API_KEY' ? geminiKey : Deno.env.get(k)));

  const row: ProfileRow = {
    ...brand,
    brand_id: brand.id,
    display_name: brand.name,
    onboarding_completed_at: profile.onboarding_completed_at,
    own_videos: await loadOwnVideos(admin, userId),
  };
  try {
    const result = await generateCustomIdea(
      { repo, generator, viral, log: console.warn },
      row,
      date,
      topic,
      source,
      campaign,
    );
    if (!result) {
      await refund();
      return json({ error: 'incomplete_profile' }, 409);
    }
    return json(result);
  } catch (err) {
    console.error('Eigene Idee fehlgeschlagen', err);
    await refund();
    return json({ error: 'generation_failed' }, 502);
  }
});
