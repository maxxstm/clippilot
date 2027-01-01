import { describe, expect, it } from 'vitest';

import { getAppSecret } from '../secrets.ts';
import { InstagramClient } from './instagram.ts';
import { safeReturnUrl, signState, verifyState } from './state.ts';

describe('OAuth-State', () => {
  it('signiert und prüft', async () => {
    const token = await signState({ uid: 'u1', ret: 'https://app.test', exp: Date.now() + 1000 }, 's3cret');
    expect(await verifyState(token, 's3cret')).toMatchObject({ uid: 'u1', ret: 'https://app.test' });
  });
  it('lehnt falsches Secret, Manipulation und Ablauf ab', async () => {
    const token = await signState({ uid: 'u1', ret: 'https://app.test', exp: Date.now() + 1000 }, 's3cret');
    expect(await verifyState(token, 'anders')).toBeNull();
    expect(await verifyState(`x${token}`, 's3cret')).toBeNull();
    const old = await signState({ uid: 'u1', ret: 'https://app.test', exp: 1 }, 's3cret');
    expect(await verifyState(old, 's3cret')).toBeNull();
  });
  it('erlaubt nur bekannte oder lokale Rücksprungadressen', () => {
    expect(safeReturnUrl('https://clippilot.pages.dev/x', ['https://clippilot.pages.dev'])).toBe(
      'https://clippilot.pages.dev',
    );
    expect(safeReturnUrl('http://localhost:8081/settings', [])).toBe('http://localhost:8081');
    expect(safeReturnUrl('https://boese.example', ['https://clippilot.pages.dev'])).toBeNull();
    expect(safeReturnUrl('javascript:alert(1)', [])).toBeNull();
    expect(safeReturnUrl('clippilot://', [])).toBe('clippilot:/');
    expect(safeReturnUrl('clippilot://boese', [])).toBeNull();
    expect(safeReturnUrl('https://max.github.io/clippilot/settings', ['https://max.github.io/clippilot'])).toBe(
      'https://max.github.io/clippilot',
    );
    expect(safeReturnUrl('https://max.github.io/anderes', ['https://max.github.io/clippilot'])).toBeNull();
  });
});

describe('getAppSecret', () => {
  it('nimmt zuerst die Umgebung, sonst den Vault', async () => {
    const rpc = async () => ({ data: 'aus-vault', error: null });
    expect(await getAppSecret({ rpc }, 'gemini_api_key', () => 'aus-env')).toBe('aus-env');
    expect(await getAppSecret({ rpc }, 'gemini_api_key', () => undefined)).toBe('aus-vault');
    expect(
      await getAppSecret({ rpc: async () => ({ data: null, error: null }) }, 'gemini_api_key', () => undefined),
    ).toBe(undefined);
  });
});

describe('InstagramClient', () => {
  const cfg = {
    appId: '123',
    appSecret: 'sec',
    configId: '987',
    redirectUri: 'https://x.supabase.co/functions/v1/social-connect',
  };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it('baut die Anmelde-URL mit Konfiguration statt Berechtigungsliste', () => {
    const u = new URL(new InstagramClient(cfg).authorizeUrl('st'));
    expect(u.origin + u.pathname).toBe('https://www.facebook.com/v26.0/dialog/oauth');
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      client_id: '123',
      config_id: '987',
      redirect_uri: cfg.redirectUri,
      response_type: 'code',
      state: 'st',
    });
    expect(u.searchParams.has('scope')).toBe(false);
  });

  const login = (info: object, accounts: object[]) =>
    new InstagramClient(cfg, async (raw) => {
      const url = new URL(raw);
      expect(url.origin).toBe('https://graph.facebook.com');
      if (url.pathname.endsWith('/oauth/access_token')) {
        expect(url.searchParams.get('code')).toBe('abc');
        expect(url.searchParams.get('redirect_uri')).toBe(cfg.redirectUri);
        return reply({ access_token: 'tok' });
      }
      if (url.pathname.endsWith('/debug_token')) return reply({ data: info });
      if (url.pathname.endsWith('/me/assigned_instagram_accounts')) return reply({ data: accounts });
      return reply({ id: url.pathname.split('/').pop(), username: 'ersatz' });
    }).exchangeCode('abc');

  it('tauscht den Code und findet das freigegebene Konto', async () => {
    const scopes = ['instagram_basic', 'instagram_content_publish'];
    expect(await login({ scopes, expires_at: 0 }, [{ id: '1784', username: 'max' }])).toEqual({
      accessToken: 'tok',
      expiresAt: null,
      accounts: [{ id: '1784', username: 'max' }],
    });
    const granular_scopes = [{ scope: 'instagram_content_publish', target_ids: ['55'] }];
    expect(await login({ scopes, granular_scopes, expires_at: 1_800_000_000 }, [])).toMatchObject({
      accounts: [{ id: '55', username: 'ersatz' }],
      expiresAt: new Date(1_800_000_000_000),
    });
  });

  it('liefert alle freigegebenen Konten, nicht nur das erste', async () => {
    const list = [
      { id: '1', username: 'de' },
      { id: '2', username: 'en' },
      { id: '3', username: 'privat' },
    ];
    const granular_scopes = [{ scope: 'instagram_content_publish', target_ids: ['1', '2'] }];
    expect((await login({ granular_scopes }, list)).accounts.map((a) => a.username)).toEqual(['de', 'en']);
    expect((await login({}, list)).accounts).toHaveLength(3);
  });

  it('erklärt fehlende Erlaubnis und fehlendes Konto', async () => {
    await expect(login({ scopes: ['instagram_basic'] }, [])).rejects.toMatchObject({ code: 'missing_permission' });
    await expect(login({ scopes: ['instagram_content_publish'] }, [])).rejects.toMatchObject({ code: 'no_instagram' });
  });

  it('erstellt Reel-Container, prüft Status und veröffentlicht', async () => {
    const ig = new InstagramClient(cfg, async (url, init) => {
      if (url.endsWith('/media')) {
        expect(JSON.parse(String(init?.body))).toMatchObject({ media_type: 'REELS', video_url: 'https://v.mp4' });
        return new Response(JSON.stringify({ id: 'c1' }));
      }
      if (url.includes('fields=status_code')) return new Response(JSON.stringify({ status_code: 'FINISHED' }));
      if (url.endsWith('/media_publish')) return new Response(JSON.stringify({ id: 'm1' }));
      return new Response(JSON.stringify({ permalink: 'https://www.instagram.com/reel/abc/' }));
    });
    expect(
      await ig.createReelContainer('1784', 't', { videoUrl: 'https://v.mp4', caption: 'Hallo', aiGenerated: false }),
    ).toBe('c1');
    expect((await ig.containerStatus('c1', 't')).code).toBe('FINISHED');
    expect(await ig.publish('1784', 't', 'c1')).toEqual({
      mediaId: 'm1',
      permalink: 'https://www.instagram.com/reel/abc/',
    });
  });

  it('meldet API-Fehler verständlich und erkennt abgelaufene Anmeldungen', async () => {
    const failing = (code: number) =>
      new InstagramClient(cfg, async () => reply({ error: { message: 'Nope', code } }, 400)).containerStatus('c', 't');
    await expect(failing(100)).rejects.toThrow('Instagram Status: Nope');
    await expect(failing(190)).rejects.toMatchObject({ code: 'expired' });
  });

  describe('Token aus dem Meta-Dashboard', () => {
    type Answers = Record<string, unknown>;
    const connect = (token: string, answers: Answers, accountId?: string) => {
      const asked: string[] = [];
      const run = InstagramClient.connectToken(token, accountId, async (raw) => {
        const url = new URL(raw);
        const key = `${url.hostname.split('.')[1]} ${url.pathname.replace('/v26.0', '')}`;
        asked.push(key);
        return key in answers ? reply(answers[key]) : reply({ error: { message: 'Unbekannt', code: 190 } }, 400);
      });
      return { run, asked };
    };

    it('verbindet neue Apps über Facebooks Schnittstelle', async () => {
      const { run } = connect('EAAx', {
        'facebook /debug_token': { data: { expires_at: 0 } },
        'facebook /me/assigned_instagram_accounts': { data: [{ id: '17', username: 'max' }] },
        'facebook /17/content_publishing_limit': { data: [{ quota_usage: 0 }] },
      });
      expect(await run).toEqual({ provider: 'instagram_unified', userId: '17', username: 'max', expiresAt: null });
    });

    it('fragt bei mehreren Konten nach und verbindet nur das gewählte', async () => {
      const list = [
        { id: '17', username: 'geld.de' },
        { id: '18', username: 'money.en' },
      ];
      const answers = {
        'facebook /me/assigned_instagram_accounts': { data: list },
        'facebook /17/content_publishing_limit': { data: [] },
        'facebook /18/content_publishing_limit': { data: [] },
      };
      expect(await connect('EAAx', answers).run).toEqual({ choices: list });
      expect(await connect('EAAx', answers, '18').run).toMatchObject({ userId: '18', username: 'money.en' });
      await expect(connect('EAAx', answers, '99').run).rejects.toMatchObject({ code: 'no_instagram' });
    });

    it('verbindet ältere Apps über Instagrams Schnittstelle, egal wie das Token beginnt', async () => {
      const answers = {
        'instagram /me': { user_id: 17, username: 'max' },
        'instagram /17/content_publishing_limit': { data: [] },
      };
      const direct = connect('IGAAx', answers);
      expect(await direct.run).toMatchObject({ provider: 'instagram_token', userId: '17', username: 'max' });
      expect(direct.asked.every((k) => k.startsWith('instagram'))).toBe(true);
      const later = await connect('neu', answers).run;
      expect('expiresAt' in later && later.expiresAt?.getTime()).toBeGreaterThan(Date.now() + 59 * 86_400_000);
    });

    it('unterscheidet falsches Token, fehlende Erlaubnis und fehlendes Konto', async () => {
      await expect(connect('EAAx', {}).run).rejects.toMatchObject({ code: 'invalid_key' });
      const accounts = { 'facebook /me/assigned_instagram_accounts': { data: [{ id: '17' }] } };
      const denied = { error: { message: 'Nein', code: 10 } };
      await expect(
        connect('EAAx', { ...accounts, 'facebook /17/content_publishing_limit': denied }).run,
      ).rejects.toMatchObject({ code: 'missing_permission' });
      await expect(
        connect('EAAx', { 'facebook /me/assigned_instagram_accounts': { data: [] } }).run,
      ).rejects.toMatchObject({ code: 'no_instagram' });
    });

    it('verlängert ein Token', async () => {
      const r = await InstagramClient.refreshToken('IGAAx', async (raw) => {
        expect(raw).toContain('https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token');
        return reply({ access_token: 'neu', expires_in: 5_184_000 });
      });
      expect(r).toEqual({ accessToken: 'neu', expiresIn: 5_184_000 });
    });
  });
});
