import { describe, expect, it } from 'vitest';

import { getAppSecret } from '../secrets.ts';
import { InstagramClient, needsRefresh } from './instagram.ts';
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
  const cfg = { appId: '123', appSecret: 'sec', redirectUri: 'https://x.supabase.co/functions/v1/instagram-oauth' };

  it('baut die Anmelde-URL mit Publish-Berechtigung', () => {
    const u = new URL(new InstagramClient(cfg).authorizeUrl('st'));
    expect(u.origin + u.pathname).toBe('https://www.instagram.com/oauth/authorize');
    expect(u.searchParams.get('scope')).toBe('instagram_business_basic,instagram_business_content_publish');
    expect(u.searchParams.get('state')).toBe('st');
  });

  it('tauscht Code gegen Langzeit-Token und lädt das Profil', async () => {
    const calls: string[] = [];
    const ig = new InstagramClient(cfg, async (url, init) => {
      calls.push(url);
      if (url.startsWith('https://api.instagram.com')) {
        expect(new URLSearchParams(String(init?.body)).get('code')).toBe('abc');
        return new Response(JSON.stringify({ data: [{ access_token: 'short', user_id: 1, permissions: 'x' }] }));
      }
      if (url.includes('ig_exchange_token'))
        return new Response(JSON.stringify({ access_token: 'long', expires_in: 100 }));
      return new Response(JSON.stringify({ user_id: '1784', username: 'max' }));
    });
    const r = await ig.exchangeCode('abc#_');
    expect(r).toEqual({ accessToken: 'long', expiresIn: 100, userId: '1784', username: 'max' });
    expect(calls).toHaveLength(3);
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
    expect(await ig.createReelContainer('1784', 't', 'https://v.mp4', 'Hallo')).toBe('c1');
    expect((await ig.containerStatus('c1', 't')).code).toBe('FINISHED');
    expect(await ig.publish('1784', 't', 'c1')).toEqual({
      mediaId: 'm1',
      permalink: 'https://www.instagram.com/reel/abc/',
    });
  });

  it('meldet API-Fehler verständlich', async () => {
    const ig = new InstagramClient(
      cfg,
      async () => new Response(JSON.stringify({ error: { message: 'Invalid token' } }), { status: 400 }),
    );
    await expect(ig.me('t')).rejects.toThrow('Instagram Profil: Invalid token');
  });
});

describe('needsRefresh', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  it('erneuert kurz vor Ablauf, aber nicht direkt nach dem Ausstellen', () => {
    expect(needsRefresh(new Date('2026-12-18T00:00:00Z'), new Date('2026-10-20T00:00:00Z'), now)).toBe(true);
    expect(needsRefresh(new Date('2027-02-10T00:00:00Z'), new Date('2026-12-10T00:00:00Z'), now)).toBe(false);
    expect(needsRefresh(new Date('2026-12-18T00:00:00Z'), new Date('2026-12-15T06:00:00Z'), now)).toBe(false);
    expect(needsRefresh(null, now, now)).toBe(false);
  });
});
