import type { Palette } from './colors';
import { usePalette } from './Paper';
import { radius, spacing } from './tokens';

export type Theme = { colors: Palette; spacing: typeof spacing; radius: typeof radius };

/** Dunkle Bühne (D-030, D-056), auf weißen Flächen die Farben für Weiß (D-059). */
export function useTheme(): Theme {
  return { colors: usePalette(), spacing, radius };
}
