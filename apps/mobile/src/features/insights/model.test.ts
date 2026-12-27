import { describe, expect, it } from 'vitest';

import {
  buildTiles,
  byAccount,
  inPeriod,
  viewsPerDay,
  type Account,
  type InsightPost,
  type Tile,
  type Video,
} from './model';

const video = (id: string, more: Partial<Video> = {}): Video => ({
  id,
  post_id: null,
  group_id: 'g1',
  social_account_id: 'ig',
  platform: 'instagram',
  title: '',
  caption: '',
  permalink: null,
  cover_url: null,
  published_at: '2026-12-20T10:00:00Z',
  synced_at: '2026-12-21T10:00:00Z',
  views: 100,
  likes: null,
  comments: null,
  shares: null,
  saves: null,
  reach: null,
  avg_watch_ms: null,
  ...more,
});
const post = (id: string, more: Partial<InsightPost> = {}): InsightPost => ({
  id,
  project_id: 'g1',
  social_account_id: null,
  platform: 'instagram',
  status: 'published',
  caption: '',
  permalink: null,
  published_at: '2026-12-20T10:00:00Z',
  created_at: '2026-12-20T10:00:00Z',
  error: null,
  projects: { title: 'Popcorn', cover: null },
  ...more,
});
const account = (id: string, platform: string, more: Partial<Account> = {}): Account => ({
  id,
  platform,
  display_name: id,
  status: 'connected',
  insights_error: null,
  ...more,
});
const ACCOUNTS = [account('ig', 'instagram'), account('yt', 'youtube')];
const only = (tiles: Tile[]) => {
  expect(tiles).toHaveLength(1);
  return tiles[0] as Tile;
};

describe('buildTiles', () => {
  it('macht aus einem Video auf drei Plattformen eine Kachel mit Summe', () => {
    const tile = only(
      buildTiles(
        [video('a', { post_id: 'p1' }), video('b', { platform: 'youtube', social_account_id: 'yt', views: 250 })],
        [post('p1', { social_account_id: 'ig' }), post('p3', { platform: 'snapchat' })],
        ACCOUNTS,
      ),
    );
    expect(tile).toMatchObject({ title: 'Popcorn', views: 350, projectId: 'g1' });
    expect(tile.entries.map((e) => [e.platform, e.views, e.missing])).toEqual([
      ['youtube', 250, null],
      ['instagram', 100, null],
      ['snapchat', null, 'unsupported'],
    ]);
  });
  it('unbekannt ist nicht null Aufrufe', () => {
    expect(only(buildTiles([video('a', { views: null })], [], ACCOUNTS)).views).toBeNull();
    expect(only(buildTiles([video('a', { views: 0 })], [], ACCOUNTS)).views).toBe(0);
  });
  it('nennt den Grund für fehlende Zahlen', () => {
    const reason = (accounts: Account[], more: Partial<InsightPost> = {}) =>
      only(buildTiles([], [post('p', more)], accounts)).entries[0]?.missing;
    expect(reason([])).toBe('connect');
    expect(reason(ACCOUNTS)).toBe('pending');
    expect(reason([account('ig', 'instagram', { status: 'expired' })])).toBe('expired');
    expect(reason([account('ig', 'instagram', { insights_error: 'missing_permission' })])).toBe('permission');
    expect(reason(ACCOUNTS, { status: 'failed' })).toBeNull();
  });
  it('zeigt nach einem zweiten Versuch nur den letzten Stand', () => {
    const posts = [
      post('alt', { status: 'failed', social_account_id: 'ig', created_at: '2026-12-20T09:00:00Z' }),
      post('neu', { status: 'scheduled', social_account_id: 'ig' }),
    ];
    expect(only(buildTiles([], posts, ACCOUNTS)).entries.map((e) => e.status)).toEqual(['processing']);
    expect(only(buildTiles([video('a')], posts, ACCOUNTS)).entries.map((e) => e.status)).toEqual(['published']);
  });
  it('lässt Geplantes weg und hält zwei Konten derselben Plattform getrennt', () => {
    expect(buildTiles([], [post('p', { status: 'planned' })], ACCOUNTS)).toEqual([]);
    const two = [account('de', 'instagram'), account('en', 'instagram')];
    const posts = [post('1', { social_account_id: 'de' }), post('2', { social_account_id: 'en' })];
    expect(
      only(buildTiles([], posts, two))
        .entries.map((e) => e.account)
        .sort(),
    ).toEqual(['de', 'en']);
  });
  it('findet auch ohne Projekt einen Titel', () => {
    expect(only(buildTiles([video('a', { caption: '#ai\nMein Tipp\nmehr' })], [], ACCOUNTS)).title).toBe('Mein Tipp');
  });
});

it('Zeitraum und Aufrufe je Konto', () => {
  const tiles = buildTiles(
    [video('a'), video('b', { group_id: 'g2', views: 7, published_at: '2026-10-01T10:00:00Z' })],
    [],
    ACCOUNTS,
  );
  const now = Date.parse('2026-12-27T10:00:00Z');
  expect(inPeriod(tiles, '30', now)).toHaveLength(1);
  expect(inPeriod(tiles, '90', now)).toHaveLength(2);
  expect(byAccount(tiles)).toEqual([{ key: 'ig', platform: 'instagram', account: 'ig', views: 107 }]);
});

describe('viewsPerDay', () => {
  const day = (video_id: string, d: number, views: number) => ({ video_id, day: `2026-12-${d}`, views });
  it('rechnet Gesamtzahlen in Zuwachs um und füllt Lücken', () => {
    const days = [day('a', 20, 40), day('a', 21, 100), day('a', 23, 90), day('a', 24, 95)];
    expect(viewsPerDay([video('a')], days).map((x) => x.views)).toEqual([40, 60, 0, 0, 5]);
  });
  it('zählt alte Aufrufe eines längst veröffentlichten Videos nicht als neu', () => {
    const days = [day('a', 25, 5000), day('a', 26, 5010)];
    expect(viewsPerDay([video('a')], days)).toEqual([{ day: '2026-12-26', views: 10 }]);
  });
});
