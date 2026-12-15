import { useColorScheme } from 'react-native';

import { darkPalette, lightPalette, radius, spacing, type Palette } from './colors';

export type Theme = {
  colors: Palette;
  spacing: typeof spacing;
  radius: typeof radius;
  dark: boolean;
};

export function useTheme(): Theme {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  return { colors: dark ? darkPalette : lightPalette, spacing, radius, dark };
}
