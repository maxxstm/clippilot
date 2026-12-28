import { describe, expect, it } from 'vitest';

import { FallbackVisualSource, OpenverseVisualSource, PexelsVisualSource } from './nicheVisual.ts';
import { fillMissingCovers, findCover } from './pipeline.ts';
import { visualQueries } from './visualQueries.ts';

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
    expect(await src.find('office stretching')).toEqual([
      { videoUrl: 'https://v/540.mp4', imageUrl: 'https://images.pexels.com/1.jpg', credit: 'Video: Ana / Pexels' },
    ]);
  });

  it('Openverse: nur gemeinfreie Fotos, verkleinerte Fassung', async () => {
    let asked = '';
    const src = new OpenverseVisualSource(async (url) => {
      asked = url;
      return new Response(
        JSON.stringify({
          results: [
            { url: 'https://o/gross.jpg', thumbnail: 'https://o/thumb/', creator: 'Ben', license: 'cc0' },
            { url: 'http://unsicher/a.jpg', creator: 'X', license: 'pdm' },
          ],
        }),
      );
    });
    expect(await src.find('meal prep')).toEqual([
      { videoUrl: null, imageUrl: 'https://o/thumb/', credit: 'Foto: Ben (CC0)' },
    ]);
    expect(asked).toContain('license=cc0,pdm');
  });

  it('lange deutsche Nischen werden zu kurzen, je Karte verschiedenen Suchbegriffen', () => {
    const niche = 'AI für Developer und Student-Founder: Value, Founder Journey mit allen Fails, Vlogs und Hacks';
    const cards = [0, 1, 2].map((position) => visualQueries({ niche, date: '2026-12-27', position }));
    expect(cards.flat().every((q) => /^[a-z ]{3,40}$/.test(q))).toBe(true);
    expect(new Set(cards.flat()).size).toBe(6);
    expect(visualQueries({ visualQuery: 'robot arm', niche, date: '2026-12-27', position: 0 })[0]).toBe('robot arm');
    expect(visualQueries({ niche: 'Modellbahn', date: '2026-12-27', position: 0 })).toHaveLength(2);
  });

  it('überspringt schon benutzte und nicht ladbare Motive', async () => {
    const visual = (n: number) => ({ videoUrl: null, imageUrl: `https://i/${n}.jpg`, credit: `Foto ${n}` });
    const deps = {
      visuals: { find: async (q: string) => (q === 'leer' ? [] : [visual(1), visual(2), visual(3)]) },
      media: { save: async (path: string) => `https://store/${path}` },
      fetchImpl: async (url: string) =>
        url.endsWith('2.jpg')
          ? new Response('', { status: 404 })
          : new Response(new Uint8Array(4), { headers: { 'content-type': 'image/jpeg' } }),
    };
    const used = new Set<string>();
    expect((await findCover(deps, ['leer', 'q'], 'a', used))?.credit).toBe('Foto 1');
    expect((await findCover(deps, ['q'], 'b', used))?.credit).toBe('Foto 3');
    expect(await findCover(deps, ['q'], 'c', used)).toBeNull();
  });

  it('fällt bei Fehlern auf die nächste Quelle zurück', async () => {
    const errors: unknown[] = [];
    const src = new FallbackVisualSource(
      [
        new PexelsVisualSource('k', jsonFetch({}, 500)),
        { find: async () => [{ videoUrl: null, imageUrl: 'https://i', credit: 'x' }] },
      ],
      (e) => errors.push(e),
    );
    expect((await src.find('q'))[0]?.imageUrl).toBe('https://i');
    expect(errors).toHaveLength(1);
  });

  it('spiegelt das Bild und rüstet fehlende Kacheln nach', async () => {
    const saved: string[] = [];
    const deps = {
      visuals: { find: async () => [{ videoUrl: null, imageUrl: 'https://i/1.jpg', credit: 'Foto: X (CC0)' }] },
      media: {
        save: async (path: string) => {
          saved.push(path);
          return `https://store/${path}`;
        },
      },
      fetchImpl: async () => new Response(new Uint8Array(4), { headers: { 'content-type': 'image/jpeg' } }),
    };
    expect(await findCover(deps, ['q'], 'b/2026-12-16-1-cover')).toEqual({
      videoUrl: null,
      imageUrl: 'https://store/b/2026-12-16-1-cover.jpg',
      credit: 'Foto: X (CC0)',
    });
    const set: string[] = [];
    const n = await fillMissingCovers(
      { ...deps, setCover: async (id) => void set.push(id) },
      [{ id: 'i1', brand_id: 'b', idea_date: '2026-12-16', position: 2, visual_query: null }],
      'Fitness',
    );
    expect(n).toBe(1);
    expect(set).toEqual(['i1']);
    expect(await findCover({}, ['q'], 'k')).toBeNull();
    // Speicher ohne https (lokaler Stack): kein Bild statt einer Adresse, die die Datenbank ablehnt
    const insecure = { ...deps, media: { save: async (path: string) => `http://kong:8000/${path}` } };
    expect(await findCover(insecure, ['q'], 'k')).toBeNull();
  });
});
