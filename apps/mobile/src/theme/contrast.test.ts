import { describe, expect, it } from 'vitest';

import { alertGlass, comic, lights, palette, primaryGradient, type Palette } from './colors';
import { contrastRatio } from './contrast';

const surfaces = ['background', 'surface', 'surfaceRaised'] as const;
const pairs: [keyof Palette, keyof Palette][] = [
  ...(['text', 'textMuted', 'highlight', 'danger', 'success', 'info'] as const).flatMap((fg) =>
    surfaces.map((bg): [keyof Palette, keyof Palette] => [fg, bg]),
  ),
  ['onPrimary', 'primary'],
  ['text', 'primarySoft'],
  ['textMuted', 'primarySoft'],
  ['accent', 'primarySoft'],
  ['highlight', 'primarySoft'],
  ['onField', 'field'],
  ['onFieldMuted', 'field'],
  ['onPrimary', 'primaryMuted'],
  ['text', 'autocut'],
  ['danger', 'dangerSoft'],
  ['text', 'dangerSoft'],
  ['success', 'successSoft'],
  ['info', 'infoSoft'],
  ['text', 'infoSoft'],
];

describe('Farbpalette (WCAG AA ≥ 4.5:1)', () => {
  it.each(pairs)('%s auf %s', (fg, bg) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(4.5);
  });

  // Rahmen und Linien: WCAG 1.4.11 verlangt 3:1
  it.each(surfaces)('Magenta als Rahmen auf %s', (bg) => {
    expect(contrastRatio(palette.primary, palette[bg])).toBeGreaterThanOrEqual(3);
  });

  it.each(primaryGradient)('Knopfschrift auf Verlauf %s', (stop) => {
    expect(contrastRatio(palette.onPrimary, stop)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['#000000', '#FFFFFF'])('Dringender Hinweis, durchscheinend über %s', (behind) => {
    const mix = [1, 3, 5].map((i) => {
      const [top, back] = [alertGlass.base, behind].map((c) => parseInt(c.slice(i, i + 2), 16)) as [number, number];
      return Math.round(top * alertGlass.alpha + back * (1 - alertGlass.alpha))
        .toString(16)
        .padStart(2, '0');
    });
    expect(contrastRatio(palette.onPrimary, `#${mix.join('')}`)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['paper', 'gold'] as const)('Tusche auf %s', (bg) => {
    expect(contrastRatio(comic.ink, comic[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(lights.map((l, i) => [i + 1, l] as const))('Licht %s: Schrift und Akzent auf der Karte', (_n, light) => {
    expect(contrastRatio(palette.text, light.scene[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, light.scene[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, light.scene[1])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, palette.surface)).toBeGreaterThanOrEqual(4.5);
  });
});
