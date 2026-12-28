/**
 * Pfad, unter dem die Web-App liegt (GitHub Pages: "/clippilot", lokal: ""). Wird beim Build über
 * EXPO_PUBLIC_BASE_PATH gesetzt und muss zu experiments.baseUrl in app.config.js passen (D-051).
 */
export const BASE_PATH = normalizeBasePath(process.env.EXPO_PUBLIC_BASE_PATH);

export function normalizeBasePath(value: string | undefined): string {
  const v = (value ?? '').trim().replace(/\/+$/, '');
  if (!v) return '';
  return v.startsWith('/') ? v : `/${v}`;
}

/**
 * Öffentliche Adresse einer Seite, auch für die native App, die selbst keine Web-Adresse hat.
 * EXPO_PUBLIC_WEB_URL zeigt nach dem Umzug auf die neue Adresse.
 */
export function publicUrl(path: string): string {
  if (typeof window !== 'undefined' && window.location?.origin) return webAppUrl(path);
  const base = (process.env.EXPO_PUBLIC_WEB_URL ?? 'https://maxxstm.github.io/clippilot').replace(/\/+$/, '');
  return `${base}${path}`;
}

/** Volle Adresse der Web-App (Origin + Basis-Pfad), z. B. für Weiterleitungen. */
export function webAppUrl(path = ''): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${BASE_PATH}${path}`;
}
