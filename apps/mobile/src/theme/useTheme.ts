import { palette, type Palette } from './colors';
import { radius, spacing } from './tokens';

export type Theme = { colors: Palette; spacing: typeof spacing; radius: typeof radius };

/** MaxPost AI nutzt immer das dunkle Design (D-030, D-056). */
const theme: Theme = { colors: palette, spacing, radius };

export function useTheme(): Theme {
  return theme;
}
