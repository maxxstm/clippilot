import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { handleAgent, sha256Hex } from './handler.ts';

const USER = '00000000-0000-4000-8000-00000000000a';
const JOB = '10000000-0000-4000-8000-000000000001';
const TOKEN = '20000000-0000-4000-8000-000000000002';
const PATH = `${USER}/server/${JOB}-20000000.mp4`;

async function setup(over: Record<string, unknown> = {}, size = 500_000) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const runs: Record<string, unknown>[] = [];
  const hash = await sha256Hex('cp_worker_geheim');
  const results: Record<string, unknown> = {
    claim_render_job: [
      { id: JOB, lease_token: TOKEN, attempts: 1, input: { language: 'de', audioPath: `${USER}/a.wav`, folge: {} } },
    ],
    touch_render_job: true,
    finish_render_job: true,
    fail_render_job: 'queued',
    ...over,
  };
  const admin = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      if (name === 'use_api_key')
        return {
          data: args.p_hash === hash ? [{ key_id: 'k', owner_id: USER, allowed: over.allowed ?? true }] : [],
          error: null,
        };
      return { data: results[name], error: null };
    },
    from: () => ({ insert: async (row: Record<string, unknown>) => (runs.push(row), { error: null }) }),
    storage: {
      from: () => ({
        createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://ton/${p}` }, error: null }),
        createSignedUploadUrl: async (p: string) => ({ data: { signedUrl: `https://hoch/${p}` }, error: null }),
        info: async () => ({ data: size ? { size } : null, error: null }),
      }),
    },
  } as unknown as SupabaseClient;
  const call = async (route: string, body: unknown, key = 'cp_worker_geheim') => {
    const res = await handleAgent(
      new Request(`https://x.test/agent/v1/render-jobs/${route}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}` },
        body: JSON.stringify(body),
      }),
      admin,
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { call, calls, runs };
}

describe('Agent-Schnittstelle für den Render-Dienst', () => {
  it('lehnt fremde Schlüssel ab und bremst zu viele Aufrufe', async () => {
    const { call, calls } = await setup();
    expect((await call('claim', { worker: 'pc' }, 'falsch')).status).toBe(401);
    expect(calls.map((c) => c.name)).toEqual(['use_api_key']);
    expect((await (await setup({ allowed: false })).call('claim', { worker: 'pc' })).status).toBe(429);
  });

  it('gibt einen Auftrag mit Ton-Link heraus und protokolliert ihn', async () => {
    const { call, runs } = await setup();
    const { body } = await call('claim', { worker: 'pc' });
    expect(body.job).toMatchObject({ id: JOB, token: TOKEN, audioUrl: `https://ton/${USER}/a.wav` });
    expect(runs[0]).toMatchObject({ action: 'render.claim', user_id: USER });
    expect(JSON.stringify(runs)).not.toContain('geheim');
  });

  it('meldet Leerlauf ohne Protokolleintrag', async () => {
    const { call, runs } = await setup({ claim_render_job: [] });
    expect((await call('claim', { worker: 'pc' })).body).toEqual({ job: null });
    expect(runs).toHaveLength(0);
  });

  it.each([`fremd/a.wav`, `${USER}/../fremd/a.wav`])(
    'gibt keinen Ton aus fremden Ordnern heraus: %s',
    async (audioPath) => {
      const { call, calls } = await setup({
        claim_render_job: [{ id: JOB, lease_token: TOKEN, attempts: 1, input: { language: 'de', audioPath } }],
      });
      expect((await call('claim', { worker: 'pc' })).body).toEqual({ job: null });
      expect(calls.at(-1)).toMatchObject({ name: 'fail_render_job', args: { p_retry: false } });
    },
  );

  it('weist einen Rechner ab, dessen Leihe abgelaufen ist', async () => {
    const { call } = await setup({ touch_render_job: false, finish_render_job: false, fail_render_job: null });
    expect((await call(`${JOB}/heartbeat`, { token: TOKEN, progress: 10 })).status).toBe(409);
    expect((await call(`${JOB}/upload`, { token: TOKEN })).status).toBe(409);
    expect((await call(`${JOB}/fail`, { token: TOKEN, error: 'x', retry: true })).status).toBe(409);
    expect((await call(`${JOB}/complete`, { token: TOKEN, path: PATH, report: { bytes: 500_000 } })).status).toBe(409);
  });

  it('meldet nur vollständig hochgeladene Videos fertig', async () => {
    const good = await setup();
    expect((await good.call(`${JOB}/upload`, { token: TOKEN })).body.path).toBe(PATH);
    const done = { token: TOKEN, path: PATH, report: { bytes: 500_000 } };
    expect((await good.call(`${JOB}/complete`, done)).status).toBe(200);
    expect((await good.call(`${JOB}/complete`, { ...done, path: 'anders.mp4' })).status).toBe(400);
    for (const size of [0, 499_999]) {
      const bad = await setup({}, size);
      expect((await bad.call(`${JOB}/complete`, done)).status).toBe(422);
      expect(bad.calls.some((c) => c.name === 'finish_render_job')).toBe(false);
    }
  });

  it('kennt nur seine eigenen Wege', async () => {
    const { call } = await setup();
    expect((await call('../posts', {})).status).toBe(404);
    expect((await call(`${JOB}/delete`, {})).status).toBe(404);
  });
});
