import { describe, expect, it } from 'vitest';

import { ApifyError, ApifyTrendSearch, apifyTarget, pickViral, toReference } from './apifySource.ts';
import { generateForUser, type IdeasRepository, type ProfileRow, type ReferenceInsert } from './pipeline.ts';
import { DemoIdeaGenerator } from './demoGenerator.ts';
import { buildIdeaPrompt } from './prompt.ts';
import type { ViralReference } from './types.ts';

const reel = (owner: string, code: string, views: number, extra: Record<string, unknown> = {}) => ({
  url: `https://www.instagram.com/reel/${code}/`,
  ownerUsername: owner,
  caption: `Caption ${code}\nZeile 2`,
  videoPlayCount: views,
  likesCount: Math.round(views / 20),
  commentsCount: 12,
  sharesCount: 30,
  transcript: 'Stimmt das wirklich?',
  ...extra,
});

describe('Apify-Reels', () => {
  it('liest Kennzahlen tolerant aus', () => {
    const r = toReference(reel('anna', 'AAAAA1', 50000));
    expect(r).toMatchObject({
      creatorHandle: 'anna',
      views: 50000,
      likes: 2500,
      comments: 12,
      shares: 30,
      title: 'Caption AAAAA1',
    });
    expect(
      toReference({ postUrl: 'https://www.instagram.com/reel/BBBBB1/', playCount: 7, likeCount: 1 }),
    ).toMatchObject({ views: 7, likes: 1 });
    expect(toReference({ url: 'https://evil.example/reel/x' })).toBeNull();
  });

  it('nimmt Ausreißer pro Creator, höchstens eins pro Creator', () => {
    const refs = [
      reel('anna', 'A1xxxx', 10000),
      reel('anna', 'A2xxxx', 12000),
      reel('anna', 'A3xxxx', 400000),
      reel('ben', 'B1xxxx', 900000),
      reel('ben', 'B2xxxx', 1000000),
      reel('cem', 'C1xxxx', 5000),
      reel('cem', 'C2xxxx', 90000),
    ].map((x) => toReference(x)!) as ViralReference[];
    const picked = pickViral(refs, 3);
    expect(picked.map((p) => p.url)).toEqual([
      'https://www.instagram.com/reel/A3xxxx/',
      'https://www.instagram.com/reel/C2xxxx/',
      'https://www.instagram.com/reel/B2xxxx/',
    ]);
  });

  it('setzt Reels ohne Aufrufzahl nicht automatisch nach oben', () => {
    const refs = [
      { ...reel('anna', 'A1xxxx', 0), videoPlayCount: undefined, likesCount: 400 },
      reel('ben', 'B1xxxx', 900000),
    ].map((x) => toReference(x)!);
    expect(pickViral(refs, 2).map((p) => p.creatorHandle)).toEqual(['ben', 'anna']);
  });

  it('macht aus Profil- und Reel-Links Actor-Eingaben', () => {
    expect(apifyTarget('https://www.instagram.com/anna.fit/')).toBe('anna.fit');
    expect(apifyTarget('https://www.instagram.com/reel/C9abc123/?igsh=x')).toBe(
      'https://www.instagram.com/reel/C9abc123',
    );
    expect(apifyTarget('https://www.instagram.com/explore/tags/fitness/')).toBeNull();
  });

  it('sucht nach Hashtags und Creatorn mit harter Kostengrenze und ohne Bezahl-Zusätze', async () => {
    const calls: { url: URL; body: Record<string, unknown>; auth: string }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      calls.push({
        url: new URL(url),
        body: JSON.parse(String(init?.body)),
        auth: new Headers(init?.headers).get('Authorization') ?? '',
      });
      return Response.json([reel('anna', 'A1xxxx', 200000), reel('ben', 'B1xxxx', 900000)]);
    };
    const found = await new ApifyTrendSearch('tok', fetchImpl).search(['a', 'b', 'c'], ['1', '2', '3', '4', '5']);
    expect(found).toMatchObject({ items: 4, calls: 2 });
    expect(found.reels).toHaveLength(2);
    expect(calls.map((c) => c.url.pathname.split('/')[3])).toEqual([
      'apify~instagram-search-scraper',
      'apify~instagram-reel-scraper',
    ]);
    expect(calls[0]!.body).toEqual({ search: 'a, b, c', searchType: 'popular', searchLimit: 12 });
    expect(calls[1]!.body.username).toHaveLength(4);
    for (const c of calls) {
      expect(c.auth).toBe('Bearer tok');
      expect(c.url.searchParams.get('maxTotalChargeUsd')).toBe('0.11');
      expect(c.body).not.toHaveProperty('includeSharesCount');
      expect(c.body).not.toHaveProperty('includeTranscript');
    }
  });

  it('bevorzugt neue Reels und übersteht den Ausfall einer Quelle', async () => {
    const now = new Date('2026-12-27T00:00:00Z');
    const at = (timestamp: string) => ({ timestamp });
    const fetchImpl = async (url: string) =>
      url.includes('search')
        ? Response.json([
            reel('a', 'A1xxxx', 900000, at('2026-12-20T00:00:00Z')),
            reel('b', 'B1xxxx', 900000, at('2026-12-20T00:00:00Z')),
            reel('c', 'C1xxxx', 900000, at('2026-12-20T00:00:00Z')),
            reel('d', 'D1xxxx', 900000, at('2024-01-01T00:00:00Z')),
            reel('e', 'E1xxxx', 90000, at('2026-12-26T00:00:00Z')),
          ])
        : new Response('', { status: 500 });
    const found = await new ApifyTrendSearch('tok', fetchImpl).search(['x'], ['y'], now);
    expect(found.reels.map((r) => r.creatorHandle)).toEqual(['a', 'b', 'c']);
    const older = async () =>
      Response.json([
        reel('a', 'A1xxxx', 900000, at('2026-12-20T00:00:00Z')),
        reel('f', 'F1xxxx', 900000, at('2026-09-01T00:00:00Z')),
      ]);
    expect((await new ApifyTrendSearch('tok', older).search(['x'], [], now)).reels).toHaveLength(2);
    const broken = new ApifyTrendSearch('tok', async () => new Response('', { status: 401 }));
    await expect(broken.search(['x'], [])).rejects.toEqual(new ApifyError(401));
  });

  it('hängt pro Idee genau ihr Quell-Video mit Kennzahlen an und nennt es im Prompt', async () => {
    const sources = [
      reel('anna', 'A1xxxx', 400000),
      reel('ben', 'B1xxxx', 300000, { videoUrl: 'https://cdn.ig/b.mp4' }),
      reel('cem', 'C1xxxx', 200000),
    ].map((x) => toReference(x)!);
    const refs: ReferenceInsert[] = [];
    const repo: IdeasRepository = {
      hasIdeas: async () => false,
      insertIdeas: async (rows) => rows.map((r, i) => ({ id: `i${i + 1}`, position: r.position })),
      insertReferences: async (rows) => {
        refs.push(...rows);
      },
      advanceFormat: async () => {},
    };
    const row: ProfileRow = {
      brand_id: 'b1',
      user_id: 'u1',
      display_name: 'Test',
      niche: 'Fitness',
      audience_description: 'Berufstätige',
      audience_age_min: null,
      audience_age_max: null,
      audience_interests: [],
      audience_pain_points: [],
      tone: null,
      platforms: ['instagram'],
      language: 'de',
      onboarding_completed_at: '2026-12-16',
    };
    await generateForUser(
      {
        repo,
        generator: new DemoIdeaGenerator(),
        viral: { findForNiche: async () => sources },
        media: { save: async (path) => `https://store/${path}` },
        copyReels: true,
        fetchImpl: async () =>
          new Response(new TextEncoder().encode('....hdlr........soun'), { headers: { 'content-type': 'video/mp4' } }),
      },
      row,
      '2026-12-16',
    );
    expect(refs).toHaveLength(3);
    expect(refs.every((r) => r.is_source)).toBe(true);
    expect(refs.find((r) => r.idea_id === 'i2')).toMatchObject({
      url: 'https://www.instagram.com/reel/B1xxxx/',
      view_count: 300000,
      share_count: 30,
      video_url: 'https://store/b1/2026-12-16-2.mp4',
    });
    expect(refs.find((r) => r.idea_id === 'i1')?.video_url).toBeNull();
    const prompt = buildIdeaPrompt(
      {
        displayName: null,
        niche: 'Fitness',
        audienceDescription: 'x',
        ageMin: null,
        ageMax: null,
        interests: [],
        painPoints: [],
        tone: null,
        platforms: ['instagram'],
        language: 'de',
      },
      '2026-12-16',
      sources,
    );
    expect(prompt).toContain('Idee 1 basiert auf Vorlage 1');
    expect(prompt).toContain('400000 Aufrufe');
    expect(prompt).toContain('Transkript: Stimmt das wirklich?');
  });
});
