/** Reine Ablauf-Logik für das geführte Verbinden (D-055), ohne UI testbar. */
export const POST_PLATFORMS = ['instagram', 'tiktok', 'youtube'] as const;
export type PostPlatform = (typeof POST_PLATFORMS)[number];
/** Dienste mit einem einzigen Schlüssel, den der Betreiber einträgt. */
export const SERVICES = ['gemini', 'apify'] as const;
export type Service = (typeof SERVICES)[number];
export const SERVICE_NAMES: Record<Service, string> = { gemini: 'Gemini', apify: 'Apify' };
export const CONNECT_TARGETS = [...POST_PLATFORMS, ...SERVICES] as const;
export type ConnectTarget = (typeof CONNECT_TARGETS)[number];

/** Werte, die Anbieter im Formular verlangen und die man nur kopieren muss. */
export type CopyKey = 'redirect' | 'site' | 'terms' | 'privacy';
export type GuideItem = { link?: keyof typeof LINKS; copy?: readonly CopyKey[]; appIcon?: true };

/** Reine Anleitungen: jede Anweisung hat optional einen Direktlink oder Werte zum Kopieren. */
export const GUIDES = {
  metaAccount: [{ link: 'metaHome' }, {}],
  metaApp: [{ link: 'metaCreate' }, {}, {}, {}],
  metaLogin: [{ link: 'metaApps' }, {}, { copy: ['redirect'] }, {}, {}],
  tiktokApp: [{ link: 'tiktokSignup' }, { link: 'tiktokApps' }, {}],
  tiktokProducts: [{ copy: ['site', 'terms', 'privacy'], appIcon: true }, { copy: ['redirect'] }, {}, {}],
  googleProject: [{ copy: ['redirect'] }, { link: 'googleProject' }, {}],
  googleApi: [{ link: 'googleApi' }, {}],
} as const satisfies Record<string, readonly GuideItem[]>;
export type GuideStepName = keyof typeof GUIDES;

/** Schritte, in denen Schlüssel eingefügt und sofort beim Anbieter geprüft werden. */
export const KEY_STEPS = {
  metaKeys: {
    service: 'instagram',
    id: 'instagram_app_id',
    secret: 'instagram_app_secret',
    config: 'instagram_config_id',
  },
  tiktokKeys: { service: 'tiktok', id: 'tiktok_client_key', secret: 'tiktok_client_secret' },
  googleKeys: { service: 'youtube', id: 'google_client_id', secret: 'google_client_secret' },
} as const;
export type KeyStepName = keyof typeof KEY_STEPS;

export const SERVICE_STEPS = {
  geminiKey: { service: 'gemini', secret: 'gemini_api_key' },
  apifyKey: { service: 'apify', secret: 'apify_token' },
} as const;
export type ConnectStep = GuideStepName | KeyStepName | 'accountType' | ServiceStep | 'login';
export type ServiceStep = keyof typeof SERVICE_STEPS;

const SETUP: Record<PostPlatform, { keys: KeyStepName; steps: ConnectStep[] }> = {
  instagram: { keys: 'metaKeys', steps: ['metaAccount', 'metaApp', 'metaLogin', 'metaKeys'] },
  tiktok: { keys: 'tiktokKeys', steps: ['tiktokApp', 'tiktokProducts', 'tiktokKeys'] },
  youtube: { keys: 'googleKeys', steps: ['googleProject', 'googleKeys', 'googleApi'] },
};

export function isService(value: string): value is Service {
  return (SERVICES as readonly string[]).includes(value);
}

export function isServiceStep(step: string): step is ServiceStep {
  return step in SERVICE_STEPS;
}

export function isConnectTarget(value: string | undefined): value is ConnectTarget {
  return (CONNECT_TARGETS as readonly string[]).includes(value ?? '');
}

/**
 * Nur die Schritte, die noch fehlen. Den Zugang beim Anbieter richtet der Betreiber (Admin) ein einziges Mal ein;
 * alle anderen Nutzer melden sich nur noch an.
 */
export function connectSteps(target: ConnectTarget, isAdmin: boolean, has: (secret: string) => boolean): ConnectStep[] {
  if (isService(target)) return [`${target}Key`];
  const { keys, steps } = SETUP[target];
  const { service: _service, ...names } = KEY_STEPS[keys];
  const ready = !isAdmin || Object.values(names).every(has);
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
  'no_instagram',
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
  apifySignup: 'https://console.apify.com/sign-up',
  apify: 'https://console.apify.com/settings/integrations',
  // Öffentliche Startseite: Die Registrierung selbst zeigt ohne Facebook-Anmeldung nur eine Fehlerseite
  metaHome: 'https://developers.facebook.com/',
  metaCreate: 'https://developers.facebook.com/apps/creation/',
  metaApps: 'https://developers.facebook.com/apps/',
  tiktokSignup: 'https://developers.tiktok.com/signup',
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

export type MetaLogin = { appId: string; configId: string; redirectUri: string | null };

/** Liest App-ID und Konfiguration aus der „Login URL“ im Meta-Dashboard; so muss man nur einen Wert kopieren. */
export function parseMetaLoginUrl(value: string): MetaLogin | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !/(^|\.)facebook\.com$/.test(url.hostname)) return null;
  const appId = url.searchParams.get('client_id') ?? '';
  const configId = url.searchParams.get('config_id') ?? '';
  if (!/^\d{5,}$/.test(appId) || !/^\d{5,}$/.test(configId)) return null;
  return { appId, configId, redirectUri: url.searchParams.get('redirect_uri') };
}

/** Seite im Meta-Dashboard, auf der der App-Geheimcode steht. */
export const metaSecretUrl = (appId: string) => `https://developers.facebook.com/apps/${appId}/settings/basic/`;
