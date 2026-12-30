// Edge Function: erzeugt die 3 täglichen Ideen.
// - Cron (pg_cron → Header x-cron-secret): für alle Nutzer mit abgeschlossenem Onboarding
// - Nachholen (pg_cron, body mode=retry): nur Nischen, deren Ideen heute an der überlasteten KI gescheitert sind
// - Nutzer (Authorization: Bearer <JWT>): nur für sich selbst, z. B. direkt nach dem Onboarding
import { createClient } from '@supabase/supabase-js';

import { PROVEN_FILTER } from '../_shared/ideas/apifySource.ts';
import { berlinDate } from '../_shared/ideas/date.ts';
import { createIdeaGenerator } from '../_shared/ideas/factory.ts';
import { loadOwnVideos } from '../_shared/ideas/ownVideos.ts';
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
import { attachExamples, trendReference, type TrendRow } from '../_shared/ideas/trendResearch.ts';
import { PreferredViralSource, TableViralSource, type ViralRow } from '../_shared/ideas/viralSource.ts';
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

/** Danach fängt ein Nachhol-Lauf keine weitere Nische an: Eine dauert bis zu 2 Minuten, die Function lebt 150 Sekunden */
const RETRY_BUDGET_MS = 20_000;

/** So oft löst ein Konto am Tag selbst Tagesideen aus (je Nische ein Lauf); der tägliche Cron zählt nicht mit */
const MAX_USER_RUNS_PER_DAY = 25;

/** Kopien fremder Reels nur, wenn ausdrücklich eingeschaltet (D-097). */
const copyReels = Deno.env.get('REEL_LOOPS') === 'on';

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
  // Öffentlicher Bucket reel-media für Ersatzbilder (D-050); Kopien fremder Reels nur mit REEL_LOOPS=on (D-097)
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
    samples: {
      async find(brandId, d) {
        const { data, error } = await admin
          .from('daily_ideas')
          .select('id, position, format_id, format_part, status, generator, projects(id), content_plan(id)')
          .eq('brand_id', brandId)
          .eq('source', 'daily')
          .eq('idea_date', d);
        if (error) throw error;
        // Echte Ideen lassen sich so nicht beliebig oft neu würfeln
        const untouched = (data ?? []).every(
          (i) => i.status === 'new' && i.generator.startsWith('demo') && !i.projects.length && !i.content_plan.length,
        );
        return data?.length && untouched ? data : null;
      },
      async replace(rows) {
        // Ein Befehl für alle drei: entweder ganz ersetzt oder gar nicht
        const { error } = await admin.from('daily_ideas').upsert(rows, { onConflict: 'id' });
        if (error) throw error;
        const { error: refError } = await admin
          .from('idea_references')
          .delete()
          .in(
            'idea_id',
            rows.map((row) => row.id),
          );
        if (refError) throw refError;
      },
      async markBusy(ids) {
        const { error } = await admin.from('daily_ideas').update({ generator: 'demo-fallback' }).in('id', ids);
        if (error) throw error;
      },
    },
  };
  const body = (await req.json().catch(() => null)) as { mode?: unknown; replaceDemo?: unknown } | null;
  // Nachholen (Cron, D-080): nur Nischen, deren Ideen heute an der überlasteten KI gescheitert sind
  const retry = !onlyUserId && body?.mode === 'retry';

  // Jede Marke bekommt eigene Tagesideen (D-039); Kontodaten über den FK brands.user_id → profiles
  // brands.user_id zeigt auf auth.users, daher Onboarding-Status separat laden und im Code verbinden
  let profileQuery = admin
    .from('profiles')
    .select('user_id, onboarding_completed_at, active_brand_id, example_platform')
    .not('onboarding_completed_at', 'is', null);
  if (onlyUserId) profileQuery = profileQuery.eq('user_id', onlyUserId);
  const { data: onboarded, error: profileError } = await profileQuery;
  if (profileError) return json({ error: 'profiles_failed' }, 500);
  const completedAt = new Map((onboarded ?? []).map((p) => [p.user_id as string, p.onboarding_completed_at as string]));
  // Bevorzugte Plattform für Beispiele (D-105)
  const platformOf = new Map(
    (onboarded ?? []).map((p) => [p.user_id as string, p.example_platform as 'instagram' | 'youtube' | null]),
  );
  const activeBrands = new Set((onboarded ?? []).map((p) => p.active_brand_id as string | null));
  let brands: BrandQueryRow[] = [];
  if (completedAt.size > 0) {
    // Nicht per .in() filtern: ab rund 200 Nutzern wäre die Adresse der Abfrage zu lang
    let brandQuery = admin.from('brands').select(BRAND_COLUMNS).eq('is_demo', false);
    if (onlyUserId) brandQuery = brandQuery.eq('user_id', onlyUserId);
    const { data, error: brandError } = await brandQuery;
    if (brandError) return json({ error: 'brands_failed' }, 500);
    brands = ((data ?? []) as unknown as BrandQueryRow[])
      .filter((b) => completedAt.has(b.user_id))
      // Reicht das Kontingent nur für eine Nische, dann für die geöffnete
      .sort((a, b) => Number(activeBrands.has(b.id)) - Number(activeBrands.has(a.id)));
  }
  if (retry) {
    const { data: waiting, error } = await admin
      .from('daily_ideas')
      .select('brand_id')
      .eq('source', 'daily')
      .eq('idea_date', date)
      .eq('generator', 'demo-fallback')
      .eq('status', 'new');
    if (error) return json({ error: 'retry_failed' }, 500);
    const ids = new Set((waiting ?? []).map((i) => i.brand_id as string));
    // Zufällige Reihenfolge, damit eine einzelne Nische die anderen nicht dauerhaft aufhält
    brands = brands.filter((b) => ids.has(b.id)).sort(() => Math.random() - 0.5);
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
  // „Neu erstellen“ (D-054) und Nachholen: Beispiel-Ideen ersetzen, sobald die KI antwortet
  const replaceSamples = generator.id !== 'demo' && (retry || (!!onlyUserId && body?.replaceDemo === true));
  if (retry && !replaceSamples) return json({ date, generator: generator.id, users: 0, created: 0, covers: 0 });
  const started = Date.now();

  const youtubeKey = await getAppSecret(admin, 'youtube_api_key', (k) => Deno.env.get(k));
  // Ersatz-Bild/-Video ohne Vorlagen-Video: Pexels (wenn Schlüssel), sonst Openverse (D-050)
  const pexelsKey = await getAppSecret(admin, 'pexels_api_key', (k) => Deno.env.get(k));
  const visuals = new FallbackVisualSource(
    [...(pexelsKey ? [new PexelsVisualSource(pexelsKey)] : []), new OpenverseVisualSource()],
    (err) => console.warn('Bildsuche fehlgeschlagen', err),
  );

  for (const row of profiles) {
    // Was auf den eigenen Konten am besten lief, lenkt die neuen Ideen (D-096)
    row.own_videos = await loadOwnVideos(admin, row.user_id);
    // Beim Nachholen vor dem Zeitlimit der Function aufhören, der nächste Lauf macht weiter
    if (retry && (Date.now() - started > RETRY_BUDGET_MS || results.at(-1)?.status === 'busy')) break;
    const viral = await viralFor(row.user_id, row.brand_id, platformOf.get(row.user_id) ?? null);
    try {
      await pruneReelMedia(admin, row.brand_id, date, copyReels);
      results.push(
        await generateForUser(
          {
            repo,
            generator,
            viral,
            log: console.warn,
            media,
            copyReels,
            visuals,
            replaceSamples,
            allowance: allowance(row),
          },
          row,
          date,
        ),
      );
    } catch (err) {
      console.error(`Ideen für Marke ${row.brand_id} fehlgeschlagen`, err);
      results.push({ userId: row.user_id, status: 'skipped' });
    }
  }

  // App-Aufruf: Beispiele der bevorzugten Plattform an die heutigen Ideen hängen (D-105)
  let examples = 0;
  const platform = onlyUserId ? platformOf.get(onlyUserId) : null;
  if (onlyUserId && platform) {
    try {
      examples = await backfillExamples(onlyUserId, platform);
    } catch (err) {
      console.warn('Beispiele nachrüsten fehlgeschlagen', err);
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
  return json({ date, generator: generator.id, users: results.length, created, covers, examples });

  async function viralFor(userId: string, brandId: string, platform: 'instagram' | 'youtube' | null) {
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
        .eq('user_id', userId)
        .or(`brand_id.is.null,brand_id.eq.${brandId}`);
      return [...((own ?? []) as ViralRow[]), ...viralCache];
    });
    // Nachweislich erfolgreiche Reels aus der Trend-Suche (research-trends, D-061): Grundlage und Video der drei Ideen
    const { data: trendRows } = await admin
      .from('trend_reels')
      .select('*')
      .eq('brand_id', brandId)
      .or(PROVEN_FILTER)
      // Fehlt der Lauf von heute, tragen auch die Hits der letzten Tage
      .order('found_on', { ascending: false })
      .order('rank')
      .limit(3);
    const trends = ((trendRows ?? []) as TrendRow[]).map(trendReference);
    const trendSource: ViralSource = { findForNiche: () => Promise.resolve(trends) };
    // Automatisch + kostenlos: aktuelle virale YouTube Shorts, Rest aus der kuratierten Liste (D-031)
    const youtube = youtubeKey ? new YouTubeShortsViralSource(youtubeKey) : null;
    const combine = (first: ViralSource | null, max: number, tableMax = 3) =>
      first
        ? new CombinedViralSource(
            [
              { source: first, max },
              { source: table, max: tableMax },
            ],
            (err) => console.warn('Beispiel-Suche fehlgeschlagen', err),
          )
        : table;
    const usual = trends.length ? combine(trendSource, 3) : combine(youtube, 2);
    if (!platform) return usual;
    const preferred =
      platform === 'youtube' ? combine(youtube, 3, 10) : combine(trends.length ? trendSource : null, 3, 10);
    return new PreferredViralSource(preferred, platform, usual);
  }

  async function backfillExamples(userId: string, platform: 'instagram' | 'youtube'): Promise<number> {
    const { data: prof } = await admin.from('profiles').select('active_brand_id').eq('user_id', userId).single();
    const brandId = prof?.active_brand_id as string | null | undefined;
    if (!brandId) return 0;
    const { data: brand } = await admin.from('brands').select('niche').eq('id', brandId).eq('is_demo', false).single();
    if (!brand) return 0;
    const { data: rows, error } = await admin
      .from('daily_ideas')
      .select('id, idea_references(platform)')
      .eq('brand_id', brandId)
      .eq('source', 'daily')
      .eq('idea_date', date)
      .order('position');
    if (error) throw error;
    const ideas = (rows ?? []) as { id: string; idea_references: { platform: string }[] }[];
    if (ideas.every((i) => i.idea_references.some((r) => r.platform === platform))) return 0;
    const source = await viralFor(userId, brandId, platform);
    const found = await source.findForNiche((brand.niche as string | null) ?? '', [platform], 3);
    const inserts = attachExamples(userId, ideas, found, platform);
    if (inserts.length) await repo.insertReferences(inserts);
    return inserts.length;
  }

  function allowance(row: ProfileRow) {
    return {
      async start() {
        if (onlyUserId) {
          const { data: within, error: quotaError } = await admin.rpc('consume_ai_quota', {
            uid: onlyUserId,
            usage_kind: 'daily_ideas',
            max_per_day: MAX_USER_RUNS_PER_DAY,
          });
          if (quotaError) throw quotaError;
          if (within !== true) return 0;
        }
        const { data, error } = await admin.rpc('start_daily_ideas', {
          uid: row.user_id,
          p_brand: row.brand_id,
          p_date: date,
        });
        if (error) throw error;
        return data as number;
      },
      async refund() {
        const { error } = await admin.rpc('refund_usage', {
          uid: row.user_id,
          p_kind: 'ideas',
          p_ref: `daily:${date}:${row.brand_id}`,
        });
        if (error) console.error('Kontingent nicht zurückgegeben', error);
      },
    };
  }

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
