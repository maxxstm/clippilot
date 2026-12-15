import { describe, expect, it, vi } from 'vitest';

import { buildPlatformLinks, openPlatformLink } from './deepLinks';

describe('buildPlatformLinks', () => {
  it('Instagram Reel, Tag und Profil', () => {
    expect(buildPlatformLinks('https://www.instagram.com/reel/C1abc-2/', 'instagram').appUrl).toBe(
      'instagram://media?id=C1abc-2',
    );
    expect(buildPlatformLinks('https://www.instagram.com/explore/tags/fitness/', 'instagram').appUrl).toBe(
      'instagram://tag?name=fitness',
    );
    expect(buildPlatformLinks('https://www.instagram.com/some.creator/', 'instagram').appUrl).toBe(
      'instagram://user?username=some.creator',
    );
  });

  it('YouTube Shorts, watch und youtu.be', () => {
    expect(buildPlatformLinks('https://www.youtube.com/shorts/abc123', 'youtube').appUrl).toBe('vnd.youtube://abc123');
    expect(buildPlatformLinks('https://www.youtube.com/watch?v=xyz', 'youtube').appUrl).toBe('vnd.youtube://xyz');
    expect(buildPlatformLinks('https://youtu.be/xyz', 'youtube').appUrl).toBe('vnd.youtube://xyz');
    expect(buildPlatformLinks('https://www.youtube.com/hashtag/shorts', 'youtube').appUrl).toBeNull();
  });

  it('TikTok und ungültige Links nutzen den Web-Link', () => {
    expect(buildPlatformLinks('https://www.tiktok.com/@a/video/1', 'tiktok')).toEqual({
      appUrl: null,
      webUrl: 'https://www.tiktok.com/@a/video/1',
    });
    expect(buildPlatformLinks('kaputt', 'instagram')).toEqual({ appUrl: null, webUrl: 'kaputt' });
    expect(buildPlatformLinks('http://insecure.example', 'instagram').appUrl).toBeNull();
  });
});

describe('openPlatformLink', () => {
  const url = 'https://www.instagram.com/reel/abc/';

  it('öffnet die App, wenn installiert', async () => {
    const openURL = vi.fn(async () => true);
    const r = await openPlatformLink(url, 'instagram', {
      os: 'ios',
      canOpenURL: async () => true,
      openURL,
      openWeb: vi.fn(),
    });
    expect(r).toBe('app');
    expect(openURL).toHaveBeenCalledWith('instagram://media?id=abc');
  });

  it('fällt auf Web zurück, wenn die App fehlt', async () => {
    const openURL = vi.fn(async () => true);
    const r = await openPlatformLink(url, 'instagram', {
      os: 'android',
      canOpenURL: async () => false,
      openURL,
      openWeb: vi.fn(),
    });
    expect(r).toBe('web');
    expect(openURL).toHaveBeenCalledWith(url);
  });

  it('auf dem Web immer neuer Tab', async () => {
    const openWeb = vi.fn();
    expect(
      await openPlatformLink(url, 'instagram', { os: 'web', canOpenURL: async () => true, openURL: vi.fn(), openWeb }),
    ).toBe('web');
    expect(openWeb).toHaveBeenCalledWith(url);
  });
});
