import { describe, expect, it } from 'vitest';

import { toReference } from './apifySource.ts';
import { MAX_VIDEO_BYTES, mirrorReelMedia, type MediaStore } from './reelMedia.ts';

const store = () => {
  const saved: string[] = [];
  const s: MediaStore = {
    async save(path) {
      saved.push(path);
      return `https://cdn.test/reel-media/${path}`;
    },
  };
  return { s, saved };
};

const fakeFetch =
  (map: Record<string, { type: string; size: number; status?: number; silent?: boolean }>) => async (url: string) => {
    const f = map[url];
    if (!f) return new Response('nope', { status: 404 });
    return new Response(new TextEncoder().encode(f.silent ? '....hdlr........vide' : '....hdlr........soun'), {
      status: f.status ?? 200,
      headers: { 'content-type': f.type, 'content-length': String(f.size) },
    });
  };

describe('Reel-Medien spiegeln', () => {
  it('Apify liefert Video- und Vorschaubild-Link', () => {
    const r = toReference({
      url: 'https://www.instagram.com/reel/ABCDE1/',
      videoUrl: 'https://scontent.cdninstagram.com/v.mp4',
      displayUrl: 'https://scontent.cdninstagram.com/t.jpg',
    });
    expect(r).toMatchObject({
      videoUrl: 'https://scontent.cdninstagram.com/v.mp4',
      thumbnailUrl: 'https://scontent.cdninstagram.com/t.jpg',
    });
  });

  it('kopiert Video und Bild in den eigenen Speicher', async () => {
    const { s, saved } = store();
    const out = await mirrorReelMedia(
      {
        url: 'u',
        platform: 'instagram',
        creatorHandle: null,
        notes: null,
        videoUrl: 'https://v/1',
        thumbnailUrl: 'https://t/1',
      },
      'brand/2026-12-16-1',
      s,
      fakeFetch({ 'https://v/1': { type: 'video/mp4', size: 1000 }, 'https://t/1': { type: 'image/jpeg', size: 100 } }),
    );
    expect(saved).toEqual(['brand/2026-12-16-1.jpg', 'brand/2026-12-16-1.mp4']);
    expect(out.videoUrl).toBe('https://cdn.test/reel-media/brand/2026-12-16-1.mp4');
  });

  it('lässt Reels ohne Tonspur weg, Stock-Loops dürfen stumm sein', async () => {
    const { s, saved } = store();
    const ref = {
      url: 'u',
      platform: 'instagram' as const,
      creatorHandle: null,
      notes: null,
      videoUrl: 'https://v/3',
      thumbnailUrl: 'https://t/3',
    };
    const files = fakeFetch({
      'https://v/3': { type: 'video/mp4', size: 1000, silent: true },
      'https://t/3': { type: 'image/jpeg', size: 100 },
    });
    expect((await mirrorReelMedia(ref, 'k', s, files)).videoUrl).toBeNull();
    expect(saved).toEqual(['k.jpg']);
    expect((await mirrorReelMedia(ref, 'k', s, files, undefined, true)).videoUrl).not.toBeNull();
  });

  it('überspringt zu große, falsche oder fehlende Dateien ohne Fehler', async () => {
    const { s, saved } = store();
    const out = await mirrorReelMedia(
      {
        url: 'u',
        platform: 'instagram',
        creatorHandle: null,
        notes: null,
        videoUrl: 'https://v/2',
        thumbnailUrl: 'https://t/2',
      },
      'k',
      s,
      fakeFetch({
        'https://v/2': { type: 'video/mp4', size: MAX_VIDEO_BYTES + 1 },
        'https://t/2': { type: 'text/html', size: 10 },
      }),
    );
    expect(out).toEqual({ videoUrl: null, thumbnailUrl: null });
    expect(saved).toEqual([]);
  });
});
