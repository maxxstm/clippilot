import type { ViralReference, ViralSource } from './types.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type SearchResponse = {
  items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }[];
};

/** Suchbegriff aus einer (evtl. langen) Nischen-Beschreibung: erster Satz, max. 60 Zeichen an der Wortgrenze (D-053). */
export function searchTerm(niche: string, max = 60): string {
  const first =
    niche
      .trim()
      .split(/[.!?](?:\s|$)|\n/)[0]
      ?.trim() || niche.trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return (space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/, '');
}

/**
 * Automatische, kostenlose Quelle: meistgesehene YouTube Shorts der letzten 30 Tage zur Nische
 * (YouTube Data API v3, Free-Kontingent 10.000 Einheiten/Tag; eine Suche = 100 Einheiten).
 * Instagram/TikTok bieten keine kostenlose Such-API – dafür bleibt die kuratierte Tabelle (D-031).
 */
export class YouTubeShortsViralSource implements ViralSource {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async findForNiche(niche: string, _platforms: string[], limit: number): Promise<ViralReference[]> {
    const since = new Date(this.now().getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const params = new URLSearchParams({
      part: 'snippet',
      q: `${searchTerm(niche)} #shorts`,
      type: 'video',
      videoDuration: 'short',
      order: 'viewCount',
      publishedAfter: since,
      regionCode: 'DE',
      relevanceLanguage: 'de',
      maxResults: String(Math.min(Math.max(limit, 1), 10)),
    });
    // Schlüssel als Kopfzeile: In der Adresse stünde er bei einem Netzfehler in der Fehlermeldung
    const res = await this.fetchImpl(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
      headers: { 'X-goog-api-key': this.apiKey },
    });
    if (!res.ok) throw new Error(`YouTube HTTP ${res.status}`);
    const body = (await res.json()) as SearchResponse;
    return (body.items ?? [])
      .filter((i) => i.id?.videoId)
      .slice(0, limit)
      .map((i) => ({
        url: `https://www.youtube.com/shorts/${i.id?.videoId}`,
        platform: 'youtube' as const,
        creatorHandle: i.snippet?.channelTitle ?? null,
        notes: i.snippet?.title ? `Aktuell viral: „${i.snippet.title}“` : null,
      }));
  }
}

/** Kombiniert Quellen: erst automatische Treffer, dann Auffüllen aus der nächsten Quelle (ohne Duplikate). */
export class CombinedViralSource implements ViralSource {
  constructor(
    private readonly sources: { source: ViralSource; max: number }[],
    private readonly onError: (err: unknown) => void = () => {},
  ) {}

  async findForNiche(niche: string, platforms: string[], limit: number): Promise<ViralReference[]> {
    const result: ViralReference[] = [];
    for (const { source, max } of this.sources) {
      if (result.length >= limit) break;
      try {
        // Etwas mehr anfragen, damit nach dem Entfernen von Duplikaten genug übrig bleibt
        const found = await source.findForNiche(niche, platforms, Math.min(max, limit));
        let added = 0;
        for (const ref of found) {
          if (result.length >= limit) break;
          if (added >= max) break;
          if (!result.some((r) => r.url === ref.url)) {
            result.push(ref);
            added++;
          }
        }
      } catch (err) {
        this.onError(err);
      }
    }
    return result;
  }
}
