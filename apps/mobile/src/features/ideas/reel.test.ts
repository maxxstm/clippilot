import { describe, expect, it } from 'vitest';

import { firstReel, instagramEmbedUrl } from './reel';

describe('instagramEmbedUrl', () => {
  it('baut die Embed-URL für Reels und Posts', () => {
    expect(instagramEmbedUrl('https://www.instagram.com/reel/C9abc_12-x/?igsh=1')).toBe(
      'https://www.instagram.com/reel/C9abc_12-x/embed/',
    );
    expect(instagramEmbedUrl('https://instagram.com/reels/C9abc123/')).toBe(
      'https://www.instagram.com/reel/C9abc123/embed/',
    );
    expect(instagramEmbedUrl('https://www.instagram.com/someone/p/Cxyz789/')).toBe(
      'https://www.instagram.com/p/Cxyz789/embed/',
    );
  });
  it('ignoriert Hashtag-Seiten und fremde Seiten', () => {
    expect(instagramEmbedUrl('https://www.instagram.com/explore/tags/fitness/')).toBeNull();
    expect(instagramEmbedUrl('https://evil.example/instagram.com/reel/C9abc123/')).toBeNull();
  });
  it('nimmt das erste Instagram-Reel aus den Referenzen', () => {
    expect(
      firstReel([
        { url: 'https://www.youtube.com/shorts/abc', platform: 'youtube' },
        { url: 'https://www.instagram.com/reel/C9abc123/', platform: 'instagram' },
      ]),
    ).toBe('https://www.instagram.com/reel/C9abc123/embed/');
    expect(firstReel([])).toBeNull();
  });
});
