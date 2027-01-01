/** Signierter OAuth-State (HMAC-SHA256), damit der Callback dem richtigen Nutzer zugeordnet wird. */
const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64url(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data))));
}

export type OAuthState = {
  uid: string;
  ret: string;
  exp: number;
  platform?: string;
  /** ohne Anmeldung abschließen */ handoff?: boolean;
};

export async function signState(state: OAuthState, secret: string): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify(state)));
  return `${payload}.${await hmac(secret, payload)}`;
}

export async function verifyState(token: string, secret: string, nowMs = Date.now()): Promise<OAuthState | null> {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = await hmac(secret, payload);
  if (expected.length !== sig.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return null;
  try {
    const state = JSON.parse(new TextDecoder().decode(fromB64url(payload))) as OAuthState;
    if (typeof state.uid !== 'string' || typeof state.ret !== 'string' || state.exp < nowMs) return null;
    return state;
  } catch {
    return null;
  }
}

/** Live-Adresse der App, falls das Secret APP_ORIGINS nicht gesetzt ist (D-051, D-055). */
const DEFAULT_APP_ORIGINS = 'https://maxxstm.github.io/clippilot';

export function appOrigins(value: string | undefined): string[] {
  return (value || DEFAULT_APP_ORIGINS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Rücksprung nur auf erlaubte App-Adressen (kein offener Redirect). */
export function safeReturnUrl(candidate: string | undefined, allowedOrigins: string[]): string | null {
  if (!candidate) return null;
  // Die iPhone-App (D-130). `clippilot:/` + `/connect/…` ergibt `clippilot://connect/…`
  if (candidate === 'clippilot://') return 'clippilot:/';
  try {
    const u = new URL(candidate);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (!local && u.protocol !== 'https:') return null;
    if (local) return u.origin;
    // Erlaubt sind App-Adressen mit optionalem Pfad (z. B. GitHub Pages: https://name.github.io/clippilot)
    const target = `${u.origin}${u.pathname}`.replace(/\/+$/, '');
    for (const entry of allowedOrigins) {
      const base = entry.replace(/\/+$/, '');
      if (target === base || target.startsWith(`${base}/`)) return base;
    }
    return null;
  } catch {
    return null;
  }
}
