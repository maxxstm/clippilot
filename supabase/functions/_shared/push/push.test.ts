import { describe, expect, it, vi } from 'vitest';

import { messageFor } from './messages.ts';
import { createPushKeys, encryptPayload, fromBase64Url, sendPush, toBase64Url, vapidHeader } from './webPush.ts';

/** Beispielwerte aus RFC 8291, Anhang A */
const RFC = {
  payload: 'When I grow up, I want to be a watermelon',
  server: {
    publicKey: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
    privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  },
  device: {
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  },
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  message:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};
const target = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', ...RFC.device };

describe('Web Push', () => {
  it('verschlüsselt genau wie das Beispiel im RFC 8291', async () => {
    const out = await encryptPayload(RFC.device, RFC.payload, { keys: RFC.server, salt: fromBase64Url(RFC.salt) });
    expect(toBase64Url(out)).toBe(RFC.message);
  });

  it('weist den Absender mit gültiger Unterschrift nach', async () => {
    const keys = await createPushKeys();
    const header = await vapidHeader(target.endpoint, keys, 'https://example.com', 1_000_000);
    const [, head, body, signature, k] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header) ?? [];
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(atob(body as string))).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: 1000 + 12 * 3600,
      sub: 'https://example.com',
    });
    const key = await crypto.subtle.importKey(
      'raw',
      fromBase64Url(keys.publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      fromBase64Url(signature as string),
      new TextEncoder().encode(`${head}.${body}`),
    );
    expect(valid).toBe(true);
  });

  it('erkennt abgemeldete Geräte und überlebt Netzfehler', async () => {
    const keys = await createPushKeys();
    const answer = (status: number) => vi.fn(async () => new Response(null, { status })) as unknown as typeof fetch;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await sendPush(target, '{}', keys, 'https://x.de', answer(201))).toBe('sent');
    expect(await sendPush(target, '{}', keys, 'https://x.de', answer(410))).toBe('gone');
    expect(await sendPush(target, '{}', keys, 'https://x.de', answer(500))).toBe('failed');
    const offline = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    expect(await sendPush(target, '{}', keys, 'https://x.de', offline)).toBe('failed');
  });
});

describe('Texte der Erinnerungen', () => {
  const base = { ref: 'r', language: 'de' };
  it('sagt, was los ist und wohin der Tipp führt', () => {
    expect(messageFor({ ...base, kind: 'ideas', data: { title: 'Hook A', count: 3 } })).toEqual({
      title: 'Deine 3 Ideen für heute sind da',
      body: 'Hook A',
      url: '',
      tag: 'ideas:r',
    });
    expect(messageFor({ ...base, kind: 'plan', data: { title: 'Drehtag', time: '18:00' } })).toMatchObject({
      title: 'Um 18:00 Uhr geplant',
      url: 'plan',
    });
    const post = (status: string) =>
      messageFor({ ...base, kind: 'post', data: { status, platform: 'tiktok', title: 'Mein Reel' } }).title;
    expect(post('published')).toBe('Dein Video ist auf TikTok online');
    expect(post('draft')).toBe('Dein Video wartet in TikTok');
    expect(post('failed')).toBe('TikTok hat nicht geklappt');
    expect(messageFor({ ...base, language: 'en', kind: 'evening', data: { title: 'X' } }).title).toBe(
      'Nothing posted yet today',
    );
  });
});
