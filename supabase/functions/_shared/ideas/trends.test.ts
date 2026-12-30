import { describe, expect, it } from 'vitest';

import { toReference } from './apifySource.ts';
import {
  addTranscripts,
  attachExamples,
  attachTrends,
  LOOPS_PER_DAY,
  researchTrends,
  trendReference,
  TRENDS_PER_DAY,
  type TrendRepository,
  type TrendRow,
} from './trendResearch.ts';
import { rotateCreators, trendTags } from './trendTags.ts';

const reel = (n: number) => ({
  url: `https://www.instagram.com/reel/CODE${n}x/`,
  ownerUsername: `creator${n}`,
  caption: `Idee ${n} #KITools #Coding`,
  videoPlayCount: 100_000 * (n + 1),
  likesCount: 10_000 + n,
  videoUrl: `https://cdn.ig/${n}.mp4`,
  displayUrl: `https://cdn.ig/${n}.jpg`,
  videoDuration: 21.4,
  timestamp: new Date().toISOString(),
  musicInfo: { song_name: 'Song', artist_name: 'Band' },
});

function fakeRepo(claim: Awaited<ReturnType<TrendRepository['claim']>> = 'claimed', known: string[] = []) {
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
    known: async () => new Set(known),
    save: async (rows) => void log.saved.push(...rows),
  };
  return { repo, log };
}
const input = { userId: 'u', brandId: 'b', date: '2026-12-27', tags: ['ki'], creators: [] };
/** Kleinste „MP4-Datei“, in der die Prüfung eine Tonspur findet. */
const MP4 = new TextEncoder().encode('....hdlr........soun');
const media = { save: async (path: string) => `https://store/${path}` };
const web = (items: unknown[]) => async (url: string) =>
  url.startsWith('https://api.apify.com')
    ? Response.json(items)
    : new Response(MP4, {
        headers: { 'content-type': url.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg' },
      });

describe('Trend-Suche', () => {
  it('zeigt bei Gratis nur so viele Beispiele, wie erlaubt sind', async () => {
    const { repo, log } = fakeRepo();
    repo.resultLimit = async () => 8;
    await researchTrends(
      { token: 't', repo, media, fetchImpl: web(Array.from({ length: 15 }, (_, i) => reel(i))) },
      input,
    );
    expect(log.saved).toHaveLength(8);
  });

  it('speichert die besten Reels, spiegelt nur wenige Videos und bucht echte Kosten', async () => {
    const { repo, log } = fakeRepo();
    const r = await researchTrends(
      {
        token: 't',
        repo,
        media,
        fetchImpl: web(Array.from({ length: 15 }, (_, i) => reel(i))),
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
      transcript: null,
    });
    expect(log.reserved).toBe(0.22);
    expect(log.finished).toEqual([{ status: 'done', tags: ['ki'], items: 15, costUsd: 0.0405, reserveUsd: 0.22 }]);
  });

  it('trägt gesprochenen Text erst nach dem Speichern nach und hört bei Überlastung auf', async () => {
    const { repo, log } = fakeRepo();
    const fetchImpl = web(Array.from({ length: 4 }, (_, i) => reel(i)));
    const { rows } = await researchTrends({ token: 't', repo, media, fetchImpl }, input);
    expect(log.saved).toHaveLength(4);
    const texts: string[] = [];
    let calls = 0;
    const added = await addTranscripts(rows, {
      transcribe: async () => {
        if (++calls === 2) throw new Error('Gemini HTTP 503');
        return 'Hallo';
      },
      save: async (url, text) => void texts.push(`${url} ${text}`),
    });
    expect(added).toBe(1);
    expect(texts).toEqual([`${rows[0]?.url} Hallo`]);
    expect(calls).toBe(2);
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
    expect(bad.log.released).toBe(0.22);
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
    expect(trendReference(top)).toMatchObject({ mirrored: true, videoUrl: top.video_url, views: 400_000 });
  });

  it('lädt Video, Bild und Aufrufe nach, wenn die Suche sie weglässt', async () => {
    const bare = (n: number, likesCount: number) => ({
      url: `https://www.instagram.com/p/CODE${n}x/`,
      ownerUsername: `creator${n}`,
      likesCount,
      commentsCount: 5,
    });
    const asked: { username: string[] }[] = [];
    const fetchImpl = async (url: string, init?: RequestInit) => {
      if (url.includes('search-scraper')) return Response.json([bare(1, 12_000), bare(2, 31_000), bare(3, 4_800)]);
      if (!url.includes('reel-scraper')) return web([])(url);
      asked.push(JSON.parse(String(init?.body)));
      return Response.json([{ ...reel(2), likesCount: -1 }]);
    };
    const { repo, log } = fakeRepo();
    await researchTrends({ token: 't', repo, media, fetchImpl }, input);
    expect(asked[0]!.username.sort()).toEqual([
      'https://www.instagram.com/reel/CODE1x/',
      'https://www.instagram.com/reel/CODE2x/',
    ]);
    // 4.800 Likes beweisen noch kein Format; das Reel ohne Details bleibt mit Link und Likes erhalten
    expect(log.saved.map((r) => r.creator_handle).sort()).toEqual(['creator1', 'creator2']);
    expect(log.saved.find((r) => r.creator_handle === 'creator2')).toMatchObject({
      url: 'https://www.instagram.com/p/CODE2x/',
      view_count: 300_000,
      like_count: 31_000,
      video_url: expect.stringContaining('.mp4'),
      thumbnail_url: expect.stringContaining('.jpg'),
    });
    expect(log.finished[0]).toMatchObject({ status: 'done', items: 4 });
    // Auch ohne eigene Kopie bekommt die Idee ein Reel, das in der App abspielbar ist
    const refs = attachTrends(
      'u',
      [1, 2, 3].map((i) => ({ id: `i${i}`, idea_references: [] })),
      log.saved,
    );
    expect(refs.map((r) => r.video_url !== null)).toEqual([true, false]);
    const again = refs.map((r) => ({
      id: r.idea_id,
      idea_references: [{ url: r.url, video_url: r.video_url ?? null }],
    }));
    expect(attachTrends('u', again, log.saved)).toEqual([]);
  });

  it('behält die Treffer, wenn die Details scheitern', async () => {
    const { repo, log } = fakeRepo();
    const fetchImpl = async (url: string) =>
      url.includes('search-scraper')
        ? Response.json([{ ...reel(4), videoUrl: undefined }])
        : url.includes('apify.com')
          ? new Response('', { status: 500 })
          : web([])(url);
    const r = await researchTrends({ token: 't', repo, media, fetchImpl }, input);
    expect(r.status).toBe('done');
    expect(log.saved[0]).toMatchObject({ video_url: null, thumbnail_url: expect.any(String) });
    expect(log.finished[0]).toMatchObject({ items: 2, costUsd: 0.0054 });
  });

  it('zeigt Neues zuerst und wiederholt frühere Hits nur, wenn sonst Vorlagen fehlen', async () => {
    const all = [1, 2, 3, 4, 5].map(reel);
    const run = async (known: number[]) => {
      const { repo, log } = fakeRepo(
        'claimed',
        known.map((n) => reel(n).url),
      );
      await researchTrends({ token: 't', repo, media, fetchImpl: web(all) }, input);
      return log.saved.map((r) => r.creator_handle);
    };
    expect(await run([5, 4])).toEqual(['creator3', 'creator2', 'creator1']);
    expect(await run([5, 4, 3, 2])).toEqual(['creator5', 'creator4', 'creator1']);
  });

  it('nennt Originalton nicht als Sound', () => {
    expect(toReference({ ...reel(1), musicInfo: { song_name: 'Original audio' } })?.sound).toBeNull();
  });
});

describe('trendTags', () => {
  it('nimmt eigene Begriffe, sonst passende zum zuerst genannten Thema', () => {
    expect(trendTags({ trend_tags: ['#KI Tools', 'ki tools', ''], niche: 'x' })).toEqual(['ki tools']);
    expect(trendTags({ niche: 'AI für Devs und Founder', language: 'en' })).toEqual([
      'ai tools',
      'vibe coding',
      'software engineer',
    ]);
    expect(trendTags({ niche: 'Fitness für Berufstätige', language: 'de' })).toContain('home workout');
    expect(trendTags({ niche: 'Imkerei und Honig mit Leuten' })).toEqual(['imkerei', 'honig', 'leuten']);
    expect(trendTags({ niche: '' })).toEqual([]);
    // Am nächsten Tag kommen andere Begriffe dran
    const day = (d: string) => trendTags({ niche: 'AI', language: 'en' }, d);
    expect(day('2026-12-27').some((t) => day('2026-12-28').includes(t))).toBe(false);
  });
});

describe('attachExamples', () => {
  it('ergänzt nur Ideen ohne Beispiel der Plattform, nie als Vorlage', () => {
    const short = (n: number) => ({
      url: `https://youtube.com/shorts/${n}`,
      platform: 'youtube' as const,
      creatorHandle: null,
      notes: null,
    });
    const rows = attachExamples(
      'u',
      [
        { id: 'a', idea_references: [{ platform: 'youtube' }] },
        { id: 'b', idea_references: [{ platform: 'instagram' }] },
        { id: 'c', idea_references: [] },
      ],
      [short(1), short(2)],
      'youtube',
    );
    expect(rows.map((r) => [r.idea_id, r.url, r.is_source])).toEqual([
      ['b', 'https://youtube.com/shorts/1', false],
      ['c', 'https://youtube.com/shorts/2', false],
    ]);
  });
});

describe('Vorbild-Creator und Themen', () => {
  it('wechselt bei mehr Vorbildern als pro Lauf täglich durch', () => {
    const all = ['a', 'b', 'c', 'd', 'e'];
    const seen = new Set([...rotateCreators(all, '2026-12-30', 4), ...rotateCreators(all, '2026-12-31', 4)]);
    expect([...seen].sort()).toEqual(all);
    expect(rotateCreators(['a'], '2026-12-30', 4)).toEqual(['a']);
  });

  it('sucht bei Preis-Nischen nach Geldthemen statt nach Füllwörtern', () => {
    const tags = trendTags({ niche: 'Why things cost what they cost', language: 'en' });
    expect(tags).not.toContain('things');
    expect(tags).toContain('personal finance');
  });
});
