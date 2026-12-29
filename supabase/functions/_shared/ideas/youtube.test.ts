import { describe, expect, it, vi } from 'vitest';

import type { ViralSource } from './types.ts';
import { PreferredViralSource } from './viralSource.ts';
import { CombinedViralSource, searchTerm, YouTubeShortsViralSource } from './youtubeViralSource.ts';

describe('YouTubeShortsViralSource', () => {
  it('sucht meistgesehene Shorts der letzten 30 Tage und baut Shorts-Links', async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'abc' }, snippet: { title: 'Workout in 5 Min', channelTitle: 'FitKanal' } },
              { id: {}, snippet: { title: 'kein Video' } },
            ],
          }),
        ),
    );
    const src = new YouTubeShortsViralSource('key', fetchImpl, () => new Date('2026-12-15T00:00:00Z'));
    const refs = await src.findForNiche('Fitness', [], 2);
    expect(refs).toEqual([
      {
        url: 'https://www.youtube.com/shorts/abc',
        platform: 'youtube',
        creatorHandle: 'FitKanal',
        notes: 'Aktuell viral: „Workout in 5 Min“',
      },
    ]);
    const url = new URL((fetchImpl.mock.calls[0] as unknown as [string])[0]);
    expect(url.searchParams.get('order')).toBe('viewCount');
    expect(url.searchParams.get('videoDuration')).toBe('short');
    expect(url.searchParams.get('publishedAfter')).toBe('2026-11-15T00:00:00.000Z');
  });

  it('wirft bei Kontingent-Fehler', async () => {
    const src = new YouTubeShortsViralSource('key', async () => new Response('quota', { status: 403 }));
    await expect(src.findForNiche('x', [], 1)).rejects.toThrow('403');
  });
});

describe('CombinedViralSource', () => {
  const ref = (url: string) => ({ url, platform: 'youtube' as const, creatorHandle: null, notes: null });
  const fixed = (urls: string[]): ViralSource => ({ findForNiche: async (_n, _p, l) => urls.slice(0, l).map(ref) });

  it('füllt nach max. Anzahl aus der nächsten Quelle auf, ohne Duplikate', async () => {
    const combined = new CombinedViralSource([
      { source: fixed(['https://y/1', 'https://y/2', 'https://y/3']), max: 2 },
      { source: fixed(['https://y/1', 'https://t/1', 'https://t/2']), max: 3 },
    ]);
    expect((await combined.findForNiche('n', [], 3)).map((r) => r.url)).toEqual([
      'https://y/1',
      'https://y/2',
      'https://t/1',
    ]);
  });

  it('überspringt fehlerhafte Quellen', async () => {
    const onError = vi.fn();
    const broken: ViralSource = { findForNiche: async () => Promise.reject(new Error('down')) };
    const combined = new CombinedViralSource(
      [
        { source: broken, max: 2 },
        { source: fixed(['https://t/1']), max: 3 },
      ],
      onError,
    );
    expect((await combined.findForNiche('n', [], 3)).map((r) => r.url)).toEqual(['https://t/1']);
    expect(onError).toHaveBeenCalled();
  });
});

describe('searchTerm', () => {
  it('sucht bei langen Nischen nur mit dem ersten Satz', () => {
    expect(searchTerm('AI für Developer und Student-Founder. Ich zeige meine Journey als Student.')).toBe(
      'AI für Developer und Student-Founder',
    );
    expect(searchTerm('Fitness')).toBe('Fitness');
    expect(searchTerm('wort '.repeat(40)).length).toBeLessThanOrEqual(60);
  });
});

describe('PreferredViralSource', () => {
  const ref = (platform: 'instagram' | 'youtube') => ({
    url: `https://x/${platform}`,
    platform,
    creatorHandle: null,
    notes: null,
  });
  const source = (...refs: ReturnType<typeof ref>[]): ViralSource => ({ findForNiche: async () => refs });

  it('liefert nur die gewählte Plattform und fällt sonst auf die übliche Mischung zurück', async () => {
    const usual = source(ref('instagram'));
    const both = new PreferredViralSource(source(ref('instagram'), ref('youtube')), 'youtube', usual);
    expect((await both.findForNiche('x', [], 3)).map((r) => r.platform)).toEqual(['youtube']);
    const none = new PreferredViralSource(source(ref('instagram')), 'youtube', usual);
    expect((await none.findForNiche('x', [], 3)).map((r) => r.platform)).toEqual(['instagram']);
  });
});
