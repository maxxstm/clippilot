/**
 * Farbpalette „Licht“ (D-056, Königsblau seit D-058). ClipPilot ist immer dunkel (D-030).
 * Alle Text/Hintergrund-Kombinationen erfüllen WCAG AA (≥ 4.5:1), geprüft in contrast.test.ts.
 */
// TODO(phase-4): Entwurf mit drei Farbwelten zur Auswahl (EXPO_PUBLIC_THEME). Nach Max' Wahl bleibt nur eine (D-058).
type T = { p: Record<string, string>; g: [string, string]; l: { accent: string; scene: [string, string, string] }[] };
const base = { danger: '#FF9D92', dangerSoft: '#3D1D24', success: '#86DDB2', successSoft: '#17332C' };
const THEMES: Record<string, T> = {
  a: {
    p: {
      ...base,
      background: '#090E1B',
      surface: '#111A30',
      surfaceRaised: '#1A2643',
      border: '#22304F',
      borderStrong: '#435379',
      text: '#F8F3E8',
      textMuted: '#A9B3C9',
      primary: '#3E6FD0',
      onPrimary: '#FFFFFF',
      accent: '#A9C2F5',
      primarySoft: '#1C4286',
      contrast: '#E9BE55',
      onContrast: '#1B1503',
      info: '#C9D2E6',
      infoSoft: '#1A2643',
    },
    g: ['#F2D079', '#E2B540'],
    l: [
      { accent: '#F0CB6E', scene: ['#1C4286', '#122B5A', '#0A1122'] },
      { accent: '#EBD3A2', scene: ['#6A5016', '#31260F', '#0C0F18'] },
      { accent: '#B4CBEF', scene: ['#33506B', '#192A3D', '#0A1019'] },
    ],
  },
  b: {
    p: {
      ...base,
      background: '#06110F',
      surface: '#0D1F1B',
      surfaceRaised: '#132A24',
      border: '#1C3A32',
      borderStrong: '#3D6357',
      text: '#F8F3E8',
      textMuted: '#A7B9B1',
      primary: '#21806F',
      onPrimary: '#FFFFFF',
      accent: '#94D4C3',
      primarySoft: '#004F46',
      contrast: '#EBD3A2',
      onContrast: '#0A221D',
      info: '#CBD8D1',
      infoSoft: '#163029',
    },
    g: ['#F6E6C4', '#E3C88F'],
    l: [
      { accent: '#EBD3A2', scene: ['#00574D', '#063A33', '#06120F'] },
      { accent: '#F0DDB4', scene: ['#63502C', '#2F2818', '#0A110E'] },
      { accent: '#BFD6B4', scene: ['#3F5636', '#1F2E1E', '#08110D'] },
    ],
  },
  c: {
    p: {
      ...base,
      background: '#130812',
      surface: '#21101F',
      surfaceRaised: '#321A2F',
      border: '#3B2238',
      borderStrong: '#6B4A66',
      text: '#F8F4EE',
      textMuted: '#BFAEBC',
      primary: '#B0489A',
      onPrimary: '#FFFFFF',
      accent: '#E2B0D8',
      primarySoft: '#5C184F',
      contrast: '#CDD65A',
      onContrast: '#21101F',
      info: '#DACBD7',
      infoSoft: '#321A2F',
    },
    g: ['#DEE67E', '#C7D14F'],
    l: [
      { accent: '#D3DC62', scene: ['#5C184F', '#361030', '#130812'] },
      { accent: '#DDE58A', scene: ['#4C5216', '#282C10', '#11100E'] },
      { accent: '#F0B9C6', scene: ['#74304A', '#3C1828', '#140A11'] },
    ],
  },
  d: {
    p: {
      ...base,
      background: '#070708',
      surface: '#141416',
      surfaceRaised: '#212124',
      border: '#29292D',
      borderStrong: '#56565E',
      text: '#FFFFFF',
      textMuted: '#B4B4BC',
      primary: '#E5007D',
      onPrimary: '#FFFFFF',
      accent: '#FFFFFF',
      primarySoft: '#2B2B30',
      contrast: '#FF5CB3',
      onContrast: '#1A000E',
      info: '#B4B4BC',
      infoSoft: '#212124',
      onAction: '#FFFFFF',
    },
    g: ['#E5007D', '#C9006E'],
    l: [
      { accent: '#FFFFFF', scene: ['#A8005C', '#4A062B', '#0A0A0B'] },
      { accent: '#FF7CC2', scene: ['#3B3B41', '#1D1D20', '#0A0A0B'] },
      { accent: '#FFFFFF', scene: ['#5F5F68', '#2C2C31', '#0A0A0B'] },
    ],
  },
  e: {
    p: {
      ...base,
      background: '#12060B',
      surface: '#200E16',
      surfaceRaised: '#301722',
      border: '#3C1E2B',
      borderStrong: '#75465A',
      text: '#FAF3EA',
      textMuted: '#C4AFB6',
      primary: '#B8436F',
      onPrimary: '#FFFFFF',
      accent: '#F0B9CB',
      primarySoft: '#7D133A',
      contrast: '#E3C255',
      onContrast: '#221604',
      info: '#C4AFB6',
      infoSoft: '#301722',
    },
    g: ['#ECD077', '#D6B43E'],
    l: [
      { accent: '#E9CB66', scene: ['#7D133A', '#470B22', '#12060B'] },
      { accent: '#EBD48A', scene: ['#625015', '#2F270E', '#110B0A'] },
      { accent: '#B9D0EC', scene: ['#2F4E76', '#1A2B43', '#0D0A10'] },
    ],
  },
  f: {
    p: {
      ...base,
      background: '#0F0A06',
      surface: '#1E1610',
      surfaceRaised: '#2D2219',
      border: '#382B20',
      borderStrong: '#6E5844',
      text: '#FCF4EC',
      textMuted: '#C2B2A3',
      primary: '#9F6A3A',
      onPrimary: '#FFFFFF',
      accent: '#F0CDB4',
      primarySoft: '#5A3E1E',
      contrast: '#FDD4BD',
      onContrast: '#2A1A0C',
      info: '#C2B2A3',
      infoSoft: '#2D2219',
    },
    g: ['#FFE3D2', '#F3C3A7'],
    l: [
      { accent: '#FDD4BD', scene: ['#5F411F', '#33230F', '#0F0A06'] },
      { accent: '#FFDFCB', scene: ['#7A4636', '#3B221A', '#100A07'] },
      { accent: '#EFD9BE', scene: ['#4C4A33', '#27261A', '#0D0B07'] },
    ],
  },
  g: {
    p: {
      ...base,
      background: '#0A0F12',
      surface: '#151E22',
      surfaceRaised: '#202C32',
      border: '#293840',
      borderStrong: '#55707C',
      text: '#F7F5F4',
      textMuted: '#AEBCC2',
      primary: '#54798B',
      onPrimary: '#FFFFFF',
      accent: '#B9D2DC',
      primarySoft: '#34454C',
      contrast: '#F8B6BA',
      onContrast: '#2A1114',
      info: '#AEBCC2',
      infoSoft: '#202C32',
    },
    g: ['#FCCDD0', '#F2A3A9'],
    l: [
      { accent: '#F8B6BA', scene: ['#3D545E', '#202E34', '#0A0F12'] },
      { accent: '#FBC9CC', scene: ['#73414A', '#3A2227', '#0D0D10'] },
      { accent: '#C9DEE6', scene: ['#46506E', '#252B3D', '#0A0D13'] },
    ],
  },
  h: {
    p: {
      ...base,
      background: '#0A0E09',
      surface: '#161D14',
      surfaceRaised: '#222C1F',
      border: '#2B3727',
      borderStrong: '#5A6E53',
      text: '#F8F8EE',
      textMuted: '#B3BFAC',
      primary: '#27807A',
      onPrimary: '#FFFFFF',
      accent: '#7ED6D0',
      primarySoft: '#33482E',
      contrast: '#F8ED43',
      onContrast: '#1B1E05',
      info: '#B3BFAC',
      infoSoft: '#222C1F',
    },
    g: ['#FBF37A', '#F1E32E'],
    l: [
      { accent: '#F8ED43', scene: ['#3B5434', '#20301C', '#0A0E09'] },
      { accent: '#8FE0DA', scene: ['#14605B', '#0E3432', '#080E0D'] },
      { accent: '#F5EE8C', scene: ['#565414', '#2C2C0F', '#0C0E08'] },
    ],
  },
};
const cur = THEMES[process.env.EXPO_PUBLIC_THEME ?? 'a'] as T;
export const palette = { onAction: cur.p.onContrast, ...cur.p } as Record<
  | 'onAction'
  | 'background'
  | 'surface'
  | 'surfaceRaised'
  | 'border'
  | 'borderStrong'
  | 'text'
  | 'textMuted'
  | 'primary'
  | 'onPrimary'
  | 'accent'
  | 'primarySoft'
  | 'contrast'
  | 'onContrast'
  | 'danger'
  | 'dangerSoft'
  | 'success'
  | 'successSoft'
  | 'info'
  | 'infoSoft',
  string
>;
export type Palette = Record<keyof typeof palette, string>;
export const actionGradient = cur.g;
export const lights = cur.l;
export type Light = (typeof lights)[number];

export function lightFor(position: number): Light {
  return lights[(Math.max(1, position) - 1) % lights.length] as Light;
}

export const glass = {
  fill: `${palette.surface}BD`,
  /** Knöpfe und Marken auf Bildern */
  onImage: 'rgba(13, 13, 19, 0.58)',
  edge: 'rgba(255, 255, 255, 0.09)',
  blur: 'blur(22px) saturate(160%)',
  backdrop: 'rgba(6, 6, 11, 0.68)',
} as const;
