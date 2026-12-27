import { describe, expect, it } from 'vitest';

import { embedCover, nextIndex, phoneSize, slidePlace, swipeStep } from './carousel';

describe('Karussell der Tagesideen', () => {
  it('legt die Nachbarn links und rechts neben das Reel im Bild', () => {
    expect([0, 1, 2].map((i) => slidePlace(i, 0, 3))).toEqual([0, 1, -1]);
    expect([0, 1, 2].map((i) => slidePlace(i, 1, 3))).toEqual([-1, 0, 1]);
    expect([0, 1].map((i) => slidePlace(i, 1, 2))).toEqual([1, 0]);
    expect(slidePlace(0, 0, 1)).toBe(0);
  });

  it('läuft in beide Richtungen im Kreis', () => {
    expect(nextIndex(2, 1, 3)).toBe(0);
    expect(nextIndex(0, -1, 3)).toBe(2);
  });

  it('blättert erst nach einem deutlichen Wischen', () => {
    expect(swipeStep(-60)).toBe(1);
    expect(swipeStep(60)).toBe(-1);
    expect(swipeStep(20)).toBeNull();
  });
});

describe('phoneSize', () => {
  it.each([
    [320, 568],
    [360, 640],
    [390, 844],
    [430, 932],
    [1280, 800],
  ])('lässt auf %s × %s Platz für die Pfeile und wächst ohne Text', (width, height) => {
    const withText = phoneSize({ width, height }, true);
    const without = phoneSize({ width, height }, false);
    expect(withText.width + 122).toBeLessThanOrEqual(width);
    expect(without.width).toBeGreaterThanOrEqual(withText.width);
    // Bildfläche genau 9:16, damit Reels ganz zu sehen sind
    for (const s of [withText, without]) expect((s.width - 18) * 16).toBe((s.height - 18) * 9);
  });
});

describe('embedCover', () => {
  const frame = { width: 225, height: 400 };

  it('Instagram: Profilzeile liegt über dem Rahmen, das Bild füllt ihn ganz', () => {
    const c = embedCover('https://www.instagram.com/reel/abc/embed/', frame);
    const scale = Number(/[\d.]+/.exec(c.transform ?? '')?.[0]);
    expect(c.top + 54 * scale).toBeLessThanOrEqual(0);
    expect(c.top + (54 + 425) * scale).toBeGreaterThanOrEqual(frame.height);
    // Das Reel selbst (9:16 in der Fläche 4:5) wird höchstens 1 % beschnitten
    expect((425 * 9 * scale) / 16 / frame.width).toBeLessThan(1.01);
    expect(c.left).toBeLessThanOrEqual(0);
    expect(c.left + c.width * scale).toBeGreaterThanOrEqual(frame.width);
  });

  it('YouTube: das Short füllt die Höhe ohne Balken', () => {
    const c = embedCover('https://www.youtube-nocookie.com/embed/abc', frame);
    expect(c.width).toBeGreaterThanOrEqual((frame.height * 9) / 16);
    expect(c.left * 2 + c.width).toBeCloseTo(frame.width);
  });
});
