/**
 * Farbpalette (D-058): Schwarz, Weiß und Magenta. Max Media AI ist immer dunkel (D-030).
 * Alle Text/Hintergrund-Kombinationen erfüllen WCAG AA (≥ 4.5:1), geprüft in contrast.test.ts.
 */
export const palette = {
  /** Bühne: neutrales Schwarz */
  background: '#070708',
  /** Karten und Listen */
  surface: '#141416',
  /** Zweite Ebene: Felder in Karten, Dialoge */
  surfaceRaised: '#212124',
  /** Haarlinien */
  border: '#29292D',
  /** Rahmen von Bedienelementen (Felder, Auswahl) */
  borderStrong: '#56565E',
  text: '#FFFFFF',
  textMuted: '#B4B4BC',
  /** Magenta: Flächen, Rahmen und Linien. Als Schrift auf Dunkel zu schwach, dafür gibt es `highlight` */
  primary: '#E5007D',
  onPrimary: '#FFFFFF',
  /** Fläche für Ausgewähltes, immer zusammen mit Magenta an Rahmen oder Symbol */
  primarySoft: '#2B2B30',
  /** Weiß gehört den Eingabefeldern (D-059): Weiß heißt „hier ausfüllen“ */
  field: '#FFFFFF',
  onField: '#0B0B0C',
  onFieldMuted: '#5C5C66',
  /** Zweitrangige Knöpfe: dunkles Magenta */
  primaryMuted: '#4A0A2E',
  /** Dunkelgrün, nur für Autocut (Max, D-141) */
  autocut: '#0F5B3A',
  /** Helles Magenta für Schrift und Symbole: gewählt oder erreicht */
  highlight: '#FF5CB3',
  /** Verweise und Symbole ohne eigene Fläche */
  accent: '#FFFFFF',
  danger: '#FF9D92',
  dangerSoft: '#3D1D24',
  success: '#86DDB2',
  successSoft: '#17332C',
  /** Hinweise: neutral, damit Magenta den Handlungen vorbehalten bleibt */
  info: '#B4B4BC',
  infoSoft: '#212124',
} as const;

export type Palette = Record<keyof typeof palette, string>;

/** Verlauf der Hauptaktion. */
export const primaryGradient = ['#E5007D', '#C9006E'] as const;

/**
 * Drei Lichter, eines pro Tagesidee: Magenta, Graphit, Silber.
 * accent = Schrift und Linien, scene = Verlauf der Karte ohne Titelbild (dunkel genug für helle Schrift).
 */
export const lights = [
  { accent: '#FFFFFF', scene: ['#A8005C', '#4A062B', '#0A0A0B'] },
  { accent: '#FF7CC2', scene: ['#3B3B41', '#1D1D20', '#0A0A0B'] },
  { accent: '#FFFFFF', scene: ['#5F5F68', '#2C2C31', '#0A0A0B'] },
] as const;

export type Light = (typeof lights)[number];

export function lightFor(position: number): Light {
  return lights[(Math.max(1, position) - 1) % lights.length] as Light;
}

/** Papierwelt der Vorlage „Follow the Money“ (D-073). Nur für deren Bilder, nie für Bedienelemente. */
export const comic = {
  paper: '#F2EFE7',
  ink: '#121212',
  gold: '#FFC61A',
  goldShade: '#C58B0A',
  white: '#FFFFFF',
} as const;

export const glass = {
  fill: 'rgba(20, 20, 22, 0.74)',
  /** Knöpfe und Marken auf Bildern */
  onImage: 'rgba(7, 7, 8, 0.58)',
  edge: 'rgba(255, 255, 255, 0.09)',
  blur: 'blur(22px) saturate(160%)',
  backdrop: 'rgba(3, 3, 4, 0.7)',
} as const;

/** Dringender Hinweis (D-081): Magenta, leicht durchscheinend. Weiße Schrift bleibt auch über weißen Feldern lesbar. */
export const alertGlass = {
  base: '#C9006E',
  alpha: 0.88,
  fill: 'rgba(201, 0, 110, 0.88)',
  edge: 'rgba(255, 255, 255, 0.28)',
} as const;

/** iPhone-Rahmen um die Reels auf Heute (D-075): schwarz, ohne Linie außen herum; nur ein weicher Schein hebt ihn ab. */
export const device = { body: '#000000', glow: '0 0 40px 2px rgba(229, 0, 125, 0.28)' } as const;
