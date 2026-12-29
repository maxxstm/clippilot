import { describe, expect, it } from 'vitest';

import * as reelModule from './reel';
import { instagramEmbedUrl, kpis, platformRefs, playableRef, profileUrl, sourceVideo, youtubeEmbedUrl } from './reel';

describe('Quell-Video der Idee', () => {
  it('baut Embed-URLs für Instagram und YouTube', () => {
    expect(instagramEmbedUrl('https://www.instagram.com/reel/C9abc_12-x/?igsh=1')).toBe(
      'https://www.instagram.com/reel/C9abc_12-x/embed/',
    );
    expect(instagramEmbedUrl('https://www.instagram.com/someone/p/Cxyz789/')).toBe(
      'https://www.instagram.com/p/Cxyz789/embed/',
    );
    expect(instagramEmbedUrl('https://www.instagram.com/explore/tags/fitness/')).toBeNull();
    expect(instagramEmbedUrl('https://evil.example/instagram.com/reel/C9abc123/')).toBeNull();
    expect(youtubeEmbedUrl('https://www.youtube.com/shorts/abcDEF123')).toContain('embed/abcDEF123?autoplay=1&mute=1');
    expect(youtubeEmbedUrl('https://www.youtube.com/results?search_query=x')).toBeNull();
  });

  it('bevorzugt das Quell-Video vor anderen Beispielen', () => {
    const refs = [
      { url: 'https://www.instagram.com/reel/OTHER1/', platform: 'instagram', is_source: false },
      { url: 'https://www.instagram.com/reel/SOURCE1/', platform: 'instagram', is_source: true },
    ];
    expect(sourceVideo(refs)?.embed).toBe('https://www.instagram.com/reel/SOURCE1/embed/');
    expect(sourceVideo([{ url: 'https://www.tiktok.com/tag/x', platform: 'tiktok' }])).toBeNull();
  });

  it('zeigt Kennzahlen kompakt', () => {
    expect(
      kpis({
        url: '',
        platform: 'instagram',
        view_count: 2400000,
        like_count: 120000,
        comment_count: 950,
        share_count: null,
      }).map((k) => [k.key, k.value.replace(/[\u00a0\u202f]/g, ' ')]),
    ).toEqual([
      ['views', '2,4 Mio.'],
      ['likes', '120.000'],
      ['comments', '950'],
    ]);
  });
});

describe('Reel in der App ansehen', () => {
  const ref = { url: 'https://www.instagram.com/p/DhCUE7aINcD/', platform: 'instagram' };
  it('findet ein abspielbares Reel, auch ohne eigene Kopie', () => {
    expect(playableRef([{ url: 'https://www.instagram.com/explore/tags/x/', platform: 'instagram' }])).toBeUndefined();
    expect(playableRef([ref])).toBe(ref);
    const own = { url: 'x', platform: 'tiktok', video_url: 'https://x/v.mp4' };
    expect(playableRef([ref, own])).toBe(own);
    expect(playableRef([{ url: 'x', platform: 'tiktok', thumbnail_url: 'https://x/v.jpg' }, ref])).toBe(ref);
  });
  it('verlinkt das Profil nur mit gültigem Namen', () => {
    expect(profileUrl({ platform: 'instagram', creator_handle: '@heidii.mp4' })).toBe(
      'https://www.instagram.com/heidii.mp4/',
    );
    expect(profileUrl({ platform: 'instagram', creator_handle: 'a/../b' })).toBeNull();
    expect(profileUrl({ platform: 'instagram', creator_handle: null })).toBeNull();
  });
});

describe('sourceMedia', () => {
  it('nimmt Video und Vorschaubild der Vorlage', () => {
    const { sourceMedia } = reelModule;
    expect(
      sourceMedia([
        { url: 'a', platform: 'instagram', video_url: 'https://x/v.mp4' },
        {
          url: 'b',
          platform: 'instagram',
          is_source: true,
          video_url: 'https://x/s.mp4',
          thumbnail_url: 'https://x/s.jpg',
        },
      ]),
    ).toEqual({ video: 'https://x/s.mp4', poster: 'https://x/s.jpg' });
    // Nachträglich ergänzter Loop: läuft, solange keine echte Vorlage da ist (D-061)
    expect(sourceMedia([{ url: 'c', platform: 'instagram', video_url: 'https://x/c.mp4' }])?.video).toBe(
      'https://x/c.mp4',
    );
    expect(sourceMedia([{ url: 'b', platform: 'instagram', is_source: true }])).toBeNull();
  });
});

describe('Bevorzugte Plattform', () => {
  const insta = { url: 'https://www.instagram.com/reel/C9abc123/', platform: 'instagram' };
  const short = { url: 'https://www.youtube.com/shorts/abcDEF12345', platform: 'youtube' };
  it('zeigt nur ihre Beispiele, ohne eines gelten alle', () => {
    expect(platformRefs([insta, short], 'youtube')).toEqual([short]);
    expect(platformRefs([insta], 'youtube')).toEqual([insta]);
    expect(platformRefs([insta, short], null)).toEqual([insta, short]);
  });
});
