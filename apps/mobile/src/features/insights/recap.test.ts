import { describe, expect, it } from 'vitest';

import type { Tile } from './model';
import { bestTime, weekRecap } from './recap';

const now = new Date(2027, 0, 20, 12).getTime();
const at = (daysAgo: number, hour: number) => new Date(2027, 0, 20 - daysAgo, hour).toISOString();
const video = (group: string, daysAgo: number, hour: number, views: number, platform = 'instagram') => ({
  group_id: group,
  platform,
  published_at: at(daysAgo, hour),
  views,
});

describe('bestTime', () => {
  const evening = [1, 2, 3, 4].map((i) => video(`a${i}`, 3 + i, 19, 2000));
  const noon = [1, 2, 3, 4].map((i) => video(`m${i}`, 8 + i, 12, 500));

  it('nennt das Fenster mit mehr Aufrufen', () => {
    expect(bestTime([...evening, ...noon], now)).toMatchObject({ from: 18, to: 21, time: '19:00', videos: 8, lift: 4 });
  });

  it('schweigt bei zu wenigen Videos oder ohne klaren Unterschied', () => {
    expect(bestTime([...evening.slice(1), ...noon.slice(2)], now)).toBeNull();
    expect(bestTime([...evening, ...noon.map((v) => ({ ...v, views: 2000 }))], now)).toBeNull();
  });

  it('zählt dasselbe Video auf mehreren Plattformen einmal und lässt ganz frische aus', () => {
    const copies = evening.map((v) => ({ ...v, platform: 'tiktok' }));
    const fresh = video('frisch', 0, 12, 1);
    expect(bestTime([...evening, ...copies, ...noon, fresh], now)?.videos).toBe(8);
  });
});

describe('weekRecap', () => {
  const tile = (id: string, daysAgo: number): Tile => ({
    id,
    projectId: null,
    title: id,
    cover: null,
    at: at(daysAgo, 12),
    views: null,
    entries: [
      {
        key: id,
        platform: 'instagram',
        account: null,
        status: 'published',
        at: at(daysAgo, 12),
        permalink: null,
        error: null,
        views: null,
        missing: null,
        video: { id, published_at: at(daysAgo, 12) } as never,
      },
    ],
  });
  const day = (id: string, daysAgo: number, views: number) => ({
    video_id: id,
    day: at(daysAgo, 12).slice(0, 10),
    views,
  });

  it('vergleicht Zuwachs und Veröffentlichungen mit der Vorwoche', () => {
    const week = weekRecap(
      [tile('neu', 2), tile('alt', 10)],
      [day('neu', 1, 300), day('neu', 0, 400), day('alt', 10, 100), day('alt', 7, 600), day('alt', 0, 700)],
      now,
    );
    expect(week).toEqual({
      published: 1,
      publishedBefore: 1,
      views: 500,
      viewsBefore: 600,
      top: { tileId: 'neu', title: 'neu', views: 400 },
    });
  });

  it('rät nicht, wenn für ein altes Video der Vergleichsstand fehlt', () => {
    expect(weekRecap([tile('alt', 30)], [day('alt', 0, 900)], now)).toMatchObject({ views: null, top: null });
  });
});
