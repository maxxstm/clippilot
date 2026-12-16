/** Plattformen, deren Konto pro Nische hinterlegt wird (Max, 2026-12-16). Snapchat vorerst nur als Konto (D-043). */
export const ACCOUNT_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat'] as const;
export type AccountPlatform = (typeof ACCOUNT_PLATFORMS)[number];

/** Handle normalisieren: @ und Profil-URL entfernen. Leer = Konto entfernen. */
export function normalizeHandle(input: string): string {
  const trimmed = input.trim();
  const fromUrl = trimmed.match(/^https?:\/\/[^/]+\/@?([^/?#]+)/i)?.[1];
  return (fromUrl ?? trimmed).replace(/^@/, '').replace(/\s+/g, '').slice(0, 60);
}

/** Instagram-Reel- oder Post-Link (Kachel kann ihn einbetten). */
export function isReelUrl(url: string): boolean {
  return /^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/[\w-]{5,40}/i.test(url.trim());
}

const RESERVED = ['explore', 'reels', 'reel', 'p', 'stories', 'accounts', 'tv'];

/**
 * Vorbild-Eingabe (D-048): @creator, Profil-Link oder Reel-Link → gespeicherte Instagram-URL.
 * Daraus holt die App täglich die viralsten Reels samt Kennzahlen. Ungültig → null.
 */
export function toModelUrl(input: string): string | null {
  const v = input.trim();
  if (isReelUrl(v)) return v.split('?')[0]!;
  const profile = v.match(/^https:\/\/(?:www\.)?instagram\.com\/([\w.]{1,30})\/?(?:\?.*)?$/i)?.[1];
  const handle = profile ?? v.match(/^@?([\w.]{1,30})$/)?.[1];
  if (!handle || RESERVED.includes(handle.toLowerCase())) return null;
  return `https://www.instagram.com/${handle}/`;
}
