import { describe, expect, it } from 'vitest';

import { lights, palette, primaryGradient, type Palette } from './colors';
import { contrastRatio } from './contrast';

const surfaces = ['background', 'surface', 'surfaceRaised'] as const;
const pairs: [keyof Palette, keyof Palette][] = [
  ...(['text', 'textMuted', 'primary', 'danger', 'success', 'info'] as const).flatMap((fg) =>
    surfaces.map((bg): [keyof Palette, keyof Palette] => [fg, bg]),
  ),
  ['onPrimary', 'primary'],
  ['text', 'primarySoft'],
  ['textMuted', 'primarySoft'],
  ['primary', 'primarySoft'],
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

  it.each(primaryGradient)('Knopfschrift auf Verlauf %s', (stop) => {
    expect(contrastRatio(palette.onPrimary, stop)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(lights.map((l, i) => [i + 1, l] as const))('Tageslicht %s: Schrift und Akzent auf der Karte', (_n, light) => {
    // Der hellste Ton liegt oben, dort steht nur helle Schrift; der Akzent steht auf der dunkleren Hälfte
    expect(contrastRatio(palette.text, light.scene[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, light.scene[1])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, palette.surface)).toBeGreaterThanOrEqual(4.5);
  });
});
