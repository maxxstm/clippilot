import { joinList, splitList } from './schema';

/** Themen im ersten Schritt. Das Muster ordnet eigene Texte einem Thema zu (für passende Vorschläge). */
export const TOPICS = [
  ['ai', /\b(ai|ki|tech|software|developer|entwickler|coding|program|app)/i],
  ['business', /business|gründe|founder|marketing|selbst(st)?ändig|unternehm|coach/i],
  ['fitness', /fitness|sport|training|yoga|abnehm|gesund/i],
  ['food', /food|koch|rezept|ernähr|back/i],
  ['beauty', /beauty|kosmetik|make-?up|haar|mode|fashion/i],
  ['finance', /finanz|geld|invest|aktie|steuer|immobil|preis/i],
  ['travel', /(?<!p)reise|travel|urlaub/i],
] as const satisfies readonly (readonly [string, RegExp])[];
export type Topic = (typeof TOPICS)[number][0];

/** Thema, dessen Stichwort zuerst im Text vorkommt; sonst null. */
export function topicOf(niche: string): Topic | null {
  let best: { topic: Topic; at: number } | null = null;
  for (const [topic, re] of TOPICS) {
    const at = niche.search(re);
    if (at >= 0 && (!best || at < best.at)) best = { topic, at };
  }
  return best?.topic ?? null;
}

export const GROUPS = ['students', 'pupils', 'employees', 'founders', 'selfEmployed', 'developers', 'parents'] as const;
export const PILLARS = ['tips', 'journey', 'vlog', 'tutorials', 'opinion', 'entertainment'] as const;
export const TONES = ['honest', 'casual', 'professional', 'humorous', 'inspiring'] as const;

export const AGE_RANGES = [
  { label: '13–17', min: 13, max: 17 },
  { label: '18–24', min: 18, max: 24 },
  { label: '25–34', min: 25, max: 34 },
  { label: '35–44', min: 35, max: 44 },
  { label: '45+', min: 45, max: 100 },
] as const;

type Ages = { ageMin: string; ageMax: string };

/** Welche Altersgruppen überschneiden sich mit dem Bereich? */
export function selectedAges({ ageMin, ageMax }: Ages): string[] {
  if (!ageMin && !ageMax) return [];
  const min = Number(ageMin || 13);
  const max = Number(ageMax || 100);
  return AGE_RANGES.filter((r) => r.min <= max && r.max >= min).map((r) => r.label);
}

/** Tippen erweitert den Bereich bis zur Gruppe; Tippen am Rand verkleinert ihn (Bereich bleibt lückenlos). */
export function toggleAge(ages: Ages, label: string): Ages {
  const selected = selectedAges(ages);
  const index = AGE_RANGES.findIndex((r) => r.label === label);
  const on = AGE_RANGES.map((r, i) => (selected.includes(r.label) ? i : -1)).filter((i) => i >= 0);
  let first = on[0] ?? index;
  let last = on[on.length - 1] ?? index;
  if (!selected.includes(label)) {
    first = Math.min(first, index);
    last = Math.max(last, index);
  } else if (first === last) {
    return { ageMin: '', ageMax: '' };
  } else if (index === first) {
    first++;
  } else if (index === last) {
    last--;
  } else {
    // Mitte angetippt: nur diese Gruppe behalten
    first = last = index;
  }
  return { ageMin: String(AGE_RANGES[first]?.min ?? ''), ageMax: String(AGE_RANGES[last]?.max ?? '') };
}

/** Eintrag in einem Listen-Feld (als Text gespeichert) an- oder abwählen. */
export function toggleInList(list: string, item: string): string {
  const items = splitList(list);
  return joinList(items.includes(item) ? items.filter((i) => i !== item) : [...items, item]);
}
