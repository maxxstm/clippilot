import { describe, expect, it } from 'vitest';

import { learn, type LearningRow } from './learning.ts';
import { buildIdeaPrompt } from './prompt.ts';
import type { CreatorProfile } from './types.ts';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const video = (title: string, views: number | null, more: Partial<LearningRow> = {}): LearningRow => ({
  group_id: title,
  platform: 'instagram',
  title,
  caption: null,
  published_at: '2026-12-01T12:00:00Z',
  views,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  ...more,
});
const titles = (list: { title: string }[]) => list.map((v) => v.title);
const five = [video('A', 100), video('B', 500), video('C', 300), video('D', 50), video('E', 200)];

describe('learn', () => {
  it('sagt erst ab fünf Videos etwas, frische und solche ohne Zahlen zählen nicht', () => {
    const rows = [...five.slice(1), video('Neu', 9999, { published_at: '2026-12-28T00:00:00Z' }), video('Leer', null)];
    expect(learn(rows, NOW)).toEqual({ count: 4, best: [], weak: [] });
    expect(titles(learn(five, NOW).best)).toEqual(['B', 'C', 'E']);
    expect(learn(five, NOW).weak).toEqual([]);
  });

  it('misst an der Plattform und zählt dasselbe Video nur einmal', () => {
    const tiktok = (title: string, views: number) => video(title, views, { platform: 'tiktok' });
    const rows = [...five, tiktok('T1', 10_000), tiktok('T2', 10_000), tiktok('T3', 10_000), tiktok('B', 30_000)];
    const { count, best } = learn(rows, NOW);
    expect(count).toBe(8);
    // 500 auf Instagram und 30.000 auf TikTok sind ein Video; 10.000 sind auf TikTok nur Durchschnitt
    expect(best[0]).toMatchObject({ title: 'B', views: 30_500 });
    expect(titles(best)[1]).toBe('C');
  });

  it('erkennt, was oft gespeichert wird, und warnt ab acht Videos vor schwachen', () => {
    const liked = (title: string, views: number, saves: number) => video(title, views, { likes: 10, saves });
    const rows = [
      liked('A', 200, 2),
      liked('B', 200, 2),
      liked('C', 200, 40),
      liked('D', 200, 2),
      liked('E', 200, 2),
      liked('F', 200, 2),
      liked('Schwach', 30, 0),
      liked('Schwächer', 10, 0),
    ];
    const { best, weak } = learn(rows, NOW);
    expect(best[0]).toMatchObject({ title: 'C', strength: 'saves' });
    expect(titles(weak)).toEqual(['Schwächer', 'Schwach']);
  });
});

it('gibt das Gelernte an die Ideen weiter, ohne Zahlen nichts', () => {
  const profile = {
    niche: 'n',
    interests: [],
    painPoints: [],
    platforms: [],
    language: 'de',
  } as unknown as CreatorProfile;
  expect(buildIdeaPrompt(profile, '2026-12-28', [])).not.toContain('eigenen Videos');
  const prompt = buildIdeaPrompt(
    {
      ...profile,
      ownBest: [{ title: 'Mein Hit', views: 900, strength: 'saves', hook: 'Kennst du das?' }],
      ownWeak: [{ title: 'Mein Flop', views: 4, strength: null, hook: null }],
    },
    '2026-12-28',
    [],
  );
  expect(prompt).toContain('„Mein Hit“ (900 Aufrufe, oft gespeichert, Hook: „Kennst du das?“)');
  expect(prompt).toContain('„Mein Flop“ (4 Aufrufe)');
});
