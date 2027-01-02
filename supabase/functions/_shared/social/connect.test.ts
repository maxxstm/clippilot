import { describe, expect, it } from 'vitest';

import { ConnectError, connectErrorCode } from './connectError.ts';
import { InstagramClient } from './instagram.ts';
import { appOrigins } from './state.ts';
import { chunkPlan, TikTokClient, TIKTOK_SCOPES } from './tiktok.ts';
import { YouTubeClient, youtubeMeta, YT_SCOPES } from './youtube.ts';

type Call = { url: string; init?: RequestInit };
function fake(handler: (c: Call) => Response) {
  const calls: Call[] = [];
  return {
    calls,
    fetch: async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return handler({ url, init });
    },
  };
}
const reply = (body: unknown, status = 200, headers?: HeadersInit) =>
  new Response(JSON.stringify(body), { status, headers });
const header = (c: Call | undefined, name: string) => new Headers(c?.init?.headers).get(name);
const codeOf = (p: Promise<unknown>) => p.then(() => 'ok', connectErrorCode);

describe('TikTokClient', () => {
  const cfg = { clientKey: 'k', clientSecret: 's', redirectUri: 'https://x.supabase.co/functions/v1/social-connect' };
  const client = (handler: (c: Call) => Response) => new TikTokClient(cfg, fake(handler).fetch);

  it('fragt Name, Upload und Video-Zahlen an', () => {
    const u = new URL(new TikTokClient(cfg).authorizeUrl('st'));
    expect(u.searchParams.get('scope')).toBe('user.info.basic,video.upload,video.list');
    expect(u.searchParams.get('redirect_uri')).toBe(cfg.redirectUri);
    expect(u.searchParams.get('state')).toBe('st');
  });

  it('erkennt falsche Schlüssel ohne Anmeldung', async () => {
    expect(await codeOf(client(() => reply({ error: 'invalid_client' }, 401)).verifyClient())).toBe('invalid_key');
    expect(await codeOf(client(() => reply({ access_token: 'x' })).verifyClient())).toBe('ok');
  });

  it('meldet fehlende Erlaubnis und liest den Kontonamen', async () => {
    const run = (scope: string) =>
      client((c) =>
        c.url.includes('/oauth/token/')
          ? reply({ access_token: 'a', refresh_token: 'r', scope })
          : reply({ data: { user: { open_id: 'o1', display_name: 'Max' } }, error: { code: 'ok' } }),
      ).exchangeCode('c');
    expect(await codeOf(run('user.info.basic'))).toBe('missing_permission');
    expect(await run(TIKTOK_SCOPES.join(','))).toMatchObject({ openId: 'o1', name: 'Max', refreshToken: 'r' });
  });

  it('übernimmt ein erneuertes Refresh-Token und erkennt widerrufene Anmeldungen', async () => {
    expect(await client(() => reply({ access_token: 'a2', refresh_token: 'r2' })).refresh('r1')).toMatchObject({
      refreshToken: 'r2',
    });
    expect(await codeOf(client(() => reply({ error: 'invalid_grant' }, 400)).refresh('r1'))).toBe('expired');
  });

  it('teilt Uploads so auf, dass das letzte Stück den Rest nimmt', async () => {
    expect(chunkPlan(3_000_000)).toEqual({ size: 3_000_000, count: 1 });
    const total = 25_000_000;
    const f = fake(({ url }) => {
      if (url === 'https://v.test/a.mp4')
        return new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${total}` } });
      return url.includes('/init/')
        ? reply({ data: { publish_id: 'p1', upload_url: 'https://up.test/s' }, error: { code: 'ok' } })
        : new Response(null, { status: 206 });
    });
    expect(await new TikTokClient(cfg, f.fetch).uploadToInbox('t', 'https://v.test/a.mp4')).toBe('p1');
    const init = f.calls.find((c) => c.url.includes('/init/'));
    expect(JSON.parse(String(init?.init?.body)).source_info).toEqual({
      source: 'FILE_UPLOAD',
      video_size: total,
      chunk_size: 10_000_000,
      total_chunk_count: 2,
    });
    expect(f.calls.filter((c) => c.init?.method === 'PUT').map((c) => header(c, 'Content-Range'))).toEqual([
      `bytes 0-9999999/${total}`,
      `bytes 10000000-24999999/${total}`,
    ]);
  });

  it('übersetzt den Status', async () => {
    const run = (data: object) => client(() => reply({ data, error: { code: 'ok' } })).publishState('t', 'p1');
    expect(await run({ status: 'PROCESSING_UPLOAD' })).toEqual({ status: 'processing' });
    expect(await run({ status: 'SEND_TO_USER_INBOX' })).toEqual({ status: 'inbox' });
    expect((await run({ status: 'PUBLISH_COMPLETE' })).status).toBe('published');
    expect(await run({ status: 'FAILED', fail_reason: 'duration_check_failed' })).toEqual({
      status: 'failed',
      message: 'Das Video ist für TikTok zu kurz oder zu lang.',
    });
  });
});

describe('InstagramClient.verifyClient', () => {
  it('unterscheidet falsche Schlüssel von Störungen bei Meta', async () => {
    const cfg = { appId: '1', appSecret: 's', configId: '2', redirectUri: 'https://x.test' };
    const run = (status: number) =>
      codeOf(new InstagramClient(cfg, fake(() => reply({}, status)).fetch).verifyClient());
    expect(await run(200)).toBe('ok');
    expect(await run(400)).toBe('invalid_key');
    expect(await run(503)).toBe('failed');
  });
});

describe('YouTubeClient', () => {
  const cfg = { clientId: 'id', clientSecret: 'sec', redirectUri: 'https://x.supabase.co/functions/v1/social-connect' };

  it('fragt dauerhaften Zugriff an', () => {
    const u = new URL(new YouTubeClient(cfg).authorizeUrl('st'));
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('scope')).toBe(YT_SCOPES.join(' '));
    expect(u.searchParams.get('redirect_uri')).toBe(cfg.redirectUri);
  });

  it('erkennt falsche Schlüssel und fehlende Weiterleitung ohne Anmeldung', async () => {
    const run = (error: string) =>
      codeOf(new YouTubeClient(cfg, fake(() => reply({ error }, 400)).fetch).verifyClient());
    expect(await run('invalid_client')).toBe('invalid_key');
    expect(await run('redirect_uri_mismatch')).toBe('redirect_missing');
    expect(await run('invalid_grant')).toBe('ok');
  });

  it('prüft Häkchen, Kanal und eingeschaltete API', async () => {
    const run = (scope: string, channels: Response) =>
      codeOf(
        new YouTubeClient(
          cfg,
          fake((c) => (c.url.includes('/token') ? reply({ access_token: 'a', refresh_token: 'r', scope }) : channels))
            .fetch,
        ).exchangeCode('c'),
      );
    const all = YT_SCOPES.join(' ');
    expect(await run(YT_SCOPES[0] as string, reply({}))).toBe('missing_permission');
    expect(await run(all, reply({ items: [] }))).toBe('no_channel');
    expect(await run(all, reply({ error: { errors: [{ reason: 'accessNotConfigured' }] } }, 403))).toBe('api_disabled');
    expect(await run(all, reply({ items: [{ id: 'UC1', snippet: { title: 'Max' } }] }))).toBe('ok');
  });

  it('lädt in Stücken hoch, lückenlos bis zum letzten Byte', async () => {
    const total = 20 * 1024 * 1024;
    const f = fake(({ url, init }) => {
      const range = new Headers(init?.headers);
      if (url === 'https://v.test/a.mp4')
        return new Response('x', { status: 206, headers: { 'Content-Range': `bytes 0-0/${total}` } });
      if (url.includes('uploadType=resumable'))
        return new Response(null, { status: 200, headers: { Location: 'https://up.test/s' } });
      return range.get('Content-Range')?.includes(`-${total - 1}/`)
        ? reply({ id: 'vid1' }, 201)
        : new Response(null, { status: 308 });
    });
    const r = await new YouTubeClient(cfg, f.fetch).upload({
      token: 't',
      videoUrl: 'https://v.test/a.mp4',
      title: 'Titel',
      caption: 'Text',
      aiGenerated: true,
      ad: true,
    });
    expect(r).toEqual({ id: 'vid1', permalink: 'https://www.youtube.com/shorts/vid1' });
    expect(f.calls.filter((c) => c.init?.method === 'PUT').map((c) => header(c, 'Content-Range'))).toEqual([
      `bytes 0-8388607/${total}`,
      `bytes 8388608-16777215/${total}`,
      `bytes 16777216-20971519/${total}`,
    ]);
    const start = f.calls.find((c) => c.init?.method === 'POST');
    expect(JSON.parse(String(start?.init?.body)).status).toMatchObject({
      privacyStatus: 'public',
      containsSyntheticMedia: true,
    });
    // Bezahltes Video (D-150): YouTube nimmt das Feld nur, wenn es auch in `part` steht
    expect(start?.url).toContain('paidProductPlacementDetails');
    expect(JSON.parse(String(start?.init?.body)).paidProductPlacementDetails).toEqual({
      hasPaidProductPlacement: true,
    });
  });

  it('säubert Titel und Beschreibung', () => {
    expect(youtubeMeta('', 'Erste <Zeile>\nMehr')).toEqual({ title: 'Erste Zeile', description: 'Erste Zeile\nMehr' });
    expect(youtubeMeta('a'.repeat(150), '').title).toHaveLength(100);
  });
});

describe('Grundlagen', () => {
  it('kennt die Live-Adresse auch ohne Secret', () => {
    expect(appOrigins(undefined)).toEqual(['https://maxxstm.github.io/clippilot']);
    expect(appOrigins('https://a.test, https://b.test')).toEqual(['https://a.test', 'https://b.test']);
  });
  it('unbekannte Fehler werden zu failed', () => {
    expect(connectErrorCode(new Error('x'))).toBe('failed');
    expect(connectErrorCode(new ConnectError('expired'))).toBe('expired');
  });
});
