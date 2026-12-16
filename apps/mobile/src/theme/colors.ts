/**
 * Farbpalette. Standard ist das dunkle, bildstarke Video-Design (D-030, D-041); hell bleibt als Option erhalten. Alle Text/Hintergrund-Kombinationen erfüllen WCAG AA (Kontrast ≥ 4.5:1).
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
  /** Zweite Ebene (Sheets, gewählte Karten) */
  surfaceRaised: string;
  /** Neon-Akzente für den Video-Look (D-041) */
  accentPink: string;
  accentCyan: string;
  /** Verlauf für Haupt-Buttons und Hervorhebungen */
  gradient: readonly [string, string];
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
  surfaceRaised: '#EEEEF6',
  accentPink: '#BE185D',
  accentCyan: '#0E7490',
  gradient: ['#4338CA', '#7C3AED'],
};

export const darkPalette: Palette = {
  background: '#0B0B12',
  surface: '#15151F',
  border: '#2A2A3C',
  text: '#F4F4F8',
  textMuted: '#A9A9BE',
  primary: '#A78BFA',
  onPrimary: '#0B0B12',
  danger: '#FDA29B',
  success: '#75E0A7',
  surfaceRaised: '#1E1E2C',
  accentPink: '#F472B6',
  accentCyan: '#22D3EE',
  gradient: ['#A78BFA', '#F472B6'],
};

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 22, xl: 28, pill: 999 } as const;
