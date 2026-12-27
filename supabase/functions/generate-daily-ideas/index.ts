// Edge Function: erzeugt die 3 täglichen Ideen.
// - Cron (pg_cron → Header x-cron-secret): für alle Nutzer mit abgeschlossenem Onboarding
// - Nutzer (Authorization: Bearer <JWT>): nur für sich selbst, z. B. direkt nach dem Onboarding
import { createClient } from '@supabase/supabase-js';

import { PROVEN_FILTER } from '../_shared/ideas/apifySource.ts';
import { berlinDate } from '../_shared/ideas/date.ts';
import { createIdeaGenerator } from '../_shared/ideas/factory.ts';
import { getAppSecret } from '../_shared/secrets.ts';
import {
  fillMissingCovers,
  generateForUser,
  type FormatRow,
  type IdeasRepository,
  type ProfileRow,
  type RunResult,
} from '../_shared/ideas/pipeline.ts';
import type { ViralSource } from '../_shared/ideas/types.ts';
import { FallbackVisualSource, OpenverseVisualSource, PexelsVisualSource } from '../_shared/ideas/nicheVisual.ts';
import { trendReference, type TrendRow } from '../_shared/ideas/trendResearch.ts';
import { TableViralSource, type ViralRow } from '../_shared/ideas/viralSource.ts';
import { CombinedViralSource, YouTubeShortsViralSource } from '../_shared/ideas/youtubeViralSource.ts';
import { pruneReelMedia, reelStore } from '../_shared/reelStore.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const BRAND_COLUMNS =
  'id, user_id, name, niche, audience_description, audience_age_min, audience_age_max, audience_interests, audience_pain_points, tone, platforms, language, style_notes, goal, content_pillars, camera_style, audience_groups, audience_region, extra_notes';

type BrandQueryRow = Omit<ProfileRow, 'brand_id' | 'display_name' | 'onboarding_completed_at'> & {
  id: string;
  name: string;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  // --- Auth: Cron-Secret ODER Nutzer-JWT ---
  let onlyUserId: string | null = null;
  const cronSecret = req.headers.get('x-cron-secret');
  if (cronSecret) {
    const { data: valid, error } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
    if (error || valid !== true) return json({ error: 'unauthorized' }, 401);
  } else {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return json({ error: 'unauthorized' }, 401);
    onlyUserId = data.user.id;
  }

  const date = berlinDate();
  // Vorlagen-Videos der Kacheln: Kopie im öffentlichen Bucket reel-media, 14 Tage aufbewahrt (D-049)
  const media = reelStore(admin);
  const repo: IdeasRepository = {
    async hasIdeas(brandId, d) {
      const { count, error } = await admin
        .from('daily_ideas')
        .select('id', { count: 'exact', head: true })
        .eq('brand_id', brandId)
        .eq('source', 'daily')
        .eq('idea_date', d);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
    async insertIdeas(rows) {
      const { data, error } = await admin.from('daily_ideas').insert(rows).select('id, position');
      if (error) throw error;
      return data ?? [];
    },
    async insertReferences(rows) {
      const { error } = await admin.from('idea_references').insert(rows);
      if (error) throw error;
    },
    async advanceFormat(formatId, nextPart) {
      const { error } = await admin.from('brand_formats').update({ next_part: nextPart }).eq('id', formatId);
      if (error) throw error;
    },
  };

  // Jede Marke bekommt eigene Tagesideen (D-039); Kontodaten über den FK brands.user_id → profiles
  // brands.user_id zeigt auf auth.users, daher Onboarding-Status separat laden und im Code verbinden
  let profileQuery = admin
    .from('profiles')
    .select('user_id, onboarding_completed_at')
    .not('onboarding_completed_at', 'is', null);
  if (onlyUserId) profileQuery = profileQuery.eq('user_id', onlyUserId);
  const { data: onboarded, error: profileError } = await profileQuery;
  if (profileError) return json({ error: 'profiles_failed' }, 500);
  const completedAt = new Map((onboarded ?? []).map((p) => [p.user_id as string, p.onboarding_completed_at as string]));
  let brands: BrandQueryRow[] = [];
  if (completedAt.size > 0) {
    // Nicht per .in() filtern: ab rund 200 Nutzern wäre die Adresse der Abfrage zu lang
    let brandQuery = admin.from('brands').select(BRAND_COLUMNS).eq('is_demo', false);
    if (onlyUserId) brandQuery = brandQuery.eq('user_id', onlyUserId);
    const { data, error: brandError } = await brandQuery;
    if (brandError) return json({ error: 'brands_failed' }, 500);
    brands = ((data ?? []) as unknown as BrandQueryRow[]).filter((b) => completedAt.has(b.user_id));
  }
  // Pro Nische das älteste aktive Format: dessen nächster Part wird Idee 1 (Plan: 1 von 3 Ideen)
  const formatByBrand = new Map<string, FormatRow>();
  if (brands.length > 0) {
    let formatQuery = admin
      .from('brand_formats')
      .select('id, brand_id, name, intro, style, parts, next_part')
      .eq('active', true);
    if (onlyUserId) formatQuery = formatQuery.eq('user_id', onlyUserId);
    const { data: formats, error: formatError } = await formatQuery.order('created_at');
    if (formatError) return json({ error: 'formats_failed' }, 500);
    for (const { brand_id, ...f } of formats ?? []) if (!formatByBrand.has(brand_id)) formatByBrand.set(brand_id, f);
  }
  const profiles: ProfileRow[] = brands.map(({ id, name, ...b }) => ({
    ...b,
    brand_id: id,
    display_name: name,
    onboarding_completed_at: completedAt.get(b.user_id) ?? null,
    format: formatByBrand.get(id) ?? null,
  }));

  let viralCache: ViralRow[] | null = null;
  // Schlüssel aus Function-Secrets oder aus den App-Einstellungen (Vault, D-035)
  const geminiKey = await getAppSecret(admin, 'gemini_api_key', (k) => Deno.env.get(k));
  const generator = createIdeaGenerator((k) => (k === 'GEMINI_API_KEY' ? geminiKey : Deno.env.get(k)));
  const results: RunResult[] = [];

  // „Neu erstellen“: Beispiel-Ideen von heute durch echte ersetzen, sobald die KI verbunden ist (D-054).
  // Nur unberührte Ideen des Demo-Generators; echte Ideen lassen sich so nicht beliebig oft neu würfeln.
  if (onlyUserId && generator.id !== 'demo' && brands.length > 0) {
    const body = (await req.json().catch(() => null)) as { replaceDemo?: unknown } | null;
    if (body?.replaceDemo === true) {
      for (const b of brands) {
        const { data: today } = await admin
          .from('daily_ideas')
          .select('id, status, generator, projects(id), content_plan(id)')
          .eq('brand_id', b.id)
          .eq('source', 'daily')
          .eq('idea_date', date);
        const untouched = (today ?? []).every(
          (i) =>
            i.status === 'new' &&
            i.generator.startsWith('demo') &&
            !(i.projects as unknown[]).length &&
            !(i.content_plan as unknown[]).length,
        );
        if (!today?.length || !untouched) continue;
        const { error } = await admin
          .from('daily_ideas')
          .delete()
          .in(
            'id',
            today.map((i) => i.id),
          );
        if (error) return json({ error: 'replace_failed' }, 500);
      }
    }
  }

  const youtubeKey = await getAppSecret(admin, 'youtube_api_key', (k) => Deno.env.get(k));
  // Ersatz-Bild/-Video ohne Vorlagen-Video: Pexels (wenn Schlüssel), sonst Openverse (D-050)
  const pexelsKey = await getAppSecret(admin, 'pexels_api_key', (k) => Deno.env.get(k));
  const visuals = new FallbackVisualSource(
    [...(pexelsKey ? [new PexelsVisualSource(pexelsKey)] : []), new OpenverseVisualSource()],
    (err) => console.warn('Bildsuche fehlgeschlagen', err),
  );

  for (const row of profiles) {
    const table = new TableViralSource(async () => {
      if (!viralCache) {
        const { data, error } = await admin
          .from('viral_references')
          .select('niche, url, platform, creator_handle, notes, user_id')
          .is('user_id', null);
        if (error) throw error;
        viralCache = (data ?? []) as ViralRow[];
      }
      const { data: own } = await admin
        .from('viral_references')
        .select('niche, url, platform, creator_handle, notes, user_id')
        .eq('user_id', row.user_id)
        .or(`brand_id.is.null,brand_id.eq.${row.brand_id}`);
      return [...((own ?? []) as ViralRow[]), ...viralCache];
    });
    // Nachweislich erfolgreiche Reels aus der Trend-Suche (research-trends, D-061): Grundlage und Video der drei Ideen
    const { data: trendRows } = await admin
      .from('trend_reels')
      .select('*')
      .eq('brand_id', row.brand_id)
      .or(PROVEN_FILTER)
      // Fehlt der Lauf von heute, tragen auch die Hits der letzten Tage
      .order('found_on', { ascending: false })
      .order('rank')
      .limit(3);
    const trends = ((trendRows ?? []) as TrendRow[]).map(trendReference);
    // Automatisch + kostenlos: bis zu 2 aktuelle virale YouTube Shorts, Rest aus der kuratierten Liste (D-031)
    const viral: ViralSource = trends.length
      ? new CombinedViralSource(
          [
            { source: { findForNiche: () => Promise.resolve(trends) }, max: 3 },
            { source: table, max: 3 },
          ],
          (err) => console.warn('Trends nicht nutzbar', err),
        )
      : youtubeKey
        ? new CombinedViralSource(
            [
              { source: new YouTubeShortsViralSource(youtubeKey), max: 2 },
              { source: table, max: 3 },
            ],
            (err) => console.warn('YouTube-Suche fehlgeschlagen', err),
          )
        : table;
    try {
      await pruneReelMedia(admin, row.brand_id, date);
      results.push(await generateForUser({ repo, generator, viral, log: console.warn, media, visuals }, row, date));
    } catch (err) {
      console.error(`Ideen für Marke ${row.brand_id} fehlgeschlagen`, err);
      results.push({ userId: row.user_id, status: 'skipped' });
    }
  }

  // App-Aufruf: heutige Ideen der aktiven Nische ohne Bild nachrüsten (z. B. nach dem DEMO-Schalter)
  let covers = 0;
  if (onlyUserId) {
    try {
      covers = await backfillCovers(onlyUserId);
    } catch (err) {
      console.warn('Bilder nachrüsten fehlgeschlagen', err);
    }
  }

  const created = results.filter((r) => r.status === 'created').length;
  return json({ date, generator: generator.id, users: results.length, created, covers });

  async function backfillCovers(userId: string): Promise<number> {
    const { data: prof } = await admin.from('profiles').select('active_brand_id').eq('user_id', userId).single();
    const brandId = prof?.active_brand_id as string | null | undefined;
    if (!brandId) return 0;
    const { data: brand } = await admin.from('brands').select('niche').eq('id', brandId).single();
    const { data: rows } = await admin
      .from('daily_ideas')
      .select('id, brand_id, idea_date, position, visual_query, idea_references(is_source, video_url, thumbnail_url)')
      .eq('brand_id', brandId)
      .eq('idea_date', date)
      .is('cover_image_url', null)
      .is('cover_video_url', null)
      .limit(4);
    const missing = (rows ?? []).filter(
      (r) =>
        !(r.idea_references as { is_source: boolean; video_url: string | null; thumbnail_url: string | null }[]).some(
          (ref) => ref.video_url || (ref.is_source && ref.thumbnail_url),
        ),
    );
    return fillMissingCovers(
      {
        visuals,
        media,
        log: console.warn,
        async setCover(id, cover) {
          const { error } = await admin
            .from('daily_ideas')
            .update({ cover_video_url: cover.videoUrl, cover_image_url: cover.imageUrl, cover_credit: cover.credit })
            .eq('id', id);
          if (error) throw error;
        },
      },
      missing,
      (brand?.niche as string | undefined) ?? '',
    );
  }
});
