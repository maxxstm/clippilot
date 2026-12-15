import { darkPalette, radius, spacing, type Palette } from './colors';

export type Theme = { colors: Palette; spacing: typeof spacing; radius: typeof radius; dark: boolean };

/** ClipPilot nutzt immer das dunkle Design (D-030). lightPalette bleibt für eine spätere Umschaltung erhalten. */
const theme: Theme = { colors: darkPalette, spacing, radius, dark: true };

export function useTheme(): Theme {
  return theme;
}
