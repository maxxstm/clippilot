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

/** Volle Adresse der Web-App (Origin + Basis-Pfad), z. B. für Weiterleitungen. */
export function webAppUrl(path = ''): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${BASE_PATH}${path}`;
}
