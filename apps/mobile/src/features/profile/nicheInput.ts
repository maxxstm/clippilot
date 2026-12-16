/** Plattformen, deren Konto pro Nische hinterlegt wird (Max, 2026-12-16). Snapchat vorerst nur als Konto (D-043). */
export const ACCOUNT_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat'] as const;
export type AccountPlatform = (typeof ACCOUNT_PLATFORMS)[number];

/** Handle normalisieren: @ und Profil-URL entfernen. Leer = Konto entfernen. */
export function normalizeHandle(input: string): string {
  const trimmed = input.trim();
  const fromUrl = trimmed.match(/^https?:\/\/[^/]+\/@?([^/?#]+)/i)?.[1];
  return (fromUrl ?? trimmed).replace(/^@/, '').replace(/\s+/g, '').slice(0, 60);
}

/** Nur Instagram-Reel- oder Post-Links als Vorbild (Kachel bettet sie ein). */
export function isReelUrl(url: string): boolean {
  return /^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/[\w-]{5,40}/i.test(url.trim());
}
