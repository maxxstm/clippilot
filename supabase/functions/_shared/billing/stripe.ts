export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export type Params = { [key: string]: string | number | boolean | Params | (string | number | Params)[] | undefined };

/** Feste Version, damit Stripe-Updates die Antworten nicht verändern */
const API_VERSION = '2026-04-22.dahlia';
const SIGNATURE_TOLERANCE_S = 300;

export class StripeError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

/** Stripe erwartet Formularfelder in der Schreibweise a[b][0]=c */
export function encodeParams(params: Params): URLSearchParams {
  const out = new URLSearchParams();
  const add = (key: string, value: unknown): void => {
    if (value === undefined) return;
    if (Array.isArray(value)) value.forEach((v, i) => add(`${key}[${i}]`, v));
    else if (typeof value === 'object' && value !== null)
      for (const [k, v] of Object.entries(value)) add(`${key}[${k}]`, v);
    else out.append(key, String(value));
  };
  for (const [k, v] of Object.entries(params)) add(k, v);
  return out;
}

export class StripeClient {
  constructor(
    private readonly key: string,
    private readonly fetchImpl: FetchLike,
  ) {}

  get livemode(): boolean {
    return !/^(sk|rk)_test_/.test(this.key);
  }

  get<T>(path: string, params: Params = {}): Promise<T> {
    const q = encodeParams(params).toString();
    return this.request<T>('GET', q ? `${path}?${q}` : path);
  }

  /** Mit idempotencyKey führt Stripe eine wiederholte Anfrage nur einmal aus. */
  post<T>(path: string, params: Params = {}, idempotencyKey?: string): Promise<T> {
    return this.request<T>('POST', path, encodeParams(params).toString(), idempotencyKey);
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }

  private async request<T>(method: string, path: string, body?: string, idempotencyKey?: string): Promise<T> {
    const res = await this.fetchImpl(`https://api.stripe.com/v1/${path}`, {
      method,
      body,
      signal: AbortSignal.timeout(20_000),
      headers: {
        Authorization: `Bearer ${this.key}`,
        'Stripe-Version': API_VERSION,
        ...(body === undefined ? {} : { 'Content-Type': 'application/x-www-form-urlencoded' }),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
    });
    const data = (await res.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    if (!res.ok || !data)
      throw new StripeError(
        res.status,
        data?.error?.code,
        data?.error?.message ?? `Stripe antwortet mit ${res.status}`,
      );
    return data as T;
  }
}

const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function signPayload(secret: string, timestamp: number, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${payload}`)));
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Prüft den Kopf „Stripe-Signature“ (t=…,v1=…) samt Alter gegen Wiederholungsangriffe. */
export async function verifySignature(
  payload: string,
  header: string,
  secret: string,
  now: number = Date.now(),
): Promise<boolean> {
  const parts = header.split(',').map((p) => p.trim().split('=', 2) as [string, string | undefined]);
  const timestamp = Number(parts.find(([k]) => k === 't')?.[1]);
  if (!timestamp || Math.abs(now / 1000 - timestamp) > SIGNATURE_TOLERANCE_S) return false;
  const expected = await signPayload(secret, timestamp, payload);
  return parts.some(([k, v]) => k === 'v1' && v !== undefined && sameText(v, expected));
}
