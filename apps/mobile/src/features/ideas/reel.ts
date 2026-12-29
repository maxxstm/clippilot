/** Erkennt Instagram-Reel-/Post-Links und baut die offizielle Embed-URL (D-044). */
export function instagramEmbedUrl(url: string): string | null {
  const m = url.match(/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(reels?|p)\/([\w-]{5,40})/i);
  if (!m) return null;
  const kind = m[1]!.toLowerCase() === 'p' ? 'p' : 'reel';
  return `https://www.instagram.com/${kind}/${m[2]}/embed/`;
}

/** YouTube-Short → Embed: als Hintergrund stumm in Schleife, im Player mit Ton und Bedienleiste. */
export function youtubeEmbedUrl(url: string, player = false): string | null {
  const m =
    url.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/shorts\/([\w-]{6,20})/i) ??
    url.match(/^https:\/\/youtu\.be\/([\w-]{6,20})/i);
  if (!m) return null;
  const id = m[1]!;
  if (player) return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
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

/** Offizieller Player der Plattform für Reels ohne eigene Kopie (D-063). */
export function embedUrl(ref: Pick<SourceRef, 'url' | 'platform'>, player = false): string | null {
  if (ref.platform === 'instagram') return instagramEmbedUrl(ref.url);
  return ref.platform === 'youtube' ? youtubeEmbedUrl(ref.url, player) : null;
}

/** Link zum Profil des Creators. */
export function profileUrl(ref: Pick<SourceRef, 'platform' | 'creator_handle'>): string | null {
  const handle = ref.creator_handle?.replace(/^@/, '');
  if (!handle || !/^[\w.-]{1,40}$/.test(handle)) return null;
  if (ref.platform === 'instagram') return `https://www.instagram.com/${handle}/`;
  if (ref.platform === 'tiktok') return `https://www.tiktok.com/@${handle}`;
  return null;
}

/** Das Reel, das man zu einer Idee in der App ansehen kann. */
export function playableRef<T extends SourceRef>(refs: readonly T[]): T | undefined {
  const media = mediaRef(refs);
  return media && (media.video_url || embedUrl(media)) ? media : sourceVideo(refs)?.ref;
}

export type ExamplePlatform = 'instagram' | 'youtube';

/** Nur die Beispiele der bevorzugten Plattform (D-105); hat die Idee dort keines zum Abspielen, alle. */
export function platformRefs<T extends SourceRef>(refs: readonly T[], platform: ExamplePlatform | null): readonly T[] {
  const own = platform ? refs.filter((r) => r.platform === platform && (r.video_url || embedUrl(r))) : [];
  return own.length ? own : refs;
}

/** ID eines YouTube-Embeds, für das Standbild daneben. */
export function youtubeId(embed: string): string | null {
  return embed.match(/youtube-nocookie\.com\/embed\/([\w-]{6,20})/)?.[1] ?? null;
}

/** Referenz, deren Medien die Kachel zeigt: die Vorlage, sonst ein nachträglich ergänztes virales Reel (D-061). */
export function mediaRef<T extends SourceRef>(refs: readonly T[]): T | undefined {
  return (
    refs.find((r) => r.is_source && (r.video_url || r.thumbnail_url)) ??
    refs.find((r) => r.video_url || r.thumbnail_url)
  );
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
    const embed = embedUrl(ref);
    if (embed) return { ref, embed };
  }
  return null;
}

/** Kompakte Zahl auf Deutsch: 2,4 Mio., 12,3 Tsd. */
export function compactNumber(n: number, locale = 'de-DE'): string {
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

export type Kpi = { key: 'views' | 'likes' | 'comments' | 'shares'; value: string };

/** Alle vier Kennzahlen; null = von der Plattform nicht bekannt. */
export function allKpis(ref: SourceRef, locale = 'de-DE'): { key: Kpi['key']; value: string | null }[] {
  const known = kpis(ref, locale);
  return (['views', 'likes', 'comments', 'shares'] as const).map((key) => ({
    key,
    value: known.find((k) => k.key === key)?.value ?? null,
  }));
}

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
