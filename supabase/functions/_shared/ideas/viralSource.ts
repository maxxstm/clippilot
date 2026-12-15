import type { ReferencePlatform, ViralReference, ViralSource } from './types.ts';

export type ViralRow = {
  niche: string;
  url: string;
  platform: string;
  creator_handle: string | null;
  notes: string | null;
  user_id: string | null;
};

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length >= 3);
}

/** Wie gut passt eine kuratierte Nische zur Nische des Nutzers? (0 = gar nicht) */
export function nicheScore(userNiche: string, refNiche: string): number {
  const u = userNiche.toLowerCase();
  const r = refNiche.toLowerCase();
  if (u === r) return 100;
  if (u.includes(r) || r.includes(u)) return 50;
  const ut = tokens(userNiche);
  return tokens(refNiche).filter((t) => ut.some((x) => x.startsWith(t) || t.startsWith(x))).length * 10;
}

/** Wählt aus Zeilen die besten Referenzen: eigene > passende Nische > "allgemein"; Plattform-Vielfalt. */
export function rankReferences(rows: ViralRow[], niche: string, platforms: string[], limit: number): ViralReference[] {
  const scored = rows
    .map((r) => {
      let score = nicheScore(niche, r.niche);
      if (r.niche === 'allgemein') score = Math.max(score, 1);
      if (r.user_id) score += 200;
      if (platforms.includes(r.platform)) score += 5;
      return { r, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked: ViralRow[] = [];
  const seenPlatforms = new Set<string>();
  for (const { r } of scored) {
    if (picked.length >= limit) break;
    if (seenPlatforms.has(r.platform)) continue;
    picked.push(r);
    seenPlatforms.add(r.platform);
  }
  for (const { r } of scored) {
    if (picked.length >= limit) break;
    if (!picked.includes(r)) picked.push(r);
  }
  return picked.map((r) => ({
    url: r.url,
    platform: r.platform as ReferencePlatform,
    creatorHandle: r.creator_handle,
    notes: r.notes,
  }));
}

/** Start-Implementierung: kuratierte Liste aus viral_references. Austauschbar gegen Scraper-Dienst. */
export class TableViralSource implements ViralSource {
  constructor(private readonly loadRows: () => Promise<ViralRow[]>) {}

  async findForNiche(niche: string, platforms: string[], limit: number): Promise<ViralReference[]> {
    return rankReferences(await this.loadRows(), niche, platforms, limit);
  }
}
