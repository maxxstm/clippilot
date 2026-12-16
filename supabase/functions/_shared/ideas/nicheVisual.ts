type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Passendes Stock-Video/-Bild zur Idee, wenn es kein Vorlagen-Video gibt (D-050). */
export type NicheVisual = { videoUrl: string | null; imageUrl: string | null; credit: string };

export interface VisualSource {
  find(query: string): Promise<NicheVisual | null>;
}

const clean = (q: string) =>
  q
    .replace(/[^\p{L}\p{N} -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

/**
 * Pexels (kostenlose API, Schlüssel nötig): Hochkant-Videos, frei nutzbar laut Pexels-Lizenz.
 * Wählt die kleinste MP4-Datei mit mindestens 540 px Breite, damit die Kachel schnell lädt.
 */
export class PexelsVisualSource implements VisualSource {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async find(query: string): Promise<NicheVisual | null> {
    const q = clean(query);
    if (!q) return null;
    const res = await this.fetchImpl(
      `https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&orientation=portrait&size=medium&per_page=5`,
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
    for (const v of body.videos ?? []) {
      const files = (v.video_files ?? [])
        .filter(
          (f) => f.file_type === 'video/mp4' && f.link && (f.width ?? 0) >= 540 && (f.height ?? 0) > (f.width ?? 0),
        )
        .sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
      const file = files[0];
      if (!file?.link) continue;
      return { videoUrl: file.link, imageUrl: v.image ?? null, credit: `Video: ${v.user?.name ?? 'Pexels'} / Pexels` };
    }
    return null;
  }
}

/** Openverse (ohne Schlüssel): Creative-Commons-Fotos im Hochformat, kommerziell nutzbar, mit Namensnennung. */
export class OpenverseVisualSource implements VisualSource {
  constructor(private readonly fetchImpl: FetchLike = fetch) {}

  async find(query: string): Promise<NicheVisual | null> {
    const q = clean(query);
    if (!q) return null;
    const res = await this.fetchImpl(
      `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&aspect_ratio=tall&license_type=commercial&mature=false&page_size=5`,
      { headers: { 'User-Agent': 'ClipPilot/1.0' } },
    );
    if (!res.ok) throw new Error(`Openverse HTTP ${res.status}`);
    const body = (await res.json()) as {
      results?: { url?: string; creator?: string | null; license?: string; license_version?: string }[];
    };
    const hit = (body.results ?? []).find((r) => r.url && /^https:\/\//.test(r.url));
    if (!hit?.url) return null;
    const license = `CC ${(hit.license ?? '').toUpperCase()} ${hit.license_version ?? ''}`.trim();
    return { videoUrl: null, imageUrl: hit.url, credit: `Foto: ${hit.creator?.trim() || 'unbekannt'} (${license})` };
  }
}

/** Erst Pexels (Videos), dann Openverse (Fotos); Fehler einer Quelle führen zur nächsten. */
export class FallbackVisualSource implements VisualSource {
  constructor(
    private readonly sources: VisualSource[],
    private readonly log: (err: unknown) => void = () => {},
  ) {}

  async find(query: string): Promise<NicheVisual | null> {
    for (const s of this.sources) {
      try {
        const hit = await s.find(query);
        if (hit) return hit;
      } catch (err) {
        this.log(err);
      }
    }
    return null;
  }
}
