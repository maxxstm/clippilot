import { beforeEach, describe, expect, it } from 'vitest';

import { fakeAdmin } from '../social/fakeAdmin.ts';
import { sha256Hex } from './handler.ts';
import { tools } from './mcp.ts';
import { routeAgent } from './router.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const USER = uuid(1);
const BRAND = uuid(10);
const ACCOUNT = uuid(20);
const KEY = uuid(30);
const VIDEO = uuid(40);
const FILE = `${USER}/agent/${VIDEO}.mp4`;

type Table = Record<string, unknown>[];
let tables: Record<string, Table>;
let postMode: 'review' | 'direct';
let limitReached: boolean;
let allowed: boolean;
let files: Record<string, number>;
let instagram: string[];

beforeEach(() => {
  postMode = 'review';
  limitReached = false;
  allowed = true;
  files = { [FILE]: 500_000 };
  instagram = [];
  tables = {
    api_keys: [{ id: KEY, post_mode: 'review' }],
    profiles: [{ user_id: USER, active_brand_id: BRAND }],
    brands: [{ id: BRAND, user_id: USER, name: 'AI', niche: 'AI', language: 'de' }],
    social_accounts: [
      {
        id: ACCOUNT,
        user_id: USER,
        platform: 'instagram',
        provider: 'instagram_unified',
        external_profile_id: 'ig',
        language: 'de',
        status: 'connected',
        display_name: 'max',
      },
    ],
    social_tokens: [{ social_account_id: ACCOUNT, access_token: 'geheim', expires_at: null }],
    projects: [],
    posts: [],
    agent_submissions: [],
    agent_runs: [],
  };
});

async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  (tables.api_keys![0] as { post_mode: string }).post_mode = postMode;
  const hash = await sha256Hex('cp_agent');
  const admin = fakeAdmin(tables, {
    userId: USER,
    files,
    rpc: {
      use_api_key: (a) => (a.p_hash === hash ? [{ key_id: KEY, owner_id: USER, allowed }] : []),
      consume_usage: () => ({ allowed: !limitReached }),
      refund_usage: () => null,
    },
  });
  const res = await routeAgent(
    new Request(`https://x.test/agent${path}`, {
      method,
      headers: { Authorization: 'Bearer cp_agent', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    }),
    {
      admin,
      env: () => undefined,
      fetchImpl: async (raw) => {
        instagram.push(new URL(raw).pathname);
        return new Response(JSON.stringify({ id: 'container-1' }));
      },
    },
  );
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as Record<string, any> };
}
const post = (more: object = {}, headers = {}) =>
  call('POST', '/v1/posts', { videoId: VIDEO, platform: 'instagram', caption: 'Hallo', ...more }, headers);
const approve = (id: string, more: object = {}) => call('POST', '/app/decide', { id, decision: 'approve', ...more });

describe('Anmeldung', () => {
  it('lehnt fremde Schlüssel ab und bremst', async () => {
    expect((await call('GET', '/v1/posts', undefined, { Authorization: 'Bearer falsch' })).status).toBe(401);
    expect((await call('GET', '/v1/posts', undefined, { Authorization: '' })).status).toBe(401);
    allowed = false;
    expect((await call('GET', '/v1/posts')).status).toBe(429);
    expect((await call('GET', '/v1/nichts')).status).toBe(404);
  });
});

describe('Video und Post', () => {
  it('gibt einen Upload-Link in den eigenen Ordner', async () => {
    const res = await call('POST', '/v1/videos');
    expect(res.status).toBe(200);
    expect(res.body.uploadUrl).toBe(`https://upload.test/${USER}/agent/${res.body.videoId}.mp4`);
  });

  it('wartet bei „review“ auf die Freigabe und postet erst danach', async () => {
    const sent = await post({ footage: ['a.mov'] });
    expect(sent.status).toBe(202);
    expect(sent.body.state).toBe('waiting_approval');
    expect(tables.posts).toHaveLength(0);
    expect(instagram).toHaveLength(0);
    expect((await call('GET', '/v1/footage')).body.footage).toEqual(['a.mov']);

    const done = await approve(sent.body.id, { caption: 'Geändert' });
    expect(done.body.state).toBe('processing');
    expect(tables.posts![0]).toMatchObject({ source: 'agent', agent_id: KEY, caption: 'Geändert', method: 'api' });
    // Mit Zeitstempel schließt der Cron den Post ohne offene App ab
    expect(tables.posts![0]!.scheduled_at).toBeTruthy();
    expect((await approve(sent.body.id)).status).toBe(409);
    expect(tables.posts).toHaveLength(1);
  });

  it('lehnt ab, ohne etwas zu posten, und erlaubt danach einen neuen Auftrag', async () => {
    const sent = await post();
    await call('POST', '/app/decide', { id: sent.body.id, decision: 'reject' });
    expect((await call('GET', `/v1/posts/${sent.body.id}`)).body.state).toBe('rejected');
    expect(tables.posts).toHaveLength(0);
    expect((await post()).status).toBe(202);
  });

  it('postet bei „direct“ sofort und plant mit Termin', async () => {
    postMode = 'direct';
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const res = await post({ publishAt: at });
    expect(res.body.state).toBe('planned');
    expect(tables.posts![0]).toMatchObject({ status: 'planned', source: 'agent', scheduled_at: at });
    expect(instagram).toHaveLength(0);
    expect((await call('DELETE', `/v1/posts/${res.body.id}`)).body.state).toBe('cancelled');
    expect(tables.posts).toHaveLength(0);
  });

  it('schickt dasselbe Video nie zweimal auf eine Plattform', async () => {
    const first = await post({}, { 'Idempotency-Key': 'eins' });
    const repeat = await post({}, { 'Idempotency-Key': 'eins' });
    expect(repeat.body.id).toBe(first.body.id);
    const second = await post();
    expect(second.status).toBe(409);
    expect(second.body.error).toBe('already_submitted');
    expect(tables.agent_submissions).toHaveLength(1);
  });

  it('meldet fehlendes Video, fehlendes Konto und erreichtes Limit', async () => {
    files = {};
    expect((await post()).body.error).toBe('video_missing');
    files = { [FILE]: 500_000 };
    expect((await post({ platform: 'youtube' })).body.error).toBe('not_connected');
    expect((await post({ publishAt: '2000-01-01T00:00:00Z' })).body.error).toBe('invalid_time');

    limitReached = true;
    postMode = 'direct';
    const res = await post();
    expect(res.status).toBe(402);
    expect(tables.agent_submissions![0]).toMatchObject({ status: 'failed', error: 'plan_limit' });
    expect(tables.posts).toHaveLength(0);
  });

  it('lässt den Auftrag bei der Freigabe offen, wenn das Limit erreicht ist', async () => {
    const sent = await post();
    limitReached = true;
    expect((await approve(sent.body.id)).status).toBe(402);
    expect(tables.agent_submissions![0]).toMatchObject({ status: 'pending', error: 'plan_limit' });
  });

  it('zeigt auch selbst Gepostetes und schreibt ein Protokoll ohne Captions', async () => {
    tables.posts!.push({
      id: uuid(50),
      user_id: USER,
      platform: 'youtube',
      status: 'published',
      source: 'human',
      caption: 'Von Hand',
      created_at: '2026-12-31T10:00:00Z',
      published_at: '2026-12-31T10:00:00Z',
    });
    await post();
    const res = await call('GET', '/v1/posts');
    expect(res.body.posts.map((p: { source: string }) => p.source)).toEqual(['agent', 'app']);
    expect(tables.agent_runs!.map((r) => r.action)).toEqual(['agent.submit_post', 'agent.list_posts']);
    expect(JSON.stringify(tables.agent_runs)).not.toContain('Hallo');
  });
});

describe('MCP', () => {
  const rpc = (method: string, params?: object, id: number | undefined = 1) =>
    call('POST', '/mcp', { jsonrpc: '2.0', id, method, params });

  it('meldet sich an, listet Werkzeuge und führt sie aus', async () => {
    expect((await rpc('initialize', { protocolVersion: '2025-06-18' })).body.result.protocolVersion).toBe('2025-06-18');
    expect((await call('POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    expect((await rpc('tools/list')).body.result.tools.map((t: { name: string }) => t.name)).toEqual(
      tools.map((t) => t.name),
    );
    const res = await rpc('tools/call', { name: 'list_accounts', arguments: {} });
    expect(res.body.result.isError).toBe(false);
    expect(JSON.parse(res.body.result.content[0].text)).toMatchObject({ postMode: 'review' });
    expect((await rpc('tools/call', { name: 'submit_post', arguments: {} })).body.result.isError).toBe(true);
    expect((await rpc('gibtsnicht')).body.error.code).toBe(-32601);
  });

  it('verrät ohne Schlüssel nichts', async () => {
    const res = await call(
      'POST',
      '/mcp',
      { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      { Authorization: 'Bearer x' },
    );
    expect(res.status).toBe(401);
  });
});
