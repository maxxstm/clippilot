type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Passendes Stock-Video/-Bild zur Idee, wenn es kein Vorlagen-Video gibt (D-050). */
export type NicheVisual = { videoUrl: string | null; imageUrl: string | null; credit: string };

export interface VisualSource {
  /** Treffer, bester zuerst; leer, wenn nichts passt. */
  find(query: string): Promise<NicheVisual[]>;
}

const clean = (q: string) =>
  q
    .replace(/[^\p{L}\p{N} -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/** Längere Clips sind für eine Schleife unnötig groß. */
const MAX_SECONDS = 30;

/**
 * Pexels (kostenlose API, Schlüssel nötig): Hochkant-Videos, frei nutzbar laut Pexels-Lizenz.
 * Wählt die kleinste MP4-Datei mit mindestens 540 px Breite, damit die Kachel schnell lädt.
 */
export class PexelsVisualSource implements VisualSource {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async find(query: string): Promise<NicheVisual[]> {
    const q = clean(query);
    if (!q) return [];
    const res = await this.fetchImpl(
      `https://api.pexels.com/v1/videos/search?query=${encodeURIComponent(q)}&orientation=portrait&size=medium&per_page=10`,
      { headers: { Authorization: this.apiKey } },
    );
    if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
    const body = (await res.json()) as {
      videos?: {
        image?: string;
        duration?: number;
        user?: { name?: string };
        video_files?: { link?: string; file_type?: string; width?: number; height?: number }[];
      }[];
    };
    return (body.videos ?? []).flatMap((v) => {
      if ((v.duration ?? 0) > MAX_SECONDS) return [];
      const files = (v.video_files ?? [])
        .filter(
          (f) => f.file_type === 'video/mp4' && f.link && (f.width ?? 0) >= 540 && (f.height ?? 0) > (f.width ?? 0),
        )
        .sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
      const file = files[0];
      if (!file?.link) return [];
      return [
        { videoUrl: file.link, imageUrl: v.image ?? null, credit: `Video: ${v.user?.name ?? 'Pexels'} / Pexels` },
      ];
    });
  }
}

/**
 * Openverse (ohne Schlüssel): gemeinfreie Fotos im Hochformat (CC0/PDM). Diese dürfen auch in einer verkauften App
 * beschnitten werden; die verkleinerte Fassung reicht für die Kachel und lädt schnell.
 */
export class OpenverseVisualSource implements VisualSource {
  constructor(private readonly fetchImpl: FetchLike = fetch) {}

  async find(query: string): Promise<NicheVisual[]> {
    const q = clean(query);
    if (!q) return [];
    const res = await this.fetchImpl(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&aspect_ratio=tall&license=cc0,pdm&category=photograph&mature=false&page_size=10`,
      { headers: { 'User-Agent': 'Max Media AI/1.0' } },
    );
    if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
    const body = (await res.json()) as {
      results?: { url?: string; thumbnail?: string | null; creator?: string | null; license?: string }[];
    };
    return (body.results ?? []).flatMap((r) => {
      const url = r.thumbnail || r.url;
      if (!url || !/^https:\/\//.test(url)) return [];
      const license = r.license === 'cc0' ? 'CC0' : 'gemeinfrei';
      return [{ videoUrl: null, imageUrl: url, credit: `Foto: ${r.creator?.trim() || 'unbekannt'} (${license})` }];
    });
  }
}

/** Erst Pexels (Videos), dann Openverse (Fotos); Fehler einer Quelle führen zur nächsten. */
export class FallbackVisualSource implements VisualSource {
  constructor(
    private readonly sources: VisualSource[],
    private readonly log: (err: unknown) => void = () => {},
  ) {}

  async find(query: string): Promise<NicheVisual[]> {
    for (const s of this.sources) {
      try {
        const hits = await s.find(query);
        if (hits.length) return hits;
      } catch (err) {
        this.log(err);
      }
    }
    return [];
  }
}
