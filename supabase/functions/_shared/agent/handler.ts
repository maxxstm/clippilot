import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, json } from '../http.ts';

const LEASE_SECONDS = 180;
const LINK_SECONDS = 3600;
const MIN_VIDEO_BYTES = 100_000;

/** Eingabe eines Render-Auftrags. Den Inhalt prüft die Engine streng, hier zählen Form und Tonpfad. */
const jobInput = z.object({ language: z.enum(['de', 'en']), audioPath: z.string().min(1).max(500) }).loose();

const bodies = {
  claim: z.object({ worker: z.string().trim().min(1).max(80) }),
  heartbeat: z.object({ token: z.uuid(), progress: z.number().min(0).max(100) }),
  upload: z.object({ token: z.uuid() }),
  complete: z.object({
    token: z.uuid(),
    path: z.string().max(500),
    report: z.object({ bytes: z.number().int().positive() }).loose(),
  }),
  fail: z.object({ token: z.uuid(), error: z.string().max(4000), retry: z.boolean() }),
};
type Action = keyof typeof bodies;

export async function sha256Hex(text: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleAgent(req: Request, admin: SupabaseClient): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const route = new URL(req.url).pathname.match(
    /\/v1\/render-jobs\/(?:(claim)|([0-9a-f-]{36})\/(heartbeat|upload|complete|fail))$/,
  );
  if (!route) return json({ error: 'not_found' }, 404);
  const action = (route[1] ?? route[3]) as Action;
  const jobId = route[2] ?? '';
  if (action !== 'claim' && !z.uuid().safeParse(jobId).success) return json({ error: 'not_found' }, 404);

  const key = bearer(req);
  if (!key) return json({ error: 'unauthorized' }, 401);
  const rpc = async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw new Error(`${name}: ${error.message}`);
    return data as T;
  };

  try {
    const [caller] = await rpc<{ key_id: string; owner_id: string; allowed: boolean }[]>('use_api_key', {
      p_hash: await sha256Hex(key),
      p_scope: 'renders:work',
    });
    if (!caller) return json({ error: 'unauthorized' }, 401);
    if (!caller.allowed) return json({ error: 'rate_limited' }, 429);
    const user = caller.owner_id;
    const log = async (payload: unknown, result: unknown) => {
      const { error } = await admin
        .from('agent_runs')
        .insert({ user_id: user, api_key_id: caller.key_id, action: `render.${action}`, payload, result });
      if (error) console.warn('Protokoll fehlgeschlagen', error.message);
    };

    const raw: unknown = await req.json().catch(() => null);
    const parse = <A extends Action>(a: A) =>
      bodies[a].safeParse(raw) as z.ZodSafeParseResult<z.infer<(typeof bodies)[A]>>;
    const invalid = () => json({ error: 'invalid_body' }, 400);
    const lost = () => json({ error: 'lease_lost' }, 409);

    if (action === 'claim') {
      const body = parse('claim');
      if (!body.success) return invalid();
      const [job] = await rpc<{ id: string; lease_token: string; attempts: number; input: unknown }[]>(
        'claim_render_job',
        { p_user: user, p_worker: body.data.worker, p_lease_seconds: LEASE_SECONDS },
      );
      if (!job) return json({ job: null });
      const giveUp = async (reason: string, retry: boolean) => {
        const args = { p_user: user, p_job: job.id, p_token: job.lease_token, p_error: reason, p_retry: retry };
        const status = await rpc<string>('fail_render_job', args);
        await log({ job: job.id }, { status, error: reason });
        return json({ job: null });
      };
      const input = jobInput.safeParse(job.input);
      // Der Tonpfad kommt aus dem Auftrag: nur der eigene Ordner ist erlaubt
      if (!input.success || !input.data.audioPath.startsWith(`${user}/`) || input.data.audioPath.includes('..'))
        return await giveUp('Der Auftrag ist unvollständig.', false);
      const { data: audio, error } = await admin.storage
        .from('voice-takes')
        .createSignedUrl(input.data.audioPath, LINK_SECONDS);
      if (error || !audio) return await giveUp('Die Tonaufnahme fehlt.', true);
      await log({ job: job.id, worker: body.data.worker }, { attempt: job.attempts });
      return json({
        job: {
          id: job.id,
          token: job.lease_token,
          attempt: job.attempts,
          input: input.data,
          audioUrl: audio.signedUrl,
          leaseSeconds: LEASE_SECONDS,
        },
      });
    }

    if (action === 'heartbeat') {
      const body = parse('heartbeat');
      if (!body.success) return invalid();
      const { token, progress } = body.data;
      const args = { p_user: user, p_job: jobId, p_token: token, p_progress: Math.round(progress) };
      return (await rpc<boolean>('touch_render_job', { ...args, p_lease_seconds: LEASE_SECONDS }))
        ? json({ ok: true })
        : lost();
    }

    if (action === 'fail') {
      const body = parse('fail');
      if (!body.success) return invalid();
      const { token, error, retry } = body.data;
      const args = { p_user: user, p_job: jobId, p_token: token, p_error: error, p_retry: retry };
      const status = await rpc<string | null>('fail_render_job', args);
      if (!status) return lost();
      await log({ job: jobId }, { status, error: error.slice(0, 500) });
      return json({ status });
    }

    // Hochladen und Fertigmelden: ein Pfad je Leihe, damit ein alter Prozess nichts überschreibt
    const token = (action === 'upload' ? parse('upload') : parse('complete')).data?.token;
    if (!token) return invalid();
    const path = `${user}/server/${jobId}-${token.slice(0, 8)}.mp4`;
    const renders = admin.storage.from('renders');

    if (action === 'upload') {
      const alive = await rpc<boolean>('touch_render_job', {
        p_user: user,
        p_job: jobId,
        p_token: token,
        p_progress: 95,
        p_lease_seconds: LEASE_SECONDS,
      });
      if (!alive) return lost();
      const { data, error } = await renders.createSignedUploadUrl(path, { upsert: true });
      if (error) throw error;
      return json({ url: data.signedUrl, path });
    }

    const body = parse('complete');
    if (!body.success || body.data.path !== path) return invalid();
    const { data: file } = await renders.info(path);
    if (!file || (file.size ?? 0) < MIN_VIDEO_BYTES || file.size !== body.data.report.bytes)
      return json({ error: 'upload_incomplete' }, 422);
    const done = await rpc<boolean>('finish_render_job', {
      p_user: user,
      p_job: jobId,
      p_token: token,
      p_path: path,
      p_report: body.data.report,
    });
    if (!done) return lost();
    await log({ job: jobId }, { path, report: body.data.report });
    return json({ ok: true });
  } catch (err) {
    console.error('Agent-Schnittstelle', action, err);
    return json({ error: 'server_error' }, 500);
  }
}
