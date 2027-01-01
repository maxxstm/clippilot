// Edge Function: tägliche Trend-Suche über Apify (D-061).
// - Cron (x-cron-secret, { brandId }): eine Nische pro Aufruf
// - Nutzer (JWT): die eigene aktive Nische; läuft höchstens einmal pro Tag, weitere Aufrufe sind kostenlos
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { apifyTarget, ApifyTrendSearch, PROVEN_FILTER } from '../_shared/ideas/apifySource.ts';
import { berlinDate } from '../_shared/ideas/date.ts';
import { offTopicReels } from '../_shared/ideas/nicheFit.ts';
import {
  addTranscripts,
  attachTrends,
  MONTH_BUDGET_USD,
  researchTrends,
  trendReference,
  type ClaimResult,
  type TrendRepository,
  type TrendRow,
} from '../_shared/ideas/trendResearch.ts';
import { rotateCreators, trendTags } from '../_shared/ideas/trendTags.ts';
import { makeTopics } from '../_shared/ideas/trendTopics.ts';
import type { ViralReference } from '../_shared/ideas/types.ts';
import { GeminiTranscriber } from '../_shared/media/transcribe.ts';
import { pruneReelMedia, reelStore } from '../_shared/reelStore.ts';
import { getAppSecret } from '../_shared/secrets.ts';

const cronBody = z.object({ brandId: z.uuid() });
/** Größere Videos sprengen Geminis Grenze für mitgeschickte Dateien */
const MAX_TRANSCRIBE_BYTES = 12 * 1024 * 1024;

const TRANSCRIBE_TIMEOUT_MS = 25_000;

/** Nach der Antwort weiterarbeiten: Die App wartet nicht auf die Spracherkennung. */
function background(work: Promise<unknown>) {
  const safe = work.catch((err) => console.warn('Hintergrundarbeit fehlgeschlagen', err));
  (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime?.waitUntil(safe);
}

function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

/** Kopien fremder Reels nur, wenn ausdrücklich eingeschaltet (D-097). */
const copyReels = Deno.env.get('REEL_LOOPS') === 'on';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  let brandId: string | null = null;
  let onlyUserId: string | null = null;
  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret) {
    const { data: valid, error } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
    if (error || valid !== true) return json({ error: 'unauthorized' }, 401);
    const body = cronBody.safeParse(await req.json().catch(() => null));
    if (!body.success) return json({ error: 'invalid_body' }, 400);
    brandId = body.data.brandId;
  } else {
    const token = bearer(req);
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data: auth, error } = await admin.auth.getUser(token);
    if (error || !auth.user) return json({ error: 'unauthorized' }, 401);
    onlyUserId = auth.user.id;
    const { data: profile } = await admin
      .from('profiles')
      .select('active_brand_id')
      .eq('user_id', onlyUserId)
      .maybeSingle();
    brandId = (profile?.active_brand_id as string | null | undefined) ?? null;
  }
  if (!brandId) return json({ error: 'no_brand' }, 409);

  let brandQuery = admin
    .from('brands')
    .select('id, user_id, niche, audience_description, content_pillars, language, trend_tags')
    .eq('id', brandId)
    .eq('is_demo', false);
  if (onlyUserId) brandQuery = brandQuery.eq('user_id', onlyUserId);
  const { data: brand } = await brandQuery.maybeSingle();
  if (!brand) return json({ error: 'no_brand' }, 409);

  const date = berlinDate();
  const run = () => admin.from('trend_runs');
  /** Kosten gelöschter Läufe zählen weiter zum Monatsbudget (D-100); hier ist nichts angefallen, also erst auf 0 */
  const dropRun = async (id: string) => {
    const freed = await run().update({ cost_usd: 0 }).eq('id', id);
    return freed.error ? freed : run().delete().eq('id', id);
  };
  const repo: TrendRepository = {
    async claim(reserve) {
      const { data, error } = await admin.rpc('claim_trend_run', {
        p_brand: brand.id,
        p_user: brand.user_id,
        p_date: date,
        p_reserve: reserve,
        p_month_budget: MONTH_BUDGET_USD,
      });
      if (error) throw error;
      return data as ClaimResult;
    },
    async finish({ status, tags, items, costUsd, reserveUsd }) {
      const { data: booked } = await run().select('cost_usd').eq('brand_id', brand.id).eq('run_date', date).single();
      const { error } = await run()
        .update({
          status,
          tags,
          items,
          // Reservierung durch die echten Kosten ersetzen; ein früherer Versuch von heute bleibt gebucht
          ...(costUsd === null ? {} : { cost_usd: Math.max(0, Number(booked?.cost_usd ?? 0) - reserveUsd) + costUsd }),
          updated_at: new Date().toISOString(),
        })
        .eq('brand_id', brand.id)
        .eq('run_date', date);
      if (error) throw error;
    },
    async release(reserve) {
      const { data } = await run()
        .select('id, attempts, cost_usd')
        .eq('brand_id', brand.id)
        .eq('run_date', date)
        .single();
      if (!data) return;
      // Kosten eines früheren Versuchs von heute bleiben gebucht
      const { error } =
        data.attempts > 1
          ? await run()
              .update({
                status: 'failed',
                attempts: data.attempts - 1,
                cost_usd: Math.max(0, Number(data.cost_usd) - reserve),
              })
              .eq('id', data.id)
          : await dropRun(data.id as string);
      if (error) throw error;
      // Ohne Lauf kein Verbrauch
      if (data.attempts <= 1)
        await admin.rpc('refund_usage', { uid: brand.user_id, p_kind: 'trends', p_ref: `${brand.id}:${date}` });
    },
    async resultLimit() {
      const { data, error } = await admin.rpc('trend_result_limit', { uid: brand.user_id });
      if (error) throw error;
      return data as number | null;
    },
    async known() {
      const { data, error } = await admin
        .from('trend_reels')
        .select('url')
        .eq('brand_id', brand.id)
        .lt('found_on', date);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.url as string));
    },
    async save(rows) {
      // Zweiter Versuch am selben Tag ersetzt den ersten
      const cleared = await admin.from('trend_reels').delete().eq('brand_id', brand.id).eq('found_on', date);
      if (cleared.error) throw cleared.error;
      const { error } = await admin.from('trend_reels').upsert(rows, { onConflict: 'brand_id,url' });
      if (error) throw error;
    },
  };

  try {
    const [apifyToken, geminiKey, models] = await Promise.all([
      getAppSecret(admin, 'apify_token', (k) => Deno.env.get(k)),
      getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k)),
      admin.from('viral_references').select('url').eq('brand_id', brand.id).order('added_at'),
    ]);
    const { status, rows, sources, posts } = await researchTrends(
      {
        token: apifyToken,
        repo,
        // Fremde Videos werden nicht kopiert, außer REEL_LOOPS=on (D-097)
        media: copyReels ? reelStore(admin) : undefined,
        offTopic: (reels) =>
          offTopicReels(
            { niche: brand.niche, audience: brand.audience_description, pillars: brand.content_pillars },
            reels,
            { apiKey: geminiKey, log: console.warn },
          ),
        log: console.warn,
      },
      {
        userId: brand.user_id,
        brandId: brand.id,
        date,
        tags: trendTags(brand, date),
        creators: rotateCreators(
          [...new Set((models.data ?? []).map((m) => apifyTarget(m.url as string)).filter((t): t is string => !!t))],
          date,
          ApifyTrendSearch.MAX_CREATORS,
        ),
      },
    );

    const keep = await pruneReelMedia(admin, brand.id, date, copyReels);
    await admin.from('trend_reels').delete().eq('brand_id', brand.id).lt('found_on', keep);
    const attached = await attachToday(rows);
    // Für die Spracherkennung reicht Instagrams eigene Adresse: Das Video wird gehört und nicht gespeichert
    if (geminiKey && rows.length)
      background(
        transcribeAll(
          rows.map((r) => ({ ...r, video_url: r.video_url ?? sources.get(r.url) ?? null })),
          geminiKey,
        ),
      );
    const topics = await saveTopics(posts, geminiKey);
    return json({ status, trends: rows.length, attached, topics });
  } catch (err) {
    console.error('Trend-Suche fehlgeschlagen', err);
    return json({ error: 'failed' }, 502);
  }

  /** Themen neu bilden: nach jeder Suche, sonst einmalig, wenn es noch keine gibt (D-109). */
  async function saveTopics(found: ViralReference[] | undefined, geminiKey: string | undefined): Promise<number> {
    try {
      if (!found) {
        const { count } = await admin
          .from('trend_topics')
          .select('id', { count: 'exact', head: true })
          .eq('brand_id', brand!.id);
        if (count) return 0;
      }
      const { data } = await admin
        .from('trend_reels')
        .select('*')
        .eq('brand_id', brand!.id)
        .or(PROVEN_FILTER)
        .order('found_on', { ascending: false })
        .limit(40);
      const stored = ((data ?? []) as TrendRow[]).map((r) => ({
        ...trendReference(r),
        hashtags: r.hashtags,
        postedAt: r.posted_at,
      }));
      const topics = await makeTopics(
        { niche: brand!.niche, date, posts: [...(found ?? []), ...stored] },
        { apiKey: geminiKey, log: console.warn },
      );
      if (!topics.length) return 0;
      const old = await admin.from('trend_topics').delete().eq('brand_id', brand!.id);
      if (old.error) throw old.error;
      const { error } = await admin
        .from('trend_topics')
        .insert(topics.map((t) => ({ ...t, user_id: brand!.user_id, brand_id: brand!.id, found_on: date })));
      if (error) throw error;
      return topics.length;
    } catch (err) {
      // Ohne Themen zeigt die App die Videos direkt
      console.warn('Themen nicht gespeichert', err);
      return 0;
    }
  }

  async function transcribeAll(rows: TrendRow[], geminiKey: string): Promise<void> {
    const transcriber = new GeminiTranscriber(geminiKey, undefined, (input, init) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS) }),
    );
    await addTranscripts(rows, {
      async transcribe(videoUrl, duration) {
        const res = await fetch(videoUrl, { signal: AbortSignal.timeout(10_000) });
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!res.ok || bytes.length > MAX_TRANSCRIBE_BYTES) return null;
        const segments = await transcriber.transcribe({
          audioBase64: toBase64(bytes),
          mimeType: 'video/mp4',
          duration,
          language: brand!.language === 'en' ? 'en' : 'de',
        });
        return (
          segments
            .map((s) => s.text)
            .join(' ')
            .slice(0, 3000) || null
        );
      },
      async save(reelUrl, transcript) {
        const { error } = await admin
          .from('trend_reels')
          .update({ transcript })
          .eq('brand_id', brand!.id)
          .eq('url', reelUrl);
        if (error) throw error;
      },
      log: console.warn,
    });
  }

  async function attachToday(fresh: TrendRow[]): Promise<number> {
    let trends = fresh;
    if (!trends.length) {
      const { data } = await admin
        .from('trend_reels')
        .select('*')
        .eq('brand_id', brand!.id)
        .eq('found_on', date)
        .order('rank');
      trends = (data ?? []) as TrendRow[];
    }
    if (!trends.length) return 0;
    const { data: ideas } = await admin
      .from('daily_ideas')
      .select('id, idea_references(url, video_url)')
      .eq('brand_id', brand!.id)
      .eq('source', 'daily')
      .eq('idea_date', date)
      .order('position');
    const refs = attachTrends(brand!.user_id, ideas ?? [], trends);
    if (!refs.length) return 0;
    const { error } = await admin.from('idea_references').insert(refs);
    if (error) throw error;
    return refs.length;
  }
});
