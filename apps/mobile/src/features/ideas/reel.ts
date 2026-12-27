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

/** Referenz, deren Medien die Kachel zeigt: die Vorlage, sonst ein nachträglich ergänzter viraler Loop (D-061). */
export function mediaRef<T extends SourceRef>(refs: readonly T[]): T | undefined {
  return refs.find((r) => r.is_source && (r.video_url || r.thumbnail_url)) ?? refs.find((r) => r.video_url);
}

/** Gespiegeltes Video + Vorschaubild der Vorlage (D-049) – läuft als Kachel-Hintergrund. */
export function sourceMedia(refs: readonly SourceRef[]): { video: string | null; poster: string | null } | null {
  const ref = mediaRef(refs);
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

export type Kpi = { key: 'views' | 'likes' | 'comments' | 'shares'; value: string };

/** Bekannte Kennzahlen der Vorlage in fester Reihenfolge. */
export function kpis(ref: SourceRef, locale = 'de-DE'): Kpi[] {
  const all = [
    ['views', ref.view_count],
    ['likes', ref.like_count],
    ['comments', ref.comment_count],
    ['shares', ref.share_count],
  ] as const;
  return all.flatMap(([key, n]) => (n == null ? [] : [{ key, value: compactNumber(n, locale) }]));
}
