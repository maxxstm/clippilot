/** Erkennt Instagram-Reel-/Post-Links und baut die offizielle Embed-URL (D-044). */
export function instagramEmbedUrl(url: string): string | null {
  const m = url.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/([\w-]{5,40})/i);
  if (!m) return null;
  const kind = m[1]!.toLowerCase() === 'p' ? 'p' : 'reel';
  return `https://www.instagram.com/${kind}/${m[2]}/embed/`;
}

/** YouTube-Short → Embed, das stumm und in Schleife von selbst läuft. */
export function youtubeEmbedUrl(url: string): string | null {
  const m =
    url.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/shorts\/([\w-]{6,20})/i) ??
    url.match(/^https:\/\/youtu\.be\/([\w-]{6,20})/i);
  if (!m) return null;
  const id = m[1]!;
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&playsinline=1&rel=0`;
}

export type SourceRef = {
  url: string;
  platform: string;
  is_source?: boolean | null;
  title?: string | null;
  creator_handle?: string | null;
  view_count?: number | null;
  like_count?: number | null;
  comment_count?: number | null;
  share_count?: number | null;
  video_url?: string | null;
  thumbnail_url?: string | null;
};

/** Gespiegeltes Video + Vorschaubild der Vorlage (D-049) – läuft als Kachel-Hintergrund. */
export function sourceMedia(refs: readonly SourceRef[]): { video: string | null; poster: string | null } | null {
  const ref = refs.find((r) => r.is_source && (r.video_url || r.thumbnail_url));
  return ref ? { video: ref.video_url ?? null, poster: ref.thumbnail_url ?? null } : null;
}

/** Das Quell-Video einer Idee (aus dem sie abgeleitet ist), sonst das erste einbettbare Video. */
export function sourceVideo<T extends SourceRef>(refs: readonly T[]): { ref: T; embed: string } | null {
  const ordered = [...refs.filter((r) => r.is_source), ...refs.filter((r) => !r.is_source)];
  for (const ref of ordered) {
    const embed =
      ref.platform === 'instagram'
        ? instagramEmbedUrl(ref.url)
        : ref.platform === 'youtube'
          ? youtubeEmbedUrl(ref.url)
          : null;
    if (embed) return { ref, embed };
  }
  return null;
}

/** Kompakte Zahl auf Deutsch: 2,4 Mio., 12,3 Tsd. */
export function compactNumber(n: number, locale = 'de-DE'): string {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** Kennzahlen-Zeile für die Kachel: 👁 Aufrufe · ❤ Likes · 💬 Kommentare · ↗ Shares */
export function kpiLine(ref: SourceRef, locale = 'de-DE'): string {
  return [
    ref.view_count != null ? `👁 ${compactNumber(ref.view_count, locale)}` : null,
    ref.like_count != null ? `❤ ${compactNumber(ref.like_count, locale)}` : null,
    ref.comment_count != null ? `💬 ${compactNumber(ref.comment_count, locale)}` : null,
    ref.share_count != null ? `↗ ${compactNumber(ref.share_count, locale)}` : null,
  ]
    .filter(Boolean)
    .join('  ');
}
