/** Was in der Zeitleiste gewählt ist; davon hängt die Werkzeugleiste ab. */
export type Selection =
  | { kind: 'clip'; id: string }
  | { kind: 'text'; id: string }
  | { kind: 'audio'; id: string }
  | { kind: 'broll'; id: string }
  | { kind: 'caption'; index: number }
  | null;

export const isSelected = (a: Selection, b: Selection) =>
  !!a &&
  !!b &&
  a.kind === b.kind &&
  (a.kind === 'caption' ? a.index === (b as typeof a).index : a.id === (b as typeof a).id);
