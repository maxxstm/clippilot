import { Platform, type ViewStyle } from 'react-native';

/**
 * Zentrale Design-Tokens von ClipPilot (D-056). Leitidee „Licht“: warmes Dunkel als Bühne, Aprikose (goldene Stunde)
 * als einziger Akzent für Handlungen, und drei Tageslichter für die drei Ideen des Tages.
 * Farben mit Kontrastpflicht stehen in colors.ts und werden in contrast.test.ts geprüft.
 */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** Mindestgröße für alles, was man antippen kann. */
export const touch = 48;

/** Breite des Inhalts: Lesespalte auf Desktop, volle Breite auf dem Handy. */
export const layout = { column: 640, wide: 900, rail: 104, max: 1040 } as const;

export const motion = { fast: 140, base: 240, slow: 420 } as const;

export const fonts = {
  display: 'FunnelDisplay_600SemiBold',
  displayBold: 'FunnelDisplay_700Bold',
  body: 'FunnelSans_400Regular',
  medium: 'FunnelSans_500Medium',
  bold: 'FunnelSans_600SemiBold',
} as const;

/** Schriftskala. Überschriften in Funnel Display, alles andere in Funnel Sans. */
export const type = {
  display: { fontFamily: fonts.displayBold, fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fonts.displayBold, fontSize: 27, lineHeight: 32, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  quote: { fontFamily: fonts.display, fontSize: 18, lineHeight: 25, letterSpacing: -0.1 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  muted: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  caption: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  button: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 20 },
} as const;

/** Stile, die es nur im Browser gibt (Übergänge, Weichzeichner). Nativ werden sie weggelassen. */
export function web(style: Record<string, unknown>): ViewStyle {
  return Platform.OS === 'web' ? (style as ViewStyle) : {};
}

/** Sanfter Übergang für Zustandswechsel; „Bewegung reduzieren“ schaltet ihn global ab (postexport.mjs). */
export const transition = web({
  transitionProperty: 'background-color, border-color, opacity, transform, box-shadow',
  transitionDuration: `${motion.fast}ms`,
  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
});
