/** Suchbegriffe für die Trend-Suche (D-061): eigene der Nische, sonst passend zum Thema. */
export const MAX_TREND_TAGS = 3;

const TOPICS: readonly (readonly [pattern: RegExp, de: readonly string[], en: readonly string[]])[] = [
  [
    /\b(ai|ki|tech|software|developer|entwickler|coding|program|app)/i,
    ['künstlicheintelligenz', 'programmieren', 'kitools'],
    ['aitools', 'buildinpublic', 'softwaredeveloper'],
  ],
  [
    /business|gründe|founder|marketing|selbst(st)?ändig|unternehm|coach/i,
    ['selbstständigkeit', 'unternehmertum', 'gründer'],
    ['entrepreneur', 'startupfounder', 'marketingtips'],
  ],
  [
    /fitness|sport|training|yoga|abnehm|gesund/i,
    ['fitnessdeutschland', 'trainingstipps', 'homeworkout'],
    ['fitnesstips', 'homeworkout', 'workoutroutine'],
  ],
  [
    /food|koch|rezept|ernähr|back/i,
    ['einfacherezepte', 'schnellerezepte', 'kochenmitliebe'],
    ['easyrecipes', 'mealprep', 'cookingreels'],
  ],
  [
    /beauty|kosmetik|make-?up|haar|mode|fashion/i,
    ['beautytipps', 'hautpflege', 'outfitinspiration'],
    ['beautytips', 'skincareroutine', 'outfitinspo'],
  ],
  [
    /finanz|geld|invest|aktie|steuer|immobil/i,
    ['finanztipps', 'geldanlage', 'investieren'],
    ['personalfinance', 'investingtips', 'moneytips'],
  ],
  [/reise|travel|urlaub/i, ['reisetipps', 'reiselust', 'urlaubstipps'], ['traveltips', 'travelreels', 'hiddengems']],
];
const FILLER =
  /^(und|oder|für|mit|ohne|über|beim|nicht|eine[nmrs]?|mein[enmrs]*|dein[enmrs]*|menschen|leute|content|creator|videos?|with|about|your|from|people|that|this)$/i;

/** „#KI Tools" → „kitools". Leer, wenn nichts Brauchbares übrig bleibt. */
export function cleanTag(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]/gu, '')
    .slice(0, 40);
}

export function trendTags(brand: { trend_tags?: string[] | null; niche: string; language?: string | null }): string[] {
  const own = [...new Set((brand.trend_tags ?? []).map(cleanTag).filter((t) => t.length >= 2))];
  if (own.length) return own.slice(0, MAX_TREND_TAGS);
  // Das zuerst genannte Thema beschreibt die Nische am besten
  let best: { at: number; tags: readonly string[] } | null = null;
  for (const [pattern, de, en] of TOPICS) {
    const at = brand.niche.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { at, tags: brand.language === 'en' ? en : de };
  }
  if (best) return [...best.tags];
  const words = brand.niche.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !FILLER.test(w));
  return [...new Set(words.map(cleanTag))].slice(0, MAX_TREND_TAGS);
}
