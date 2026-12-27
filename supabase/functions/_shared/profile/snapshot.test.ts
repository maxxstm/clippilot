import { describe, expect, it } from 'vitest';

import { ApifyProfiles, isoSeconds, snapshotCost, youtubeProfile } from './snapshot.ts';

const answer = (body: unknown) => Promise.resolve(Response.json(body));

describe('Bestandsaufnahme der Profile (D-071)', () => {
  it('liest Instagram-Profile samt letzten Beiträgen und begrenzt die Kosten', async () => {
    const calls: { url: string; body: string }[] = [];
    const apify = new ApifyProfiles('t', (url, init) => {
      calls.push({ url, body: String(init.body) });
      return answer([
        {
          username: 'anna',
          biography: 'Hi',
          followersCount: 2300,
          followsCount: 10,
          postsCount: 40,
          externalUrl: 'https://a.de',
          latestPosts: [{ url: 'https://www.instagram.com/p/A/', caption: 'x', likesCount: 5, isPinned: true }],
        },
        { error: 'not_found' },
      ]);
    });
    const [anna, ...rest] = await apify.instagram(['anna', 'weg']);
    expect(rest).toEqual([]);
    expect(anna).toMatchObject({
      followers: 2300,
      link: 'https://a.de',
      latest: [{ likes: 5, views: null, pinned: true }],
    });
    expect(calls[0]!.url).toContain('maxItems=2&maxTotalChargeUsd=0.05');
    expect(JSON.parse(calls[0]!.body)).toEqual({ usernames: ['anna', 'weg'] });
  });

  it('liest TikTok aus den Videos und liefert ohne Treffer nichts', async () => {
    const video = {
      authorMeta: { name: 'anna', fans: 150, video: 9, signature: 'Bio' },
      webVideoUrl: 'https://www.tiktok.com/@anna/video/1',
      text: 'Clip',
      playCount: 900,
      diggCount: 30,
      videoMeta: { duration: 12 },
    };
    expect(await new ApifyProfiles('t', () => answer([video])).tiktok('anna')).toMatchObject({
      followers: 150,
      posts: 9,
      latest: [{ views: 900, seconds: 12 }],
    });
    const empty = await new ApifyProfiles('t', () => answer([{ authorMeta: { name: 'neu', fans: 0 } }])).tiktok('neu');
    expect(empty).toMatchObject({ followers: 0, latest: [] });
    expect(await new ApifyProfiles('t', () => answer([])).tiktok('anna')).toBeNull();
  });

  it('liest den YouTube-Kanal und fragt bei leerem Kanal keine Uploads ab', async () => {
    const urls: string[] = [];
    const channel = (videoCount: string) => ({
      items: [
        {
          id: 'UC1',
          snippet: { title: 'Anna', customUrl: '@anna' },
          statistics: { subscriberCount: '12', videoCount },
          contentDetails: { relatedPlaylists: { uploads: 'UU1' } },
        },
      ],
    });
    const api = (videoCount: string) => (url: string) => {
      urls.push(url);
      if (url.includes('/channels')) return answer(channel(videoCount));
      if (url.includes('/playlistItems')) return answer({ items: [{ contentDetails: { videoId: 'v1' } }] });
      return answer({
        items: [
          { id: 'v1', snippet: { title: 'T' }, statistics: { viewCount: '7' }, contentDetails: { duration: 'PT1M5S' } },
        ],
      });
    };
    expect(await youtubeProfile('t', api('1'))).toMatchObject({ followers: 12, latest: [{ views: 7, seconds: 65 }] });
    urls.length = 0;
    expect((await youtubeProfile('t', api('0')))!.latest).toEqual([]);
    expect(urls).toHaveLength(1);
  });

  it('rechnet Dauer und Höchstkosten', () => {
    expect(isoSeconds('PT45S')).toBe(45);
    expect(isoSeconds('quatsch')).toBeNull();
    expect(snapshotCost(null, null, [])).toBe(0);
    expect(snapshotCost('a', 'b', ['c', 'd', 'e', 'f', 'g', 'h'])).toBeLessThan(0.14);
  });
});
