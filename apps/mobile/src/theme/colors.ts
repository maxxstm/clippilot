/**
 * Farbpalette (D-058): Schwarz, Weiß und Magenta. ClipPilot ist immer dunkel (D-030).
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
  /** Ausgewähltes: Weiß mit dunkler Schrift und Magenta am Symbol */
  selected: '#FFFFFF',
  onSelected: '#0B0B0C',
  selectedIcon: '#C9006E',
  /** Felder und zweitrangige Knöpfe */
  control: '#FFFFFF',
  controlBorder: '#FFFFFF',
  onControl: '#0B0B0C',
  onControlMuted: '#5C5C66',
  /** Helles Magenta für Schrift und Symbole: gewählt oder erreicht */
  highlight: '#FF5CB3',
  /** Weiß: Textknöpfe und Verweise */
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

/** Dieselben Rollen auf weißen Flächen (D-059): Karten, Listen, Navigation, Dialoge. Gesetzt über `Paper`. */
export const paper: Palette = {
  background: '#F2F2F5',
  surface: '#FFFFFF',
  surfaceRaised: '#F2F2F5',
  border: '#E4E4E9',
  borderStrong: '#85858F',
  text: '#0B0B0C',
  textMuted: '#5C5C66',
  primary: '#E5007D',
  onPrimary: '#FFFFFF',
  selected: '#FDE9F3',
  onSelected: '#0B0B0C',
  selectedIcon: '#C9006E',
  control: '#F2F2F5',
  controlBorder: '#85858F',
  onControl: '#0B0B0C',
  onControlMuted: '#5C5C66',
  highlight: '#C9006E',
  accent: '#0B0B0C',
  danger: '#B3261E',
  dangerSoft: '#FDECEA',
  success: '#0F6B44',
  successSoft: '#E0F3E9',
  info: '#5C5C66',
  infoSoft: '#F2F2F5',
};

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

export const glass = {
  fill: 'rgba(20, 20, 22, 0.74)',
  /** Knöpfe und Marken auf Bildern */
  onImage: 'rgba(7, 7, 8, 0.58)',
  edge: 'rgba(255, 255, 255, 0.09)',
  blur: 'blur(22px) saturate(160%)',
  backdrop: 'rgba(3, 3, 4, 0.7)',
} as const;
