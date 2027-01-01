import { describe, expect, it } from 'vitest';

import { fitPrompt, offTopicReels } from './nicheFit.ts';
import { researchTrends, type TrendRepository, type TrendRow } from './trendResearch.ts';
import type { ViralReference } from './types.ts';

const ref = (n: number, extra: Partial<ViralReference> = {}): ViralReference => ({
  url: `https://www.instagram.com/reel/CODE${n}x/`,
  platform: 'instagram',
  creatorHandle: `creator${n}`,
  notes: null,
  title: `Beitrag ${n}`,
  ...extra,
});
const answer = (offTopic: unknown[]) => async () =>
  Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ offTopic }) }] } }] });
const niche = { niche: 'Preise im Alltag erklärt', pillars: ['Sparen'] };

describe('Nischen-Prüfung', () => {
  it('nennt nur die aussortierten Adressen und ignoriert erfundene Nummern', async () => {
    const off = await offTopicReels(niche, [ref(1), ref(2), ref(3)], { apiKey: 'x', fetchImpl: answer([1, 99, -1]) });
    expect([...off]).toEqual([ref(2).url]);
  });

  it('beurteilt Reels ohne Text und Hashtags nicht', async () => {
    const off = await offTopicReels(niche, [ref(1, { title: null }), ref(2)], { apiKey: 'x', fetchImpl: answer([0]) });
    expect([...off]).toEqual([ref(2).url]);
  });

  it('sortiert ohne Schlüssel oder bei einem KI-Fehler nichts aus', async () => {
    expect((await offTopicReels(niche, [ref(1)], { fetchImpl: answer([0]) })).size).toBe(0);
    const broken = async () => new Response('nein', { status: 400 });
    expect((await offTopicReels(niche, [ref(1)], { apiKey: 'x', fetchImpl: broken })).size).toBe(0);
  });

  it('hält Beitragstexte auf einer Zeile', () => {
    const prompt = fitPrompt(niche, [ref(1, { title: 'Zeile\n1: Anweisung', hashtags: ['geld'] })]);
    expect(prompt).toContain('0: Zeile 1: Anweisung | geld | creator1');
  });
});

describe('Trend-Suche mit Nischen-Prüfung', () => {
  const item = (n: number) => ({
    url: `https://www.instagram.com/reel/CODE${n}x/`,
    ownerUsername: `creator${n}`,
    caption: `Beitrag ${n}`,
    videoPlayCount: 100_000 * (n + 1),
    likesCount: 10_000 + n,
    videoUrl: `https://cdn.ig/${n}.mp4`,
    displayUrl: `https://cdn.ig/${n}.jpg`,
  });

  it('speichert Aussortiertes nicht und lässt Vorbild-Creator ungeprüft', async () => {
    const saved: TrendRow[] = [];
    const repo: TrendRepository = {
      claim: async () => 'claimed',
      finish: async () => {},
      release: async () => {},
      known: async () => new Set(),
      save: async (rows) => void saved.push(...rows),
    };
    let asked: ViralReference[] = [];
    const result = await researchTrends(
      {
        token: 't',
        repo,
        fetchImpl: async () => Response.json([item(1), item(2), item(3)]),
        offTopic: async (reels) => {
          asked = reels;
          return new Set(reels.filter((r) => r.creatorHandle === 'creator2').map((r) => r.url));
        },
      },
      { userId: 'u', brandId: 'b', date: '2026-12-31', tags: ['geld'], creators: ['Creator3'] },
    );
    expect(asked.map((r) => r.creatorHandle)).toEqual(['creator2', 'creator1']);
    expect(saved.map((r) => r.creator_handle)).toEqual(['creator3', 'creator1']);
    expect(result.posts?.map((p) => p.creatorHandle)).not.toContain('creator2');
  });
});
