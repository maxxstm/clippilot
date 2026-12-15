import { describe, expect, it } from 'vitest';

import { darkPalette, lightPalette, type Palette } from './colors';
import { contrastRatio } from './contrast';

const pairs: [keyof Palette, keyof Palette][] = [
  ['text', 'background'],
  ['text', 'surface'],
  ['textMuted', 'background'],
  ['textMuted', 'surface'],
  ['onPrimary', 'primary'],
  ['primary', 'surface'],
  ['danger', 'surface'],
  ['success', 'surface'],
];

describe.each([
  ['hell', lightPalette],
  ['dunkel', darkPalette],
])('Palette %s', (_name, palette) => {
  it.each(pairs)('%s auf %s erfüllt WCAG AA (≥ 4.5:1)', (fg, bg) => {
    expect(contrastRatio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(4.5);
  });
});
