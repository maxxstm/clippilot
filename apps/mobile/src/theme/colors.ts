/**
 * Farbpalette „Licht“ (D-056, Königsblau seit D-058). ClipPilot ist immer dunkel (D-030).
 * Alle Text/Hintergrund-Kombinationen erfüllen WCAG AA (≥ 4.5:1), geprüft in contrast.test.ts.
 */
export const palette = {
  /** Bühne: fast schwarz mit kühlem Unterton */
  background: '#0D0D13',
  /** Karten und Listen */
  surface: '#16161F',
  /** Zweite Ebene: Felder in Karten, gewählte Flächen, Dialoge */
  surfaceRaised: '#21212D',
  /** Haarlinien */
  border: '#2B2B39',
  /** Rahmen von Bedienelementen (Felder, Auswahl) */
  borderStrong: '#484A5C',
  text: '#F4F5FA',
  textMuted: '#ABACBC',
  /** Königsblau: der einzige Akzent. Für Flächen, Rahmen und Linien, als Schrift auf Dunkel zu schwach */
  primary: '#4169E1',
  onPrimary: '#FFFFFF',
  /** Helles Königsblau für Schrift und Symbole auf dunklem Grund */
  accent: '#8FA9FF',
  /** Dunkle, blaue Fläche für Ausgewähltes */
  primarySoft: '#1B2550',
  danger: '#FF9D92',
  dangerSoft: '#3A1F22',
  success: '#86DDB2',
  successSoft: '#1B2F2A',
  /** Hinweise: neutral, damit Blau den Handlungen vorbehalten bleibt */
  info: '#C6C8D6',
  infoSoft: '#262735',
} as const;

export type Palette = Record<keyof typeof palette, string>;

/** Verlauf der Hauptaktion: Licht von oben links. */
export const primaryGradient = ['#4169E1', '#2F52C9'] as const;

/**
 * Drei Tageslichter, eines pro Tagesidee: blaue Stunde, Abendrot, Eislicht.
 * accent = Schrift und Linien, scene = Verlauf der Karte ohne Titelbild (dunkel genug für helle Schrift).
 */
export const lights = [
  { accent: '#8FA9FF', scene: ['#1F3A8C', '#172350', '#0F0F17'] },
  { accent: '#FFA0A6', scene: ['#7C2B43', '#3B1828', '#130F16'] },
  { accent: '#7FD6E6', scene: ['#1A5A6E', '#132D3A', '#0F1016'] },
] as const;

export type Light = (typeof lights)[number];

export function lightFor(position: number): Light {
  return lights[(Math.max(1, position) - 1) % lights.length] as Light;
}

export const glass = {
  fill: 'rgba(22, 22, 31, 0.74)',
  /** Knöpfe und Marken auf Bildern */
  onImage: 'rgba(13, 13, 19, 0.58)',
  edge: 'rgba(255, 255, 255, 0.09)',
  blur: 'blur(22px) saturate(160%)',
  backdrop: 'rgba(6, 6, 11, 0.68)',
} as const;
