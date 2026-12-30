/** Suchbegriffe für die Trend-Suche (D-061): eigene der Nische, sonst passend zum Thema. */
export const MAX_TREND_TAGS = 3;

/** Pro Thema mehr Begriffe als pro Tag gebraucht werden: Sie wechseln täglich, damit neue Reels dazukommen. */
const TOPICS: readonly (readonly [pattern: RegExp, de: readonly string[], en: readonly string[]])[] = [
  [
    /\b(ai|ki|tech|software|developer|entwickler|coding|program|app)/i,
    ['ki tools', 'chatgpt tipps', 'programmieren lernen', 'künstliche intelligenz', 'app entwickeln', 'nebenverdienst'],
    [
      'ai tools',
      'vibe coding',
      'software engineer',
      'claude ai',
      'build an app',
      'coding tips',
      'chatgpt hacks',
      'startup founder',
      'side hustle',
    ],
  ],
  [
    /business|gründe|founder|marketing|selbst(st)?ändig|unternehm|coach/i,
    ['online business', 'selbstständig machen', 'marketing tipps', 'nebenverdienst', 'gründer', 'mindset'],
    ['online business', 'startup founder', 'marketing tips', 'side hustle', 'entrepreneur', 'sales tips'],
  ],
  [
    /fitness|sport|training|yoga|abnehm|gesund/i,
    ['fitness tipps', 'abnehmen', 'home workout', 'muskelaufbau', 'gym motivation', 'gesunde ernährung'],
    ['fitness tips', 'home workout', 'fat loss', 'gym motivation', 'muscle building', 'mobility'],
  ],
  [
    /food|koch|rezept|ernähr|back/i,
    ['einfache rezepte', 'meal prep', 'schnelle rezepte', 'high protein rezepte', 'backen', 'airfryer rezepte'],
    ['easy recipes', 'meal prep', 'high protein recipes', 'quick dinner', 'baking', 'air fryer recipes'],
  ],
  [
    /beauty|kosmetik|make-?up|haar|mode|fashion/i,
    ['beauty tipps', 'hautpflege', 'outfit inspiration', 'makeup tutorial', 'haarpflege', 'styling tipps'],
    ['beauty tips', 'skincare routine', 'outfit ideas', 'makeup tutorial', 'hair care', 'styling tips'],
  ],
  [
    /finanz|geld|invest|aktie|steuer|immobil|preis|\b(money|finance|costs?|prices?)\b/i,
    ['finanztipps', 'geld sparen', 'investieren', 'etf', 'steuertipps', 'passives einkommen'],
    ['personal finance', 'investing tips', 'money tips', 'budgeting', 'passive income', 'saving money'],
  ],
  [
    /(?<!p)reise|travel|urlaub/i,
    ['reisetipps', 'günstig reisen', 'urlaub', 'geheimtipps', 'roadtrip', 'städtereise'],
    ['travel tips', 'budget travel', 'hidden gems', 'travel hacks', 'road trip', 'solo travel'],
  ],
];
const FILLER =
  /^(und|oder|für|mit|ohne|über|beim|nicht|eine[nmrs]?|mein[enmrs]*|dein[enmrs]*|menschen|leute|content|creator|videos?|with|about|your|from|people|that|this|what|why|how|when|where|they|them|their|things?|like|just|more|some|into)$/i;

/** „#KI  Tools!" → „ki tools". Leer, wenn nichts Brauchbares übrig bleibt. */
export function cleanTag(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_ ]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export function trendTags(
  brand: { trend_tags?: string[] | null; niche: string; language?: string | null },
  date = '1970-01-01',
): string[] {
  const own = [...new Set((brand.trend_tags ?? []).map(cleanTag).filter((t) => t.length >= 2))];
  if (own.length) return own.slice(0, MAX_TREND_TAGS);
  // Das zuerst genannte Thema beschreibt die Nische am besten
  let best: { at: number; tags: readonly string[] } | null = null;
  for (const [pattern, de, en] of TOPICS) {
    const at = brand.niche.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { at, tags: brand.language === 'en' ? en : de };
  }
  if (best) {
    const { tags } = best;
    const first = (Date.parse(date) / 86_400_000) * MAX_TREND_TAGS;
    return Array.from({ length: MAX_TREND_TAGS }, (_, i) => tags[(first + i) % tags.length]!);
  }
  const words = brand.niche.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !FILLER.test(w));
  return [...new Set(words.map(cleanTag))].slice(0, MAX_TREND_TAGS);
}

/**
 * Pro Lauf werden nur wenige Vorbilder abgefragt (Kosten). Bei mehr wechseln sie sich täglich ab,
 * damit keines still liegen bleibt.
 */
export function rotateCreators(creators: string[], date: string, perRun: number): string[] {
  if (creators.length <= perRun) return creators;
  const first = ((Date.parse(date) / 86_400_000) * perRun) % creators.length;
  return Array.from({ length: perRun }, (_, i) => creators[(first + i) % creators.length]!);
}
