/**
 * Web Push ohne fremde Bibliothek (D-070): Verschlüsselung nach RFC 8291 (aes128gcm) und Absender-Nachweis
 * nach RFC 8292 (VAPID). Nur WebCrypto, läuft in Deno und Node.
 */
export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushKeys = { publicKey: string; privateKey: string };
type Bytes = Uint8Array<ArrayBuffer>;

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
const text = (s: string): Bytes => new TextEncoder().encode(s) as Bytes;

export function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
export function fromBase64Url(value: string): Bytes {
  const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Öffentlicher Schlüssel (65 Byte, unkomprimiert) und privater Teil als JWK-Felder. */
function jwk({ publicKey, privateKey }: PushKeys): JsonWebKey {
  const pub = fromBase64Url(publicKey);
  return {
    kty: 'EC',
    crv: 'P-256',
    x: toBase64Url(pub.slice(1, 33)),
    y: toBase64Url(pub.slice(33, 65)),
    d: privateKey,
  };
}

export async function createPushKeys(): Promise<PushKeys> {
  const pair = await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { publicKey: toBase64Url(raw), privateKey: priv.d as string };
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8);
  return new Uint8Array(bits);
}

/** Verschlüsselt den Inhalt für genau ein Gerät. `fixed` gibt es nur für den Test mit den Werten aus dem RFC. */
export async function encryptPayload(
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  payload: string,
  fixed?: { keys: PushKeys; salt: Bytes },
): Promise<Bytes> {
  const own = fixed?.keys ?? (await createPushKeys());
  const salt = fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ownPublic = fromBase64Url(own.publicKey);
  const devicePublic = fromBase64Url(target.p256dh);
  const ownKey = await crypto.subtle.importKey('jwk', jwk(own), EC, false, ['deriveBits']);
  const deviceKey = await crypto.subtle.importKey('raw', devicePublic, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: deviceKey }, ownKey, 256));

  const secret = await hkdf(
    fromBase64Url(target.auth),
    shared,
    concat(text('WebPush: info\0'), devicePublic, ownPublic),
    32,
  );
  const contentKey = await hkdf(salt, secret, text('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, secret, text('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  // 0x02 markiert den letzten (hier einzigen) Abschnitt
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(text(payload), new Uint8Array([2]))),
  );
  const recordSize = new Uint8Array([0, 0, 16, 0]);
  return concat(salt, recordSize, new Uint8Array([ownPublic.length]), ownPublic, cipher);
}

/** Weist dem Push-Dienst nach, dass die Nachricht von unserem Server kommt (12 Stunden gültig). */
export async function vapidHeader(
  endpoint: string,
  keys: PushKeys,
  subject: string,
  now = Date.now(),
): Promise<string> {
  const part = (value: unknown) => toBase64Url(text(JSON.stringify(value)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: subject,
  })}`;
  const key = await crypto.subtle.importKey('jwk', jwk(keys), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(body));
  return `vapid t=${body}.${toBase64Url(new Uint8Array(signature))}, k=${keys.publicKey}`;
}

/** „gone“: Das Gerät hat Erinnerungen abgeschaltet, der Eintrag kann weg. */
export type PushResult = 'sent' | 'gone' | 'failed';

export async function sendPush(
  target: PushTarget,
  payload: string,
  keys: PushKeys,
  subject: string,
  fetchFn: typeof fetch = fetch,
): Promise<PushResult> {
  try {
    const res = await fetchFn(target.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidHeader(target.endpoint, keys, subject),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '7200',
        Urgency: 'normal',
      },
      body: await encryptPayload(target, payload),
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404 || res.status === 410) return 'gone';
    if (!res.ok) console.warn('Push abgelehnt', res.status, (await res.text()).slice(0, 200));
    return res.ok ? 'sent' : 'failed';
  } catch (err) {
    console.warn('Push nicht zugestellt', err);
    return 'failed';
  }
}
