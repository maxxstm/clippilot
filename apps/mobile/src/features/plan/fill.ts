/** Freie Tage füllen ohne UI (D-118): was wohin kommt. Gespeichert wird in `api.ts`. */

export type FillEntry = {
  id: string;
  title: string;
  idea_id: string | null;
  planned_on: string | null;
  done_at: string | null;
  created_at: string;
};
export type FillIdea = {
  id: string;
  title: string;
  status: string;
  idea_date: string;
  position: number | null;
  best_time: string | null;
};
export type Placement = { day: string; time: string } & (
  { kind: 'entry'; entryId: string } | { kind: 'idea'; ideaId: string; title: string }
);
export type Fill = { placements: Placement[]; reason: 'full' | 'nothing' | null };

export const FILL_DAYS = 7;
const DEFAULT_TIME = '18:00';

/** Die nächsten sieben Tage ab morgen; der heutige ist oft schon halb vorbei. */
export function nextDays(today: string, count = FILL_DAYS): string[] {
  const start = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(start + (i + 1) * 86_400_000).toISOString().slice(0, 10));
}

/** `want` Tage gleichmäßig aus den freien wählen, statt alles an den Anfang zu legen. */
function spread<T>(free: T[], want: number): T[] {
  const n = Math.min(want, free.length);
  return Array.from({ length: n }, (_, i) => free[Math.floor((i * free.length) / n)] as T);
}

/**
 * Bis zur Wunschzahl der Nische je Woche: zuerst Gemerktes (am längsten wartend), dann Ideen der letzten Tage,
 * angenommene vor neuen. Belegt ist ein Tag, sobald irgendetwas darin steht.
 */
export function fillWeek({
  today,
  taken,
  entries,
  ideas,
  perWeek,
  bestTime,
  timeOf,
}: {
  today: string;
  /** Tage mit Eintrag oder Beitrag */
  taken: ReadonlySet<string>;
  entries: FillEntry[];
  ideas: FillIdea[];
  perWeek: number;
  /** Beste Uhrzeit aus den eigenen Zahlen; sie geht vor der Uhrzeit der Idee */
  bestTime: string | null;
  timeOf: (idea: FillIdea) => string | null;
}): Fill {
  const days = nextDays(today);
  const free = days.filter((d) => !taken.has(d));
  const missing = perWeek - (days.length - free.length);
  if (!free.length || missing <= 0) return { placements: [], reason: 'full' };

  const byId = new Map(ideas.map((i) => [i.id, i]));
  const saved = entries
    .filter((e) => !e.planned_on && !e.done_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const known = new Set(entries.flatMap((e) => e.idea_id ?? []));
  const titles = new Set(entries.map((e) => e.title.trim().toLowerCase()));
  const fresh = ideas
    .filter((i) => (i.status === 'new' || i.status === 'accepted') && !known.has(i.id))
    .sort(
      (a, b) =>
        Number(b.status === 'accepted') - Number(a.status === 'accepted') ||
        b.idea_date.localeCompare(a.idea_date) ||
        (a.position ?? 99) - (b.position ?? 99),
    )
    .filter((i) => {
      const key = i.title.trim().toLowerCase();
      return titles.has(key) ? false : Boolean(titles.add(key));
    });

  const candidates = [
    ...saved.map((e) => ({
      source: { kind: 'entry' as const, entryId: e.id },
      idea: e.idea_id ? byId.get(e.idea_id) : undefined,
    })),
    ...fresh.map((i) => ({ source: { kind: 'idea' as const, ideaId: i.id, title: i.title }, idea: i })),
  ];
  if (!candidates.length) return { placements: [], reason: 'nothing' };

  return {
    placements: spread(free, Math.min(missing, candidates.length)).map((day, i) => {
      const { source, idea } = candidates[i] as (typeof candidates)[number];
      return { ...source, day, time: bestTime ?? (idea ? timeOf(idea) : null) ?? DEFAULT_TIME };
    }),
    reason: null,
  };
}
