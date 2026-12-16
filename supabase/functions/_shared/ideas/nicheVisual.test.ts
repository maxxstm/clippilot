import { describe, expect, it } from 'vitest';

import { FallbackVisualSource, OpenverseVisualSource, PexelsVisualSource } from './nicheVisual.ts';
import { fillMissingCovers, findCover } from './pipeline.ts';

const jsonFetch =
  (body: unknown, status = 200) =>
  async () =>
    new Response(JSON.stringify(body), { status });

describe('Ersatz-Bilder zur Nische', () => {
  it('Pexels: kleinste Hochkant-MP4 ab 540 px', async () => {
    const src = new PexelsVisualSource(
      'k',
      jsonFetch({
        videos: [
          {
            image: 'https://images.pexels.com/1.jpg',
            user: { name: 'Ana' },
            video_files: [
              { link: 'https://v/1080.mp4', file_type: 'video/mp4', width: 1080, height: 1920 },
              { link: 'https://v/540.mp4', file_type: 'video/mp4', width: 540, height: 960 },
              { link: 'https://v/quer.mp4', file_type: 'video/mp4', width: 1280, height: 720 },
            ],
          },
        ],
      }),
    );
    expect(await src.find('office stretching')).toEqual({
      videoUrl: 'https://v/540.mp4',
      imageUrl: 'https://images.pexels.com/1.jpg',
      credit: 'Video: Ana / Pexels',
    });
  });

  it('Openverse: Foto mit CC-Namensnennung', async () => {
    const src = new OpenverseVisualSource(
      jsonFetch({
        results: [
          { url: 'https://live.staticflickr.com/a.jpg', creator: 'Ben', license: 'by', license_version: '2.0' },
        ],
      }),
    );
    expect(await src.find('meal prep')).toEqual({
      videoUrl: null,
      imageUrl: 'https://live.staticflickr.com/a.jpg',
      credit: 'Foto: Ben (CC BY 2.0)',
    });
  });

  it('fällt bei Fehlern auf die nächste Quelle zurück', async () => {
    const errors: unknown[] = [];
    const src = new FallbackVisualSource(
      [
        new PexelsVisualSource('k', jsonFetch({}, 500)),
        { find: async () => ({ videoUrl: null, imageUrl: 'https://i', credit: 'x' }) },
      ],
      (e) => errors.push(e),
    );
    expect((await src.find('q'))?.imageUrl).toBe('https://i');
    expect(errors).toHaveLength(1);
  });

  it('spiegelt das Bild und rüstet fehlende Kacheln nach', async () => {
    const saved: string[] = [];
    const deps = {
      visuals: { find: async () => ({ videoUrl: null, imageUrl: 'https://i/1.jpg', credit: 'Foto: X (CC BY)' }) },
      media: {
        save: async (path: string) => {
          saved.push(path);
          return `https://store/${path}`;
        },
      },
      fetchImpl: async () => new Response(new Uint8Array(4), { headers: { 'content-type': 'image/jpeg' } }),
    };
    expect(await findCover(deps, 'q', 'b/2026-12-16-1-cover')).toEqual({
      videoUrl: null,
      imageUrl: 'https://store/b/2026-12-16-1-cover.jpg',
      credit: 'Foto: X (CC BY)',
    });
    const set: string[] = [];
    const n = await fillMissingCovers(
      { ...deps, setCover: async (id) => void set.push(id) },
      [{ id: 'i1', brand_id: 'b', idea_date: '2026-12-16', position: 2, visual_query: null }],
      'Fitness',
    );
    expect(n).toBe(1);
    expect(set).toEqual(['i1']);
    expect(await findCover({}, 'q', 'k')).toBeNull();
  });
});
