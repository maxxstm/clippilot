import { describe, expect, it } from 'vitest';

import { toReference } from './apifySource.ts';
import {
  attachTrends,
  LOOPS_PER_DAY,
  researchTrends,
  trendReference,
  TRENDS_PER_DAY,
  type TrendRepository,
  type TrendRow,
} from './trendResearch.ts';
import { trendTags } from './trendTags.ts';

const reel = (n: number) => ({
  url: `https://www.instagram.com/reel/CODE${n}x/`,
  ownerUsername: `creator${n}`,
  caption: `Idee ${n} #KITools #Coding`,
  videoPlayCount: 1000 * (n + 1),
  videoUrl: `https://cdn.ig/${n}.mp4`,
  displayUrl: `https://cdn.ig/${n}.jpg`,
  videoDuration: 21.4,
  timestamp: new Date().toISOString(),
  musicInfo: { song_name: 'Song', artist_name: 'Band' },
});

function fakeRepo(claim: Awaited<ReturnType<TrendRepository['claim']>> = 'claimed') {
  const log = {
    reserved: 0,
    released: 0,
    saved: [] as TrendRow[],
    finished: [] as Parameters<TrendRepository['finish']>[0][],
  };
  const repo: TrendRepository = {
    claim: async (r) => {
      log.reserved = r;
      return claim;
    },
    finish: async (r) => void log.finished.push(r),
    release: async (r) => void (log.released += r),
    save: async (rows) => void log.saved.push(...rows),
  };
  return { repo, log };
}
const input = { userId: 'u', brandId: 'b', date: '2026-12-27', tags: ['ki'], creators: [] };
const media = { save: async (path: string) => `https://store/${path}` };
const web = (items: unknown[]) => async (url: string) =>
  url.startsWith('https://api.apify.com')
    ? Response.json(items)
    : new Response(new Uint8Array(8), {
        headers: { 'content-type': url.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg' },
      });

describe('Trend-Suche', () => {
  it('speichert die besten Reels, spiegelt nur wenige Videos und bucht echte Kosten', async () => {
    const { repo, log } = fakeRepo();
    const r = await researchTrends(
      {
        token: 't',
        repo,
        media,
        fetchImpl: web(Array.from({ length: 15 }, (_, i) => reel(i))),
        transcribe: async (url) => `Text zu ${url}`,
      },
      input,
    );
    expect(r.status).toBe('done');
    expect(log.saved).toHaveLength(TRENDS_PER_DAY);
    expect(log.saved.filter((x) => x.video_url)).toHaveLength(LOOPS_PER_DAY);
    expect(log.saved.every((x) => x.thumbnail_url)).toBe(true);
    expect(log.saved[0]).toMatchObject({
      rank: 1,
      creator_handle: 'creator14',
      hashtags: ['kitools', 'coding'],
      sound: 'Song · Band',
      duration_seconds: 21,
      video_url: 'https://store/b/2026-12-27-t1.mp4',
      transcript: 'Text zu https://store/b/2026-12-27-t1.mp4',
    });
    expect(log.reserved).toBe(0.06);
    expect(log.finished).toEqual([{ status: 'done', tags: ['ki'], items: 15, costUsd: 0.039 }]);
  });

  it('gibt ohne Token, ohne Budget oder bei schon gelaufener Suche kein Geld aus', async () => {
    let calls = 0;
    const fetchImpl = async () => {
      calls++;
      return Response.json([]);
    };
    const go = (token: string | undefined, claim: 'budget' | 'done' | 'running') =>
      researchTrends({ token, repo: fakeRepo(claim).repo, fetchImpl }, input);
    expect((await go(undefined, 'done')).status).toBe('not_connected');
    expect((await go('t', 'budget')).status).toBe('budget');
    expect((await go('t', 'done')).status).toBe('done');
    expect((await go('t', 'running')).status).toBe('running');
    expect(calls).toBe(0);
  });

  it('gibt die Reservierung bei falschem Token zurück, behält sie bei unklarem Abbruch', async () => {
    const fail = async (status: number) => {
      const { repo, log } = fakeRepo();
      const r = await researchTrends({ token: 't', repo, fetchImpl: async () => new Response('', { status }) }, input);
      return { status: r.status, log };
    };
    const bad = await fail(401);
    expect(bad.status).toBe('invalid_key');
    expect(bad.log.released).toBe(0.06);
    expect((await fail(402)).status).toBe('no_credit');
    const timeout = await fail(408);
    expect(timeout.status).toBe('failed');
    expect(timeout.log.released).toBe(0);
    expect(timeout.log.finished[0]).toMatchObject({ status: 'failed', costUsd: null });
  });

  it('gibt jeder Idee ohne Video ein anderes Reel und lässt die übrigen in Ruhe', async () => {
    const { repo, log } = fakeRepo();
    await researchTrends({ token: 't', repo, media, fetchImpl: web([reel(1), reel(2), reel(3)]) }, input);
    const top = log.saved[0]!;
    const refs = attachTrends(
      'u',
      [
        { id: 'i1', idea_references: [{ url: top.url, video_url: 'https://x/v.mp4' }] },
        { id: 'i2', idea_references: [{ url: 'https://youtube.com/shorts/x', video_url: null }] },
        { id: 'i3', idea_references: [] },
      ],
      log.saved,
    );
    expect(refs.map((r) => r.idea_id)).toEqual(['i2', 'i3']);
    expect(new Set([top.url, ...refs.map((r) => r.url)]).size).toBe(3);
    expect(refs.every((r) => r.is_source === false && r.video_url)).toBe(true);
    expect(trendReference(top)).toMatchObject({ mirrored: true, videoUrl: top.video_url, views: 4000 });
  });

  it('nennt Originalton nicht als Sound', () => {
    expect(toReference({ ...reel(1), musicInfo: { song_name: 'Original audio' } })?.sound).toBeNull();
  });
});

describe('trendTags', () => {
  it('nimmt eigene Begriffe, sonst passende zum zuerst genannten Thema', () => {
    expect(trendTags({ trend_tags: ['#KI Tools', 'ki tools', ''], niche: 'x' })).toEqual(['kitools']);
    expect(trendTags({ niche: 'AI für Devs und Founder', language: 'en' })).toContain('buildinpublic');
    expect(trendTags({ niche: 'Fitness für Berufstätige', language: 'de' })).toContain('trainingstipps');
    expect(trendTags({ niche: 'Imkerei und Honig mit Leuten' })).toEqual(['imkerei', 'honig', 'leuten']);
    expect(trendTags({ niche: '' })).toEqual([]);
  });
});
