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
};
const cur = THEMES[process.env.EXPO_PUBLIC_THEME ?? 'a'] as T;
export const palette = cur.p as Record<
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
  fill: 'rgba(22, 22, 31, 0.74)',
  /** Knöpfe und Marken auf Bildern */
  onImage: 'rgba(13, 13, 19, 0.58)',
  edge: 'rgba(255, 255, 255, 0.09)',
  blur: 'blur(22px) saturate(160%)',
  backdrop: 'rgba(6, 6, 11, 0.68)',
} as const;
