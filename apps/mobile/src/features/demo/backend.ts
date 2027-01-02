/**
 * Datenbank des Demo-Modus (D-083). Sitzt unter dem Supabase-Client und beantwortet dessen Anfragen aus dem Speicher.
 * So laufen alle Bildschirme unverändert, und nichts davon erreicht den Server: weder Lesen noch Speichern noch Posten.
 * Echt bleiben nur Anmeldung und Erinnerungen, denn sie gehören zu Konto und Gerät. Dazu wird gelesen, ob der Autopilot
 * für dieses Konto freigeschaltet ist (`format_templates` mit Hörprobe), damit die Demo nichts zeigt, was es nicht gibt.
 */
import { parseTimeline } from '@/features/editor/timeline';
import { createDemoDb, demoBilling, demoIdeas, demoSegments, demoVideo, type DemoDb, type DemoTable } from './data';
import { isDemoOn } from './state';

type AnyRow = Record<string, unknown>;

let db: DemoDb | null = null;
const uploads = new Map<string, string>();

/** Beim Einschalten beginnt die Demo immer frisch. */
export function resetDemo() {
  db = null;
  for (const url of uploads.values()) URL.revokeObjectURL(url);
  uploads.clear();
}

const store = () => (db ??= createDemoDb());
const rows = (table: string) => ((store() as Record<string, AnyRow[]>)[table] ??= []);

const REAL =
  /\/auth\/v1\/|\/functions\/v1\/notify$|\/storage\/v1\/object\/sign\/|\/rest\/v1\/(notification_settings|push_subscriptions|format_templates|rpc\/save_push_subscription)$/;

export const demoFetch: typeof fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (!isDemoOn() || REAL.test(url.pathname)) return fetch(input, init);
  const req = new Request(input, init);
  const [, area, path = ''] = /\/(rest|functions|storage)\/v1\/(.*)$/.exec(url.pathname) ?? [];
  if (area === 'rest') return rest(req, url, path);
  if (area === 'functions') return callFunction(path, (await req.json().catch(() => ({}))) as AnyRow);
  if (area === 'storage') return storage(req, decodeURIComponent(path));
  return json({ error: 'demo' }, 404);
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Fertige Videos der Demo: selbst erstellte aus dem Speicher, sonst ein mitgelieferter Clip. null = echte Datei */
export const demoVideoUrl = (path: string) => uploads.get(path) ?? (path.startsWith('demo/') ? demoVideo(path) : null);

async function storage(req: Request, path: string) {
  if (req.method === 'POST' && path.startsWith('object/renders/')) {
    // supabase-js legt die Datei unter einem leeren Namen ins Formular
    const file = ((await req.formData()) as unknown as Map<string, Blob>).get('');
    const key = path.slice('object/renders/'.length);
    if (file) uploads.set(key, URL.createObjectURL(file));
    return json({ Id: key, Key: `renders/${key}` });
  }
  return json([]);
}

/* ---------- Tabellen: genau der Teil von PostgREST, den die App benutzt ---------- */

const RESERVED = ['select', 'order', 'limit', 'offset', 'on_conflict', 'columns', 'or'];
/** Vorgaben der Datenbank für neue Zeilen */
const DEFAULTS: Partial<Record<DemoTable, AnyRow>> = {
  brands: { is_demo: false, trend_tags: [], language: 'de' },
  content_plan: { note: '', planned_on: null, planned_time: null, done_at: null, idea_id: null, reel_url: null },
  campaigns: { archived_at: null },
  projects: {
    campaign_id: null,
    status: 'draft',
    timeline_json: {},
    output_path: null,
    asset_ids: [],
    rendered_at: null,
  },
  posts: {
    trial: false,
    variant: null,
    hook: null,
    error: null,
    permalink: null,
    scheduled_at: null,
    social_account_id: null,
  },
  brand_formats: { active: true, next_part: 1 },
  viral_references: { notes: null, creator_handle: null },
};

function matches(row: AnyRow, column: string, filter: string): boolean {
  const [, op = '', raw = ''] = /^(\w+)\.(.*)$/s.exec(filter) ?? [];
  const value = row[column];
  switch (op) {
    case 'not':
      return !matches(row, column, raw);
    case 'eq':
      return String(value) === raw;
    case 'neq':
      return String(value) !== raw;
    case 'gte':
      return value !== null && value !== undefined && String(value) >= raw;
    case 'is':
      return String(value ?? null) === raw;
    case 'in':
      return (raw.slice(1, -1).match(/"[^"]*"|[^,]+/g) ?? []).some((x) => x.replace(/^"|"$/g, '') === String(value));
    default:
      throw new Error(`Demo-Modus kennt den Filter ${op} nicht`);
  }
}

function select(table: string, url: URL): AnyRow[] {
  // Alles in der Demo gehört der angemeldeten Person
  const filters = [...url.searchParams].filter(([k]) => !RESERVED.includes(k) && k !== 'user_id');
  return rows(table).filter((row) => filters.every(([k, f]) => matches(row, k, f)));
}

function sorted(list: AnyRow[], order: string | null): AnyRow[] {
  const keys = (order ?? '').split(',').filter(Boolean);
  return [...list].sort((a, b) => {
    for (const key of keys) {
      const [column = '', ...flags] = key.split('.');
      const [x, y] = [a[column] ?? null, b[column] ?? null];
      if (x === y) continue;
      const desc = flags.includes('desc');
      if (x === null || y === null)
        return (x === null) === (flags.includes('nullsfirst') || (desc && !flags.includes('nullslast'))) ? -1 : 1;
      return (x < y ? -1 : 1) * (desc ? -1 : 1);
    }
    return 0;
  });
}

/** Verknüpfte Tabellen, die die App mitliest. Überzählige Spalten stören niemanden. */
function withRelations(table: string, row: AnyRow): AnyRow {
  const cover = (p: AnyRow | undefined) => (p?.timeline_json as { cover?: string } | undefined)?.cover ?? null;
  if (table === 'daily_ideas')
    return { ...row, idea_references: rows('idea_references').filter((r) => r.idea_id === row.id) };
  if (table === 'projects')
    return { ...row, cover: cover(row), posts: rows('posts').filter((p) => p.project_id === row.id) };
  if (table === 'posts') {
    const project = rows('projects').find((p) => p.id === row.project_id);
    return {
      ...row,
      brands: { is_demo: false },
      projects: project ? { title: project.title, cover: cover(project) } : null,
    };
  }
  if (table === 'series')
    return {
      ...row,
      series_channels: rows('series_channels')
        .filter((c) => c.series_id === row.id)
        .map((c) => ({ ...c, series_accounts: rows('series_accounts').filter((a) => a.channel_id === c.id) })),
    };
  if (table === 'episodes') {
    const versions = (row.script as { fassungen?: Record<string, { caption?: string }> }).fassungen;
    return {
      ...row,
      episode_variants: variantsOf(row.id).map((v) => ({
        ...v,
        projects: {
          output_path: v.status === 'ready' ? `demo/${String(row.id)}.mp4` : null,
          caption: versions?.[String(v.language)]?.caption ?? '',
        },
        render_jobs: { progress: v.status === 'ready' ? 100 : 60 },
      })),
    };
  }
  return row;
}

const variantsOf = (episode: unknown) => rows('episode_variants').filter((v) => v.episode_id === episode);

async function rest(req: Request, url: URL, table: string): Promise<Response> {
  if (table.startsWith('rpc/')) return callRpc(table.slice(4), (await req.json().catch(() => ({}))) as AnyRow);
  const prefer = req.headers.get('prefer') ?? '';
  const now = new Date().toISOString();
  let result: AnyRow[];

  if (req.method === 'GET') {
    const limit = Number(url.searchParams.get('limit') ?? Infinity);
    result = sorted(select(table, url), url.searchParams.get('order')).slice(0, limit);
  } else if (req.method === 'POST') {
    const body = (await req.json()) as AnyRow | AnyRow[];
    const unique = (url.searchParams.get('on_conflict') ?? 'user_id').split(',');
    result = [body].flat().map((values) => {
      const old = prefer.includes('merge-duplicates')
        ? rows(table).find((r) => unique.every((k) => r[k] === values[k]))
        : undefined;
      if (old) return Object.assign(old, values, { updated_at: now });
      const added = {
        id: `demo-${crypto.randomUUID()}`,
        created_at: now,
        updated_at: now,
        added_at: now,
        ...DEFAULTS[table as DemoTable],
        ...values,
      };
      rows(table).push(added);
      return added;
    });
  } else {
    result = select(table, url);
    if (req.method === 'PATCH') {
      const patch = (await req.json()) as AnyRow;
      for (const row of result) Object.assign(row, patch, { updated_at: now });
    } else {
      const gone = new Set(result);
      (store() as Record<string, AnyRow[]>)[table] = rows(table).filter((r) => !gone.has(r));
    }
  }

  if (req.method !== 'GET' && !prefer.includes('return=representation')) return new Response(null, { status: 204 });
  const out = result.map((r) => withRelations(table, r));
  if (!req.headers.get('accept')?.includes('vnd.pgrst.object')) return json(out);
  return out.length === 1
    ? json(out[0])
    : json({ code: 'PGRST116', message: 'no single row', details: `The result contains ${out.length} rows` }, 406);
}

function callRpc(name: string, args: AnyRow) {
  switch (name) {
    case 'set_account_language': {
      const account = rows('social_accounts').find((a) => a.id === args.p_account);
      if (account) account.language = args.p_language;
      return json(null);
    }
    case 'billing_overview':
      return json(demoBilling(new Date()));
    case 'start_export':
      return json({ allowed: true });
    case 'set_series_active': {
      const series = rows('series').find((s) => s.id === args.p_series);
      if (series) series.active = args.p_active;
      return json(null);
    }
    case 'decide_topic': {
      const topic = rows('series_topics').find((x) => x.id === args.p_topic);
      if (topic) topic.status = args.p_action === 'approve' ? 'verified' : 'rejected';
      return json(topic?.status);
    }
    case 'decide_episode':
      return decideEpisode(args);
    case 'save_series':
      return saveSeries(args);
  }
  return json({ code: 'demo', message: 'demo' }, 400);
}

function decideEpisode({ p_episode: id, p_action: action }: AnyRow) {
  const episode = rows('episodes').find((e) => e.id === id);
  if (!episode) return json({ code: 'P0002', message: 'not_found' }, 400);
  if (action === 'approve') Object.assign(episode, { status: 'scheduled', approved_at: new Date().toISOString() });
  if (action === 'discard') Object.assign(episode, { status: 'discarded', approved_at: null });
  if (action === 'regenerate') {
    // Hier entsteht nichts wirklich, die Folge liegt also sofort wieder zur Freigabe bereit
    for (const v of variantsOf(id)) Object.assign(v, { status: 'ready', take: Number(v.take) + 1 });
    Object.assign(episode, { status: 'review', approved_at: null });
  }
  return json(episode.status);
}

function saveSeries(args: AnyRow) {
  let series = rows('series').find((s) => s.brand_id === args.p_brand && s.template_id === args.p_template);
  if (!series) {
    series = { id: `demo-${crypto.randomUUID()}`, brand_id: args.p_brand, template_id: args.p_template, active: true };
    rows('series').push(series);
  }
  const id = series.id;
  Object.assign(series, { weekdays: args.p_weekdays, post_time: args.p_time, mode: args.p_mode });
  const old = new Set(rows('series_channels').flatMap((c) => (c.series_id === id ? [c.id] : [])));
  const tables = store() as Record<string, AnyRow[]>;
  tables.series_channels = rows('series_channels').filter((c) => !old.has(c.id));
  tables.series_accounts = rows('series_accounts').filter((a) => !old.has(a.channel_id));
  for (const c of args.p_channels as { language: string; voice: string; accounts: string[] }[]) {
    const channel = `demo-${crypto.randomUUID()}`;
    rows('series_channels').push({ id: channel, series_id: id, language: c.language, voice_id: c.voice });
    for (const account of c.accounts) rows('series_accounts').push({ channel_id: channel, social_account_id: account });
  }
  return json(id);
}

/* ---------- Edge Functions ---------- */

function callFunction(name: string, body: AnyRow) {
  switch (name) {
    case 'generate-daily-ideas': {
      const brandId = String(rows('profiles')[0]?.active_brand_id);
      const fresh = demoIdeas(brandId, new Date());
      const today = fresh.daily_ideas[0]?.idea_date;
      const has = rows('daily_ideas').some(
        (i) => i.brand_id === brandId && i.idea_date === today && i.source === 'daily',
      );
      if (!has) addIdeas(fresh);
      return json({ ok: true });
    }
    case 'create-custom-idea': {
      const brandId = String(rows('profiles')[0]?.active_brand_id);
      const trend = rows('trend_reels').find((r) => r.id === body.trendId);
      const { daily_ideas: ideas, idea_references: refs } = demoIdeas(brandId, new Date());
      const id = `demo-${crypto.randomUUID()}`;
      const [idea, ref] = [ideas[0], refs[0]];
      if (!idea || !ref) return json({ error: 'failed' }, 500);
      const campaign = rows('campaigns').find((c) => c.id === body.campaignId);
      const title = String(
        campaign ? `Skript für ${String(campaign.name)}` : (trend?.title ?? body.topic ?? idea.title),
      );
      addIdeas({
        daily_ideas: [
          {
            ...idea,
            id,
            title,
            campaign_id: (campaign?.id as string) ?? null,
            source: 'custom',
            position: null,
            status: 'new',
          },
        ],
        idea_references: [{ ...ref, id: `${id}-ref`, idea_id: id }],
      });
      return json({ id });
    }
    case 'publish-post':
      return publish(body);
    case 'post-assistant': {
      if (body.action === 'hooks')
        return json({
          hooks: [
            'Diesen Fehler mache ich nie wieder.',
            'Was wäre, wenn du morgen nur 10 Minuten brauchst?',
            'Erst das Ergebnis, dann der Trick.',
          ],
        });
      if (body.action === 'versions') {
        const lines = body.lines as unknown[];
        const hooks = {
          instagram: 'Das spart dir jeden Tag 10 Minuten',
          tiktok: 'Warum macht das keiner?',
          youtube: 'Wie geht das schneller?',
        };
        return json({
          versions: Object.fromEntries(
            (body.platforms as (keyof typeof hooks)[]).map((p) => [
              p,
              {
                hook: hooks[p],
                hookB: p === 'instagram' ? 'Diesen Fehler machen fast alle' : undefined,
                opening: p === 'tiktok' && lines.length > 2 ? { from: 2, to: 2 } : null,
                drop: p === 'tiktok' && lines.length > 3 ? [1] : [],
                caption: String(body.caption) || String(body.title),
              },
            ]),
          ),
        });
      }
      const caption = String(body.caption);
      const first = caption.split('\n')[0] ?? caption;
      return json({
        captions: Object.fromEntries(
          (body.platforms as string[]).map((p) => [
            p,
            p === 'instagram' ? caption : p === 'snapchat' ? first : `${first} #shorts`,
          ]),
        ),
      });
    }
    case 'analyze-video':
      return json({
        breakdown: {
          hook: 'Das Ergebnis ist zuerst zu sehen, dann erst die Erklärung.',
          why: 'Man will wissen, wie es dazu kam. Schnelle Schnitte halten das Tempo.',
          shots: [
            {
              from: 0,
              to: 2,
              picture: 'Fertiges Ergebnis groß im Bild',
              camera: 'Nah, ruhig',
              onScreen: 'Große Überschrift',
              audio: 'Sprache und Musik',
            },
            {
              from: 2,
              to: 8,
              picture: 'Creator erklärt den ersten Schritt',
              camera: 'Halbnah, auf Augenhöhe',
              onScreen: 'Untertitel',
              audio: 'Sprache',
            },
          ],
          remake: ['Zeig zuerst dein Ergebnis.', 'Erklär dann in drei kurzen Schritten.'],
        },
      });
    case 'sync-insights':
      return json({ synced: rows('social_accounts').length, failed: 0 });
    case 'research-trends':
      return json({ status: 'done', trends: 0, attached: 0 });
    case 'transcribe':
      return json({ segments: demoSegments() });
    case 'broll':
      return json({ items: [] });
    case 'billing':
      // Kein Kauf, kein Kundenportal
      return json({ error: 'sales_closed' }, 409);
    case 'social-connect':
      // Beispielkonten haben kein Profilbild
      if (body.action === 'avatar') return json({ image: null });
      if (body.action !== 'disconnect') break;
      (store() as Record<string, AnyRow[]>).social_accounts = rows('social_accounts').filter(
        (a) => a.id !== body.accountId,
      );
      (store() as Record<string, AnyRow[]>).social_videos = rows('social_videos').filter(
        (v) => v.social_account_id !== body.accountId,
      );
      return json({ ok: true });
  }
  return json({ error: 'failed' }, 400);
}

function addIdeas(fresh: ReturnType<typeof demoIdeas>) {
  // Ideen von gestern machen Platz, falls die Demo über Mitternacht offen bleibt
  const ids = new Set(fresh.daily_ideas.map((i) => i.id));
  const target = store();
  target.daily_ideas = [...(target.daily_ideas ?? []).filter((i) => !ids.has(i.id)), ...fresh.daily_ideas];
  target.idea_references = [
    ...(target.idea_references ?? []).filter((r) => !ids.has(r.idea_id)),
    ...fresh.idea_references,
  ];
}

/** Tut so, als würde gepostet: Der Beitrag landet nur in der Demo. */
function publish(body: AnyRow) {
  const now = new Date().toISOString();
  if (body.action === 'check') {
    const post = rows('posts').find((p) => p.id === body.postId);
    return json({ postId: body.postId, status: post?.status === 'draft' ? 'inbox' : 'published', permalink: null });
  }
  if (body.action === 'cancel') {
    (store() as Record<string, AnyRow[]>).posts = rows('posts').filter((p) => p.id !== body.postId);
    return json({ ok: true });
  }
  const planned = body.action === 'plan';
  const inbox = body.platform === 'tiktok';
  const instagram =
    body.platform === 'instagram'
      ? parseTimeline(rows('projects').find((p) => p.id === body.projectId)?.timeline_json).versions?.instagram
      : undefined;
  const id = `demo-${crypto.randomUUID()}`;
  // Ein neuer Beitrag ersetzt den Termin für dieselbe Plattform
  (store() as Record<string, AnyRow[]>).posts = rows('posts').filter(
    (p) =>
      !(
        p.status === 'planned' &&
        p.project_id === body.projectId &&
        p.platform === body.platform &&
        (!p.variant || !body.variant || p.variant === body.variant)
      ),
  );
  rows('posts').push({
    ...DEFAULTS.posts,
    id,
    brand_id: rows('projects').find((p) => p.id === body.projectId)?.brand_id ?? null,
    project_id: body.projectId,
    social_account_id: body.accountId,
    platform: body.platform,
    caption: body.caption,
    ai_generated: body.aiGenerated,
    trial: !!body.trial || !!body.variant,
    variant: body.variant ?? null,
    hook: (body.variant === 'b' ? instagram?.test?.hook : instagram?.hook) ?? null,
    method: 'api',
    source: 'human',
    status: planned ? 'planned' : inbox ? 'draft' : 'published',
    scheduled_at: planned ? body.at : null,
    published_at: planned || inbox ? null : now,
    created_at: now,
    updated_at: now,
  });
  return json({ postId: id, status: inbox ? 'inbox' : 'published', permalink: null });
}
