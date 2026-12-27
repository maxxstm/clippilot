import { describe, expect, it } from 'vitest';

import { lights, palette, paper, primaryGradient, type Palette } from './colors';
import { contrastRatio } from './contrast';

const surfaces = ['background', 'surface', 'surfaceRaised'] as const;
const pairs: [keyof Palette, keyof Palette][] = [
  ...(['text', 'textMuted', 'highlight', 'danger', 'success', 'info'] as const).flatMap((fg) =>
    surfaces.map((bg): [keyof Palette, keyof Palette] => [fg, bg]),
  ),
  ['onPrimary', 'primary'],
  ['onSelected', 'selected'],
  ['selectedIcon', 'selected'],
  ['onControl', 'control'],
  ['onControlMuted', 'control'],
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

  it.each(pairs)('Weiße Flächen: %s auf %s', (fg, bg) => {
    expect(contrastRatio(paper[fg], paper[bg])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(surfaces)('Weiße Flächen: Rahmen auf %s', (bg) => {
    expect(contrastRatio(paper.primary, paper[bg])).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(paper.borderStrong, paper[bg])).toBeGreaterThanOrEqual(3);
  });

  // Rahmen und Linien: WCAG 1.4.11 verlangt 3:1
  it.each(surfaces)('Magenta als Rahmen auf %s', (bg) => {
    expect(contrastRatio(palette.primary, palette[bg])).toBeGreaterThanOrEqual(3);
  });

  it.each(primaryGradient)('Knopfschrift auf Verlauf %s', (stop) => {
    expect(contrastRatio(palette.onPrimary, stop)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(lights.map((l, i) => [i + 1, l] as const))('Licht %s: Schrift und Akzent auf der Karte', (_n, light) => {
    expect(contrastRatio(palette.text, light.scene[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, light.scene[0])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, light.scene[1])).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(light.accent, palette.surface)).toBeGreaterThanOrEqual(4.5);
  });
});
