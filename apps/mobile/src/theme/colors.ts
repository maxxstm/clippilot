/**
 * Farbpalette. Alle Text/Hintergrund-Kombinationen erfüllen WCAG AA (Kontrast ≥ 4.5:1).
 * Geprüft in src/theme/contrast.test.ts.
 */
export type Palette = {
  background: string;
  surface: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  danger: string;
  success: string;
};

export const lightPalette: Palette = {
  background: '#F7F7FB',
  surface: '#FFFFFF',
  border: '#D4D4E0',
  text: '#14141F',
  textMuted: '#52526B',
  primary: '#4338CA',
  onPrimary: '#FFFFFF',
  danger: '#B42318',
  success: '#067647',
};

export const darkPalette: Palette = {
  background: '#0B0B12',
  surface: '#171722',
  border: '#33334A',
  text: '#F4F4F8',
  textMuted: '#B4B4C8',
  primary: '#A5B4FC',
  onPrimary: '#14141F',
  danger: '#FDA29B',
  success: '#75E0A7',
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;
