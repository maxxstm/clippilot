/** Erkennt Instagram-Reel-/Post-Links und baut die offizielle Embed-URL (Plan 2026-12-16: Reel auf der Ideen-Kachel). */
export function instagramEmbedUrl(url: string): string | null {
  const m = url.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/([\w-]{5,40})/i);
  if (!m) return null;
  const kind = m[1]!.toLowerCase() === 'p' ? 'p' : 'reel';
  return `https://www.instagram.com/${kind}/${m[2]}/embed/`;
}

/** Erstes einbettbares Instagram-Reel aus den Referenzen einer Idee. */
export function firstReel(refs: readonly { url: string; platform: string }[]): string | null {
  for (const r of refs) {
    if (r.platform !== 'instagram') continue;
    const embed = instagramEmbedUrl(r.url);
    if (embed) return embed;
  }
  return null;
}
