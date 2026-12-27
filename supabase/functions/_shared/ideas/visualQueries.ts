/**
 * Bildbanken verstehen kurze englische Motive, keine deutschen Nischen-Texte. Pro Thema mehrere Szenen,
 * damit die drei Tagesideen verschiedene Bilder bekommen (D-060).
 */
const TOPICS: readonly (readonly [pattern: RegExp, scenes: readonly string[]])[] = [
  [
    /\b(ai|ki|tech|software|developer|entwickler|coding|program|app)/i,
    [
      'programmer laptop',
      'coding screen',
      'startup office',
      'computer desk night',
      'typing keyboard',
      'robot technology',
    ],
  ],
  [
    /business|gründe|founder|marketing|selbst(st)?ändig|unternehm|coach/i,
    ['startup meeting', 'entrepreneur laptop', 'notebook planning', 'office teamwork', 'coffee work', 'city business'],
  ],
  [
    /fitness|sport|training|yoga|abnehm|gesund/i,
    ['gym workout', 'running outdoor', 'yoga stretching', 'dumbbell training', 'healthy food', 'running shoes'],
  ],
  [
    /food|koch|rezept|ernähr|back/i,
    ['cooking kitchen', 'fresh vegetables', 'healthy meal', 'baking dough', 'breakfast table', 'chef hands'],
  ],
  [
    /beauty|kosmetik|make-?up|haar|mode|fashion/i,
    ['makeup brushes', 'skincare', 'fashion portrait', 'hair styling', 'clothing store', 'perfume bottle'],
  ],
  [
    /finanz|geld|invest|aktie|steuer|immobil|preis/i,
    ['stock chart', 'saving money', 'calculator desk', 'city skyline', 'modern house', 'laptop finance'],
  ],
  [
    /(?<!p)reise|travel|urlaub/i,
    ['travel mountains', 'beach ocean', 'airplane window', 'city street', 'backpacker hiking', 'road trip'],
  ],
];
const GENERAL = [
  'smartphone filming',
  'creative desk',
  'camera tripod',
  'people talking',
  'notebook coffee',
  'city people',
];

function scenesFor(niche: string): readonly string[] {
  let best: { at: number; scenes: readonly string[] } | null = null;
  for (const [pattern, scenes] of TOPICS) {
    const at = niche.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { at, scenes };
  }
  return best?.scenes ?? GENERAL;
}

/**
 * Suchbegriffe für eine Idee, bester zuerst: das Motiv der KI, dann zwei Szenen zum Thema der Nische.
 * `position` (0–2) und Datum verschieben die Auswahl, sodass sich Karten und Tage unterscheiden.
 */
export function visualQueries(input: {
  visualQuery?: string | null;
  niche: string;
  date: string;
  position: number;
}): string[] {
  const scenes = scenesFor(input.niche);
  const day = Math.floor(Date.parse(`${input.date}T00:00:00Z`) / 86_400_000) || 0;
  const start = day + input.position * 2;
  const pick = (i: number) => scenes[(start + i) % scenes.length] as string;
  return [...new Set([input.visualQuery?.trim() ?? '', pick(0), pick(1)].filter(Boolean))];
}
