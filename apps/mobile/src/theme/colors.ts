/**
 * Farbpalette „Licht“ (D-056). ClipPilot ist immer dunkel (D-030).
 * Alle Text/Hintergrund-Kombinationen erfüllen WCAG AA (≥ 4.5:1), geprüft in contrast.test.ts.
 */
export const palette = {
  /** Bühne: fast schwarz mit warmem Unterton */
  background: '#0E0C11',
  /** Karten und Listen */
  surface: '#18151C',
  /** Zweite Ebene: Felder in Karten, gewählte Flächen, Dialoge */
  surfaceRaised: '#231F29',
  /** Haarlinien */
  border: '#2E2935',
  /** Rahmen von Bedienelementen (Felder, Auswahl) */
  borderStrong: '#4B4455',
  text: '#F8F4EF',
  textMuted: '#B0A8B6',
  /** Goldene Stunde: der einzige Akzent für Handlungen und Auswahl */
  primary: '#FFB37D',
  onPrimary: '#26130A',
  /** Dunkle, warme Fläche für Ausgewähltes */
  primarySoft: '#33241F',
  danger: '#FF9D92',
  dangerSoft: '#3A1F22',
  success: '#86DDB2',
  successSoft: '#1B2F2A',
  /** Blaue Stunde: Hinweise */
  info: '#AEB8FF',
  infoSoft: '#24243A',
} as const;

export type Palette = Record<keyof typeof palette, string>;

/** Verlauf der Hauptaktion: Licht von oben links. */
export const primaryGradient = ['#FFC893', '#FF9F6E'] as const;

/**
 * Drei Tageslichter, eines pro Tagesidee: Morgen, Mittag, blaue Stunde.
 * accent = Schrift und Linien, scene = Verlauf der Karte ohne Titelbild (dunkel genug für helle Schrift).
 */
export const lights = [
  { accent: '#FFC27A', scene: ['#8A4A1E', '#3A1D18', '#140F14'] },
  { accent: '#FFA0A6', scene: ['#86304A', '#3B1828', '#140F14'] },
  { accent: '#AEB8FF', scene: ['#3B3F8F', '#201F45', '#110F17'] },
] as const;

export type Light = (typeof lights)[number];

export function lightFor(position: number): Light {
  return lights[(Math.max(1, position) - 1) % lights.length] as Light;
}

export const glass = {
  fill: 'rgba(24, 21, 28, 0.74)',
  /** Knöpfe und Marken auf Bildern */
  onImage: 'rgba(14, 12, 17, 0.58)',
  edge: 'rgba(255, 255, 255, 0.09)',
  blur: 'blur(22px) saturate(160%)',
  backdrop: 'rgba(8, 6, 10, 0.68)',
} as const;
