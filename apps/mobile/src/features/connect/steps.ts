/** Reine Ablauf-Logik für das geführte Verbinden (D-055), ohne UI testbar. */
export const POST_PLATFORMS = ['instagram', 'tiktok', 'youtube'] as const;
export type PostPlatform = (typeof POST_PLATFORMS)[number];
export const CONNECT_TARGETS = [...POST_PLATFORMS, 'gemini'] as const;
export type ConnectTarget = (typeof CONNECT_TARGETS)[number];

/** Reine Anleitungen: jede Anweisung hat optional einen Direktlink oder die Weiterleitungs-Adresse zum Kopieren. */
export const GUIDES = {
  metaApp: [{ link: 'metaApps' }, {}, {}],
  metaLogin: [{}, { copy: true }, {}],
  tiktokApp: [{ link: 'tiktokApps' }, {}, {}],
  tiktokProducts: [{ copy: true }, {}, {}],
  googleProject: [{ copy: true }, { link: 'googleProject' }, {}],
  googleApi: [{ link: 'googleApi' }, {}],
} as const satisfies Record<string, readonly { link?: keyof typeof LINKS; copy?: boolean }[]>;
export type GuideStepName = keyof typeof GUIDES;

/** Schritte, in denen Schlüssel eingefügt und sofort beim Anbieter geprüft werden. */
export const KEY_STEPS = {
  metaKeys: { service: 'instagram', id: 'instagram_app_id', secret: 'instagram_app_secret' },
  tiktokKeys: { service: 'tiktok', id: 'tiktok_client_key', secret: 'tiktok_client_secret' },
  googleKeys: { service: 'youtube', id: 'google_client_id', secret: 'google_client_secret' },
} as const;
export type KeyStepName = keyof typeof KEY_STEPS;

export type ConnectStep = GuideStepName | KeyStepName | 'accountType' | 'geminiKey' | 'login';

const SETUP: Record<PostPlatform, { keys: KeyStepName; steps: ConnectStep[] }> = {
  instagram: { keys: 'metaKeys', steps: ['metaApp', 'metaLogin', 'metaKeys'] },
  tiktok: { keys: 'tiktokKeys', steps: ['tiktokApp', 'tiktokProducts', 'tiktokKeys'] },
  youtube: { keys: 'googleKeys', steps: ['googleProject', 'googleKeys', 'googleApi'] },
};

export function isConnectTarget(value: string | undefined): value is ConnectTarget {
  return (CONNECT_TARGETS as readonly string[]).includes(value ?? '');
}

/**
 * Nur die Schritte, die noch fehlen. Den Zugang beim Anbieter richtet der Betreiber (Admin) ein einziges Mal ein;
 * alle anderen Nutzer melden sich nur noch an.
 */
export function connectSteps(target: ConnectTarget, isAdmin: boolean, has: (secret: string) => boolean): ConnectStep[] {
  if (target === 'gemini') return ['geminiKey'];
  const { keys, steps } = SETUP[target];
  const ready = !isAdmin || (has(KEY_STEPS[keys].id) && has(KEY_STEPS[keys].secret));
  return [...(target === 'instagram' ? ['accountType' as const] : []), ...(ready ? [] : steps), 'login'];
}

/** Fehlercodes des Servers mit eigener Hilfe; alles andere bekommt die allgemeine. */
export const CONNECT_ERRORS = [
  'needs_setup',
  'not_admin',
  'invalid_key',
  'redirect_missing',
  'cancelled',
  'api_disabled',
  'no_channel',
  'missing_permission',
  'expired',
  'failed',
] as const;
export type ConnectErrorCode = (typeof CONNECT_ERRORS)[number];

export function toConnectError(value: unknown): ConnectErrorCode {
  return (CONNECT_ERRORS as readonly unknown[]).includes(value) ? (value as ConnectErrorCode) : 'failed';
}

export const LINKS = {
  gemini: 'https://aistudio.google.com/apikey',
  metaApps: 'https://developers.facebook.com/apps/',
  tiktokApps: 'https://developers.tiktok.com/apps/',
  tiktok: 'https://www.tiktok.com/',
  googleProject: 'https://console.cloud.google.com/auth/overview/personal',
  googleApi: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com',
  youtubeChannel: 'https://www.youtube.com/create_channel',
} as const;

/** Passender Direktlink zur Fehlerhilfe. */
export const ERROR_LINKS: Partial<Record<ConnectErrorCode, keyof typeof LINKS>> = {
  api_disabled: 'googleApi',
  no_channel: 'youtubeChannel',
};
