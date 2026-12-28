/**
 * Was lief bei diesem Creator gut, was schwach (D-096)? Ohne Importe, weil Server (Ideen) und App (Insights) dieselbe
 * Bewertung nutzen: Die App zeigt genau das, was in den Prompt geht.
 */

export type LearningRow = {
  group_id: string;
  platform: string;
  title: string | null;
  caption: string | null;
  published_at: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
};

export type Strength = 'saves' | 'shares' | 'comments';
export type LearnedVideo = { groupId: string; title: string; views: number; strength: Strength | null };
export type Learning = {
  /** Videos, die alt genug sind und Aufrufe haben */
  count: number;
  /** Stärkste zuerst; leer, solange es weniger als MIN_VIDEOS sind */
  best: LearnedVideo[];
  /** Deutlich weniger Aufrufe als üblich, schwächstes zuerst */
  weak: LearnedVideo[];
};

/** Erst ab so vielen Videos ist „das Beste“ mehr als Zufall */
export const MIN_VIDEOS = 5;
/** Erst ab so vielen lohnt es, auch vor etwas zu warnen */
const MIN_FOR_WEAK = 8;
/** Jüngere Videos haben ihre Aufrufe noch vor sich und sähen wie Fehlschläge aus */
const SETTLE_MS = 48 * 3_600_000;
/** Nur die neuesten Zahlen: Was vor Monaten lief, sagt wenig über heute */
export const LEARNING_ROWS = 200;
/** Darunter sind Anteile (Likes je Aufruf) reiner Zufall */
const MIN_VIEWS_FOR_RATES = 20;
const BEST = 3;
const WEAK = 2;
const WEAK_BELOW = 0.7;
const STRONG_FROM = 1.5;
const STRENGTHS: Strength[] = ['saves', 'shares', 'comments'];

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}
const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Wie stark Zuschauer reagiert haben, je Aufruf. Speichern und Teilen wiegen mehr als ein Like. */
function engagement(r: LearningRow): number | null {
  if ((r.views ?? 0) < MIN_VIEWS_FOR_RATES) return null;
  if ([r.likes, r.comments, r.shares, r.saves].every((v) => v === null)) return null;
  return ((r.likes ?? 0) + 2 * (r.comments ?? 0) + 3 * (r.shares ?? 0) + 3 * (r.saves ?? 0)) / (r.views as number);
}
const rate = (r: LearningRow, key: Strength) =>
  (r.views ?? 0) < MIN_VIEWS_FOR_RATES || r[key] === null ? null : r[key] / (r.views as number);

/** Verhältnis zum Üblichen der Plattform, denn 1.000 Aufrufe heißen auf YouTube etwas anderes als auf TikTok. */
function relative(rows: LearningRow[], measure: (r: LearningRow) => number | null) {
  const perPlatform = new Map<string, number[]>();
  for (const r of rows) {
    const value = measure(r);
    if (value !== null) perPlatform.set(r.platform, [...(perPlatform.get(r.platform) ?? []), value]);
  }
  const usual = new Map([...perPlatform].map(([p, values]) => [p, median(values)]));
  return (r: LearningRow) => {
    const value = measure(r);
    const base = usual.get(r.platform);
    return value === null || !base ? null : value / base;
  };
}

const firstLine = (text: string | null) =>
  (text ?? '')
    .split('\n')
    .map((l) => l.replace(/#[\p{L}\p{N}_]+/gu, '').trim())
    .find(Boolean) ?? '';

export function learn(rows: LearningRow[], now = Date.now()): Learning {
  const usable = rows
    .filter((r) => r.views !== null && Date.parse(r.published_at) <= now - SETTLE_MS)
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .slice(0, LEARNING_ROWS);
  const reach = relative(usable, (r) => r.views);
  const reaction = relative(usable, engagement);
  const strengths = STRENGTHS.map((key) => ({ key, ratio: relative(usable, (r) => rate(r, key)) }));

  const groups = new Map<string, LearningRow[]>();
  for (const r of usable) groups.set(r.group_id, [...(groups.get(r.group_id) ?? []), r]);

  const scored = [...groups].flatMap(([groupId, own]) => {
    const title = own.map((r) => firstLine(r.title) || firstLine(r.caption)).find(Boolean);
    if (!title) return [];
    const reactions = own.flatMap((r) => reaction(r) ?? []);
    const views = average(own.map((r) => reach(r) ?? 0));
    // Reaktionen gewichten die Aufrufe nur: ein kaum gesehenes Video wird durch ein paar Likes nicht zum besten
    const score = views * (0.7 + 0.3 * (reactions.length ? Math.min(2, average(reactions)) : 1));
    const strong = strengths
      .map(({ key, ratio }) => {
        const values = own.flatMap((r) => ratio(r) ?? []);
        return { key, value: values.length ? average(values) : 0 };
      })
      .sort((a, b) => b.value - a.value)[0];
    return [
      {
        score,
        reach: views,
        video: {
          groupId,
          title,
          views: own.reduce((sum, r) => sum + (r.views ?? 0), 0),
          strength: strong && strong.value >= STRONG_FROM ? strong.key : null,
        },
      },
    ];
  });

  // Gleicher Titel (tägliche Serie, nicht verknüpfte Kopie): nur das stärkste zählt
  const unique = new Map<string, (typeof scored)[number]>();
  for (const s of scored.sort((a, b) => b.score - a.score)) {
    const key = s.video.title.toLowerCase();
    if (!unique.has(key)) unique.set(key, s);
  }
  const ranked = [...unique.values()];
  if (ranked.length < MIN_VIDEOS) return { count: ranked.length, best: [], weak: [] };
  return {
    count: ranked.length,
    best: ranked.slice(0, BEST).map((s) => s.video),
    weak:
      ranked.length < MIN_FOR_WEAK
        ? []
        : ranked
            .slice(BEST)
            .filter((s) => s.reach < WEAK_BELOW)
            .sort((a, b) => b.reach - a.reach)
            .slice(-WEAK)
            .reverse()
            .map((s) => s.video),
  };
}
