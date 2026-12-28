import { expect, it } from 'vitest';

import { pickBest } from './ownVideos.ts';
import { buildIdeaPrompt } from './prompt.ts';
import type { CreatorProfile } from './types.ts';

const video = (title: string, views: number | null) => ({ title, caption: null, views });

it('nimmt die drei stärksten Videos, jedes nur einmal, und erst ab fünf', () => {
  const rows = [video('A', 10), video('B', 50), video('b', 40), video('C', 30), video('D', 5), video('E', null)];
  expect(pickBest(rows)).toEqual([]);
  expect(pickBest([...rows, video('F', 1)]).map((v) => v.title)).toEqual(['B', 'C', 'A']);
});

it('gibt die Videos an die Ideen weiter, ohne sie nichts', () => {
  const profile = {
    niche: 'n',
    interests: [],
    painPoints: [],
    platforms: [],
    language: 'de',
  } as unknown as CreatorProfile;
  expect(buildIdeaPrompt(profile, '2026-12-28', [])).not.toContain('stärksten eigenen Videos');
  expect(buildIdeaPrompt({ ...profile, ownBest: [{ title: 'Mein Hit', views: 900 }] }, '2026-12-28', [])).toContain(
    '„Mein Hit“ (900 Aufrufe)',
  );
});
