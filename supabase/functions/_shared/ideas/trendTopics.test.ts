import { describe, expect, it } from 'vitest';

import { buildTopics, hashtagGroups, makeTopics, uniquePosts } from './trendTopics.ts';
import type { ViralReference } from './types.ts';

const post = (n: number, extra: Partial<ViralReference> = {}): ViralReference => ({
  url: `https://www.instagram.com/reel/CODE${n}x/`,
  platform: 'instagram',
  creatorHandle: `creator${n % 2}`,
  notes: null,
  views: 1000 * n,
  likes: 10,
  postedAt: '2026-12-20T00:00:00.000Z',
  hashtags: ['ki', 'fyp'],
  ...extra,
});
const strong = { views: 500_000, likes: 20_000 };

describe('Trends nach Themen', () => {
  it('zählt alle Beiträge, zeigt aber nur starke Videos und vergibt die Flamme', () => {
    const posts = [post(1, strong), post(2), post(3), post(4, { ...strong, postedAt: '2025-01-01T00:00:00.000Z' })];
    const topics = buildTopics(
      [
        { title: 'Alt', summary: '', posts: [3] },
        { title: 'Heiß', summary: 'x', posts: [0, 1, 2, 2, 99] },
        { title: 'Ohne starkes Video', summary: '', posts: [1, 2] },
      ],
      posts,
      '2026-12-30',
    );
    expect(topics.map((t) => [t.rank, t.title, t.posts, t.hot, t.reels.length])).toEqual([
      [1, 'Heiß', 3, true, 1],
      [2, 'Alt', 1, false, 1],
    ]);
  });

  it('nimmt ohne KI gemeinsame Hashtags ohne Füll-Tags', () => {
    expect(hashtagGroups([post(1), post(2)]).map((g) => g.title)).toEqual(['#ki']);
  });

  it('fällt bei einem KI-Fehler auf Hashtags zurück', async () => {
    const topics = await makeTopics(
      { niche: 'KI', date: '2026-12-30', posts: [post(1, strong), post(2)] },
      { apiKey: 'x', fetchImpl: async () => new Response('nein', { status: 400 }) },
    );
    expect(topics[0]?.title).toBe('#ki');
  });

  it('führt doppelte Beiträge zusammen, die frische Suche gewinnt', () => {
    expect(uniquePosts([post(1, { views: 9 }), post(1, { views: 1 })]).map((p) => p.views)).toEqual([9]);
  });
});
