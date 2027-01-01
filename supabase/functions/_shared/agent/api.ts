/**
 * Was ein eigener Agent tun darf: Video hochladen, Post einreichen, Stand nachsehen (D-111 bis D-114).
 * Dieselbe Logik für REST (/agent/v1) und MCP (/agent/mcp). Gepostet wird über publishService, also mit
 * denselben Konten, Limits und Prüfungen wie aus der App.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { chooseAccount } from '../social/account.ts';
import { publishService, type PostOrigin } from '../social/publishHandler.ts';

/** Nur sehr kleine Dateien sind sicher kein Video. */
const MIN_VIDEO_BYTES = 10_000;
const MAX_PLAN_MS = 90 * 86_400_000;
const UPLOADS_PER_DAY = 50;
/** So lange darf das Hochladen zur Plattform dauern, bevor ein Auftrag als abgebrochen gilt. */
const PUBLISH_WINDOW_MS = 10 * 60_000;

export type Deps = {
  admin: SupabaseClient;
  env: (key: string) => string | undefined;
  fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
};
export type Caller = { keyId: string; userId: string; postMode: 'review' | 'direct' };
export type Result = { status: number; body: Record<string, unknown> };

export const inputs = {
  list_accounts: z.object({}),
  get_ideas_today: z.object({}),
  list_used_footage: z.object({}),
  create_video_upload: z.object({}),
  submit_post: z.object({
    videoId: z.uuid().describe('videoId aus create_video_upload, nach dem Hochladen der Datei'),
    platform: z.enum(['instagram', 'tiktok', 'youtube']),
    caption: z.string().max(2200).describe('Text zum Beitrag inklusive Hashtags'),
    title: z.string().trim().min(1).max(200).optional().describe('Titel (YouTube und Videoliste der App)'),
    brandId: z.uuid().optional().describe('Nische aus list_accounts; ohne Angabe die aktive'),
    accountId: z.uuid().optional().describe('Konto aus list_accounts, falls es mehrere gibt'),
    publishAt: z.iso
      .datetime({ offset: true })
      .optional()
      .describe('ISO-Zeit mit Zeitzone, höchstens 90 Tage im Voraus; ohne Angabe sofort'),
    aiGenerated: z.boolean().default(false).describe('true, wenn Bild oder Stimme mit KI erzeugt wurden'),
    footage: z.array(z.string().trim().min(1).max(300)).max(100).default([]).describe('Namen der Rohdateien'),
    idempotencyKey: z.string().min(1).max(200).optional().describe('Gleicher Wert = kein zweiter Auftrag'),
  }),
  list_posts: z.object({ limit: z.number().int().min(1).max(100).default(30) }),
  get_post: z.object({ id: z.uuid() }),
  cancel_post: z.object({ id: z.uuid() }),
};
export type Tool = keyof typeof inputs;

export const SCOPES: Record<Tool, string> = {
  list_accounts: 'posts:read',
  get_ideas_today: 'ideas:read',
  list_used_footage: 'footage:read',
  create_video_upload: 'projects:write',
  submit_post: 'posts:write',
  list_posts: 'posts:read',
  get_post: 'posts:read',
  cancel_post: 'posts:write',
};

type Submission = {
  id: string;
  user_id: string;
  api_key_id: string | null;
  project_id: string;
  platform: 'instagram' | 'tiktok' | 'youtube';
  account_id: string | null;
  caption: string;
  publish_at: string | null;
  ai_generated: boolean;
  footage: string[];
  status: string;
  post_id: string | null;
  error: string | null;
  decided_at: string | null;
  created_at: string;
};
type Post = {
  id: string;
  project_id: string | null;
  platform: string;
  status: string;
  method: string;
  caption: string;
  scheduled_at: string | null;
  published_at: string | null;
  permalink: string | null;
  error: string | null;
  source: string;
  created_at: string;
};
const POST_FIELDS =
  'id, project_id, platform, status, method, caption, scheduled_at, published_at, permalink, error, source, created_at';
const POST_STATE: Record<string, string> = {
  planned: 'planned',
  scheduled: 'processing',
  draft: 'inbox',
  published: 'published',
  failed: 'failed',
};

/** Ein Stand für den Agent, egal ob der Auftrag noch wartet oder schon ein Beitrag ist. */
function stateOf(s: Submission, post: Post | undefined): string {
  if (s.status === 'pending') return 'waiting_approval';
  if (s.status === 'publishing') return 'processing';
  if (s.status !== 'approved') return s.status;
  // Beitrag in der App gestrichen
  return post ? (POST_STATE[post.status] ?? post.status) : 'cancelled';
}

function view(s: Submission, post?: Post) {
  return {
    id: s.id,
    videoId: s.project_id,
    platform: s.platform,
    state: stateOf(s, post),
    caption: post?.caption ?? s.caption,
    publishAt: post?.scheduled_at ?? s.publish_at,
    publishedAt: post?.published_at ?? null,
    permalink: post?.permalink ?? null,
    error: post?.error ?? s.error,
    footage: s.footage,
    createdAt: s.created_at,
    source: 'agent',
  };
}

const ok = (body: Record<string, unknown>, status = 200): Result => ({ status, body });
const fail = (status: number, error: string, extra: Record<string, unknown> = {}): Result => ({
  status,
  body: { error, ...extra },
});

export function agentApi(deps: Deps) {
  const { admin } = deps;
  const service = publishService(deps);
  const submissions = () => admin.from('agent_submissions');

  const postsById = async (userId: string, ids: (string | null)[]) => {
    const wanted = ids.filter((id): id is string => Boolean(id));
    if (!wanted.length) return new Map<string, Post>();
    const { data, error } = await admin.from('posts').select(POST_FIELDS).eq('user_id', userId).in('id', wanted);
    if (error) throw new Error(error.message);
    return new Map(((data ?? []) as Post[]).map((p) => [p.id, p]));
  };

  const load = async (userId: string, id: string) => {
    const { data } = await submissions().select('*').eq('user_id', userId).eq('id', id).maybeSingle();
    const s = data as Submission | null;
    if (!s) return null;
    return { s, post: (await postsById(userId, [s.post_id])).get(s.post_id ?? '') };
  };

  const update = async (id: string, values: Record<string, unknown>) => {
    const { error } = await submissions().update(values).eq('id', id);
    if (error) throw new Error(error.message);
  };

  /**
   * Freigegebenen Auftrag posten. Nur wer ihn von „pending“ auf „publishing“ setzt, darf das.
   * Lehnt der Server ab (kein Konto, Limit), bekommt der Auftrag den Stand `onRefusal`.
   */
  const execute = async (userId: string, id: string, origin: PostOrigin, onRefusal: 'pending' | 'failed') => {
    const { data } = await submissions()
      .update({ status: 'publishing', error: null, decided_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'pending')
      .select('*')
      .maybeSingle();
    const s = data as Submission | null;
    if (!s) return fail(409, 'not_pending');
    const base = {
      projectId: s.project_id,
      platform: s.platform,
      caption: s.caption,
      accountId: s.account_id ?? undefined,
      aiGenerated: s.ai_generated,
    };
    // Ein Termin, der beim Freigeben schon vorbei ist, heißt: jetzt
    const later = s.publish_at && new Date(s.publish_at).getTime() > Date.now() + 60_000;
    let code = 'server_error';
    let status = 500;
    try {
      const res = await service.publish(
        userId,
        later ? { ...base, action: 'plan', at: s.publish_at as string } : { ...base, action: 'create' },
        origin,
      );
      const body = (await res.json()) as { postId?: string; error?: string };
      if (res.ok && body.postId) {
        await update(id, { status: 'approved', post_id: body.postId });
        const done = await load(userId, id);
        return ok(view(done!.s, done!.post));
      }
      code = body.error ?? code;
      status = res.status;
    } catch (err) {
      console.error('Agent-Post', err);
    }
    await update(id, { status: onRefusal, error: code });
    return fail(status, code, { id });
  };

  /** Video des Agents als fertiges Projekt anlegen; ein zweiter Auftrag nutzt dasselbe. */
  const projectFor = async (userId: string, input: z.infer<typeof inputs.submit_post>) => {
    const find = async () => {
      const { data } = await admin
        .from('projects')
        .select('id, brand_id, output_path')
        .eq('id', input.videoId)
        .eq('user_id', userId)
        .maybeSingle();
      return data as { id: string; brand_id: string | null; output_path: string | null } | null;
    };
    const existing = await find();
    if (existing) return existing.output_path ? existing : fail(409, 'video_missing');

    const path = `${userId}/agent/${input.videoId}.mp4`;
    const { data: file } = await admin.storage.from('renders').info(path);
    if (!file || (file.size ?? 0) < MIN_VIDEO_BYTES) return fail(409, 'video_missing');

    let brandId = input.brandId;
    if (!brandId) {
      const { data } = await admin.from('profiles').select('active_brand_id').eq('user_id', userId).maybeSingle();
      brandId = (data?.active_brand_id as string | null) ?? undefined;
    } else {
      const { data } = await admin.from('brands').select('id').eq('id', brandId).eq('user_id', userId).maybeSingle();
      if (!data) return fail(400, 'unknown_brand');
    }
    const row = {
      id: input.videoId,
      user_id: userId,
      brand_id: brandId ?? null,
      title: input.title ?? 'Agent-Video',
      caption: input.caption,
      output_path: path,
      status: 'ready',
      rendered_at: new Date().toISOString(),
      timeline_json: { exported: true },
    };
    const { error } = await admin.from('projects').insert(row);
    return error ? ((await find()) ?? fail(409, 'video_missing')) : row;
  };

  const submit = async (caller: Caller, input: z.infer<typeof inputs.submit_post>): Promise<Result> => {
    const { userId, keyId } = caller;
    if (input.idempotencyKey) {
      const { data } = await submissions()
        .select('*')
        .eq('user_id', userId)
        .eq('api_key_id', keyId)
        .eq('idempotency_key', input.idempotencyKey)
        .maybeSingle();
      const s = data as Submission | null;
      if (s) return ok(view(s, (await postsById(userId, [s.post_id])).get(s.post_id ?? '')));
    }
    const at = input.publishAt ? new Date(input.publishAt).getTime() : null;
    if (at !== null && (at < Date.now() - 60_000 || at > Date.now() + MAX_PLAN_MS)) return fail(400, 'invalid_time');

    const project = await projectFor(userId, input);
    if ('status' in project && 'body' in project) return project;

    const { data: accounts } = await admin
      .from('social_accounts')
      .select('id, provider, external_profile_id, language, status')
      .eq('user_id', userId)
      .eq('platform', input.platform);
    const { data: brand } = await admin
      .from('brands')
      .select('language')
      .eq('id', project.brand_id)
      .eq('user_id', userId)
      .maybeSingle();
    const choice = chooseAccount((accounts ?? []) as Parameters<typeof chooseAccount>[0], {
      accountId: input.accountId,
      language: (brand?.language as string | undefined) ?? null,
    });
    if ('error' in choice) return fail(412, choice.error);

    // Dasselbe Video nie doppelt auf eine Plattform; Gescheitertes und Gestrichenes darf neu
    const { data: active } = await submissions()
      .select('*')
      .eq('user_id', userId)
      .eq('project_id', project.id)
      .eq('platform', input.platform)
      .in('status', ['pending', 'publishing', 'approved']);
    const rows = (active ?? []) as Submission[];
    const linked = await postsById(
      userId,
      rows.map((r) => r.post_id),
    );
    for (const row of rows) {
      const stuck = row.status === 'publishing' && Date.now() - Date.parse(row.decided_at ?? '') > PUBLISH_WINDOW_MS;
      const state = stuck ? 'failed' : stateOf(row, linked.get(row.post_id ?? ''));
      if (state !== 'failed' && state !== 'cancelled') return fail(409, 'already_submitted', { id: row.id });
      await update(row.id, { status: state });
    }
    const { data: posted } = await admin
      .from('posts')
      .select(POST_FIELDS)
      .eq('user_id', userId)
      .eq('project_id', project.id)
      .eq('platform', input.platform);
    if (((posted ?? []) as Post[]).some((p) => p.status !== 'failed')) return fail(409, 'already_posted');

    const { data: created, error } = await submissions()
      .insert({
        user_id: userId,
        api_key_id: keyId,
        project_id: project.id,
        platform: input.platform,
        account_id: choice.account.id,
        caption: input.caption,
        publish_at: input.publishAt ?? null,
        ai_generated: input.aiGenerated,
        footage: input.footage,
        status: 'pending',
        post_id: null,
        error: null,
        idempotency_key: input.idempotencyKey ?? null,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error || !created) return fail(409, 'already_submitted');
    const s = created as Submission;
    if (caller.postMode === 'direct') return execute(userId, s.id, { source: 'agent', agent_id: keyId }, 'failed');
    return ok(view(s), 202);
  };

  const run: { [T in Tool]: (caller: Caller, input: z.infer<(typeof inputs)[T]>) => Promise<Result> } = {
    list_accounts: async ({ userId, postMode }) => {
      const { data: accounts } = await admin
        .from('social_accounts')
        .select('id, platform, display_name, language, status')
        .eq('user_id', userId);
      const { data: brands } = await admin.from('brands').select('id, name, niche, language').eq('user_id', userId);
      return ok({ postMode, accounts: accounts ?? [], brands: brands ?? [] });
    },
    get_ideas_today: async ({ userId }) => {
      // „Heute“ nach deutscher Zeit, dorthin richtet sich die App
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
      const { data, error } = await admin.from('daily_ideas').select('*').eq('user_id', userId).eq('idea_date', today);
      if (error) throw new Error(error.message);
      const ideas = ((data ?? []) as Record<string, unknown>[]).map(({ user_id: _, ...idea }) => idea);
      return ok({ date: today, ideas });
    },
    list_used_footage: async ({ userId }) => {
      const { data } = await submissions()
        .select('footage, status')
        .eq('user_id', userId)
        .in('status', ['pending', 'publishing', 'approved'])
        .order('created_at', { ascending: false })
        .limit(1000);
      const names = ((data ?? []) as Submission[]).flatMap((s) => s.footage);
      return ok({ footage: [...new Set(names)] });
    },
    create_video_upload: async ({ userId }) => {
      const { data: recent } = await admin
        .from('agent_runs')
        .select('id')
        .eq('user_id', userId)
        .eq('action', 'agent.create_video_upload')
        .gt('created_at', new Date(Date.now() - 86_400_000).toISOString())
        .limit(UPLOADS_PER_DAY);
      if ((recent?.length ?? 0) >= UPLOADS_PER_DAY) return fail(429, 'upload_limit');
      const videoId = crypto.randomUUID();
      const { data, error } = await admin.storage
        .from('renders')
        .createSignedUploadUrl(`${userId}/agent/${videoId}.mp4`);
      if (error || !data) throw new Error(error?.message ?? 'no upload url');
      return ok({
        videoId,
        uploadUrl: data.signedUrl,
        howTo: 'curl -X PUT -H "Content-Type: video/mp4" --data-binary @video.mp4 "<uploadUrl>"',
        limits: 'MP4 (H.264/AAC), 9:16, höchstens 50 MB',
      });
    },
    submit_post: submit,
    list_posts: async ({ userId }, { limit }) => {
      const { data: subs } = await submissions()
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      const rows = (subs ?? []) as Submission[];
      const linked = await postsById(
        userId,
        rows.map((r) => r.post_id),
      );
      const { data: own } = await admin
        .from('posts')
        .select(POST_FIELDS)
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit);
      // Selbst in der App Gepostetes gehört auch zum Bild: wann ging was raus?
      const manual = ((own ?? []) as Post[])
        .filter((p) => p.source !== 'agent')
        .map((p) => ({
          id: p.id,
          videoId: p.project_id,
          platform: p.platform,
          state: POST_STATE[p.status] ?? p.status,
          caption: p.caption,
          publishAt: p.scheduled_at,
          publishedAt: p.published_at,
          permalink: p.permalink,
          error: p.error,
          footage: [] as string[],
          createdAt: p.created_at,
          source: 'app',
        }));
      const all = [...rows.map((s) => view(s, linked.get(s.post_id ?? ''))), ...manual]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
      return ok({ posts: all });
    },
    get_post: async ({ userId }, { id }) => {
      const found = await load(userId, id);
      return found ? ok(view(found.s, found.post)) : fail(404, 'not_found');
    },
    cancel_post: async ({ userId, keyId }, { id }) => {
      const found = await load(userId, id);
      // Nur eigene Aufträge: ein Agent streicht nicht, was ein anderer eingereicht hat
      if (!found || found.s.api_key_id !== keyId) return fail(404, 'not_found');
      const state = stateOf(found.s, found.post);
      if (state === 'planned') {
        const res = await service.cancel(userId, found.post!.id);
        if (!res.ok) return fail(res.status, 'not_saved');
      } else if (state !== 'waiting_approval') return fail(409, 'too_late', { state });
      await update(id, { status: 'cancelled' });
      return ok({ id, state: 'cancelled' });
    },
  };

  /** Freigabe oder Ablehnung durch den Menschen in der App. */
  const decide = async (
    userId: string,
    input: { id: string; decision: 'approve' | 'reject'; caption?: string },
  ): Promise<Result> => {
    const found = await load(userId, input.id);
    if (!found) return fail(404, 'not_found');
    if (found.s.status !== 'pending') return fail(409, 'not_pending');
    if (input.decision === 'reject') {
      await update(input.id, { status: 'rejected', decided_at: new Date().toISOString(), error: null });
      return ok({ id: input.id, state: 'rejected' });
    }
    if (input.caption !== undefined) await update(input.id, { caption: input.caption });
    return execute(userId, input.id, { source: 'agent', agent_id: found.s.api_key_id }, 'pending');
  };

  return { run, decide };
}
