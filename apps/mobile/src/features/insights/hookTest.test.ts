import { describe, expect, it } from 'vitest';

import { buildTests, judge, type HookTest } from './hookTest';
import { buildTiles, type InsightPost, type Video } from './model';

const NOW = Date.parse('2027-01-10T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const post = (id: string, variant: string | null, more: Partial<InsightPost> = {}): InsightPost => ({
  id,
  project_id: 'p',
  social_account_id: 'k',
  platform: 'instagram',
  status: 'published',
  caption: 'Gleiche Caption',
  permalink: null,
  published_at: hoursAgo(60),
  created_at: hoursAgo(60),
  error: null,
  variant,
  hook: `Hook ${variant}`,
  projects: { title: 'Titel', cover: null },
  ...more,
});
const video = (post_id: string, more: Partial<Video> = {}): Video => ({
  id: `v-${post_id}`,
  post_id,
  group_id: 'p',
  social_account_id: 'k',
  platform: 'instagram',
  title: '',
  caption: '',
  permalink: null,
  cover_url: null,
  published_at: hoursAgo(60),
  synced_at: hoursAgo(1),
  views: 1000,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  reach: null,
  avg_watch_ms: null,
  skip_rate: null,
  ...more,
});
const verdict = (a: Partial<Video> | null, b: Partial<Video> | null, more: Partial<InsightPost> = {}) => {
  const videos = [...(a ? [video('a', a)] : []), ...(b ? [video('b', b)] : [])];
  return judge(buildTests(videos, [post('a', 'a'), post('b', 'b', more)])[0] as HookTest, NOW);
};

describe('judge', () => {
  it('wartet 48 Stunden ab dem späteren Beitrag', () => {
    expect(verdict({ skip_rate: 50 }, { skip_rate: 10 }, { published_at: hoursAgo(47) })).toMatchObject({
      state: 'running',
      until: new Date(NOW + 3_600_000).toISOString(),
    });
  });
  it('nennt den Gewinner nur bei einem Abstand, der kein Zufall ist', () => {
    expect(verdict({ skip_rate: 46 }, { skip_rate: 31 })).toMatchObject({
      state: 'winner',
      winner: { name: 'B' },
      by: 'skip',
    });
    expect(verdict({ skip_rate: 40 }, { skip_rate: 42 })).toEqual({ state: 'tie' });
    // Derselbe Abstand mit wenigen Aufrufen sagt nichts
    expect(verdict({ skip_rate: 41, views: 120 }, { skip_rate: 35, views: 120 })).toEqual({ state: 'tie' });
    expect(verdict({ skip_rate: 0 }, { skip_rate: 0 })).toEqual({ state: 'tie' });
  });
  it('nimmt ohne Wegwisch-Quote die Sehdauer', () => {
    expect(verdict({ avg_watch_ms: 9000 }, { avg_watch_ms: 6000, skip_rate: 20 })).toMatchObject({
      winner: { name: 'A' },
      by: 'watch',
    });
    expect(verdict({ avg_watch_ms: 9000 }, { avg_watch_ms: 8500 })).toEqual({ state: 'tie' });
  });
  it('sagt ehrlich, wenn etwas fehlt', () => {
    expect(verdict({ skip_rate: 10 }, null)).toEqual({ state: 'missing' });
    expect(verdict({}, {})).toEqual({ state: 'missing' });
    expect(verdict({ skip_rate: 10, views: 99 }, { skip_rate: 90 })).toEqual({ state: 'few' });
    expect(verdict({}, null, { status: 'failed' })).toEqual({ state: 'failed' });
  });
});

it('ein gelungener zweiter Versuch ersetzt den gescheiterten, normale Beiträge sind kein Test', () => {
  const posts = [
    post('a', 'a'),
    post('b2', 'b', { created_at: hoursAgo(50) }),
    post('b1', 'b', { status: 'failed', created_at: hoursAgo(40) }),
    post('x', null, { project_id: 'q' }),
  ];
  expect(buildTests([], posts)).toMatchObject([{ id: 'p', b: { post: { id: 'b2' } } }]);
  expect(buildTests([], [post('a', 'a')])).toEqual([]);
});

it('die Kachel zeigt beide Einstiege, auch solange Zahlen fehlen', () => {
  const posts = [post('a', 'a'), post('b', 'b')];
  for (const videos of [[], [video('a')], [video('a'), video('b')]]) {
    const [tile] = buildTiles(videos, posts, []);
    expect(tile?.entries.map((e) => e.variant).sort()).toEqual(['a', 'b']);
  }
});
