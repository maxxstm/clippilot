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
export type GuideItem = {
  link?: keyof typeof LINKS;
  copy?: readonly CopyKey[];
  appIcon?: true;
  /** So heißt der Knopf auf der fremden Seite; wird nachgezeichnet, damit man ihn sofort wiederfindet */
  look?: string;
};

/** Reine Anleitungen: jede Anweisung hat optional einen Direktlink oder Werte zum Kopieren. */
export const GUIDES = {
  metaAccount: [
    { link: 'metaFacebook' },
    { link: 'metaRegister' },
    { look: 'Next' },
    {},
    { link: 'metaApps', look: 'Create App' },
  ],
  metaApp: [
    { link: 'metaCreate' },
    { look: 'Manage messaging & content on Instagram' },
    { look: 'Create a business portfolio' },
    { look: 'Create app' },
  ],
  metaToken: [
    { link: 'metaApps', look: 'Customize' },
    { look: 'Add account' },
    { link: 'instagramInvites', look: 'Accept' },
    { look: 'Generate token' },
  ],
  tiktokApp: [{ link: 'tiktokSignup' }, { link: 'tiktokApps', look: 'Connect an app' }, { look: 'Create Sandbox' }],
  tiktokProducts: [
    { copy: ['site', 'terms', 'privacy'], appIcon: true },
    { copy: ['redirect'], look: 'Login Kit' },
    { look: 'Content Posting API' },
    { look: 'Add account' },
  ],
  googleProject: [{ copy: ['redirect'] }, { link: 'googleProject' }, {}],
  googleApi: [{ link: 'googleApi' }, {}],
} as const satisfies Record<string, readonly GuideItem[]>;
export type GuideStepName = keyof typeof GUIDES;

/** Schritte, in denen Schlüssel eingefügt und sofort beim Anbieter geprüft werden. */
export const KEY_STEPS = {
  tiktokKeys: { service: 'tiktok', id: 'tiktok_client_key', secret: 'tiktok_client_secret' },
  googleKeys: { service: 'youtube', id: 'google_client_id', secret: 'google_client_secret' },
} as const;
export type KeyStepName = keyof typeof KEY_STEPS;

export const SERVICE_STEPS = {
  geminiKey: { service: 'gemini', secret: 'gemini_api_key' },
  apifyKey: { service: 'apify', secret: 'apify_token' },
} as const;
export type ConnectStep = GuideStepName | KeyStepName | 'accountType' | 'instagramToken' | ServiceStep | 'login';
export type ServiceStep = keyof typeof SERVICE_STEPS;

/** Nur mit diesen drei Angaben können sich auch andere Nutzer per Klick bei Instagram anmelden (D-057). */
const INSTAGRAM_LOGIN_KEYS = ['instagram_app_id', 'instagram_app_secret', 'instagram_config_id'];

const SETUP: Record<'tiktok' | 'youtube', { keys: KeyStepName; steps: ConnectStep[] }> = {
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
 * alle anderen Nutzer melden sich nur noch an. Instagram verbindet der Betreiber mit einem einzigen Schlüssel aus dem
 * Meta-Dashboard, ganz ohne Weiterleitung und Konfiguration (D-067).
 */
export function connectSteps(target: ConnectTarget, isAdmin: boolean, has: (secret: string) => boolean): ConnectStep[] {
  if (isService(target)) return [`${target}Key`];
  if (target === 'instagram')
    return !isAdmin || INSTAGRAM_LOGIN_KEYS.every(has)
      ? ['accountType', 'login']
      : ['accountType', 'metaAccount', 'metaApp', 'metaToken', 'instagramToken'];
  const { keys, steps } = SETUP[target];
  const { service: _service, ...names } = KEY_STEPS[keys];
  const ready = !isAdmin || Object.values(names).every(has);
  return [...(ready ? [] : steps), 'login'];
}

export type TokenMistake = 'url' | 'appId' | 'secret' | 'short';

/** Erkennt typische Verwechslungen schon beim Einfügen, bevor Meta überhaupt gefragt wird. */
export function tokenMistake(value: string): TokenMistake | null {
  if (/^https?:/i.test(value)) return 'url';
  if (/^\d+$/.test(value)) return 'appId';
  if (/^[0-9a-f]{32}$/i.test(value)) return 'secret';
  return value.length < 60 ? 'short' : null;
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
  metaFacebook: 'https://www.facebook.com/',
  // Ohne Facebook-Anmeldung zeigt die Registrierung nur eine Fehlerseite, deshalb ist die Anmeldung Schritt 1
  metaRegister: 'https://developers.facebook.com/async/registration',
  metaCreate: 'https://developers.facebook.com/apps/creation/',
  metaApps: 'https://developers.facebook.com/apps/',
  instagramInvites: 'https://www.instagram.com/accounts/manage_access/',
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
