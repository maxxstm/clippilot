import { describe, expect, it } from 'vitest';

import { ApifyReelSource, apifyTarget, pickViral, toReference } from './apifySource.ts';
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

  it('macht aus Profil- und Reel-Links Actor-Eingaben', () => {
    expect(apifyTarget('https://www.instagram.com/anna.fit/')).toBe('anna.fit');
    expect(apifyTarget('https://www.instagram.com/reel/C9abc123/?igsh=x')).toBe(
      'https://www.instagram.com/reel/C9abc123',
    );
    expect(apifyTarget('https://www.instagram.com/explore/tags/fitness/')).toBeNull();
  });

  it('ruft den Actor mit Limit auf und gibt die viralsten zurück', async () => {
    let body: Record<string, unknown> = {};
    let auth = '';
    const fetchImpl = async (_url: string, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      auth = new Headers(init?.headers).get('Authorization') ?? '';
      return new Response(JSON.stringify([reel('anna', 'A1xxxx', 1000), reel('anna', 'A2xxxx', 90000)]));
    };
    const src = new ApifyReelSource('tok', ['a', 'b', 'c', 'd', 'e', 'f', 'g'], fetchImpl);
    const found = await src.findForNiche('Fitness', ['instagram'], 3);
    expect((body.username as string[]).length).toBe(6);
    expect(body.resultsLimit).toBe(5);
    expect(body.includeSharesCount).toBe(true);
    expect(auth).toBe('Bearer tok');
    expect(found[0]?.url).toBe('https://www.instagram.com/reel/A2xxxx/');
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
        fetchImpl: async () => new Response(new Uint8Array(8), { headers: { 'content-type': 'video/mp4' } }),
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
