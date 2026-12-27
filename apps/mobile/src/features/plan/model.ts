/** Kalender-Logik ohne UI (D-064). Tage sind Texte im Format YYYY-MM-DD, damit Zeitzonen nichts verschieben. */
import type { Tables } from '@/lib/database.types';

export type PlanEntry = Tables<'content_plan'>;
export type Month = { year: number; /** 1 bis 12 */ month: number };

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDay = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

/** Kalendertag eines Zeitpunkts in der Zeitzone des Geräts. */
export function localDay(at: string | Date): string {
  const d = new Date(at);
  return isoDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function localTime(at: string | Date): string {
  const d = new Date(at);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Tag und Uhrzeit des Geräts → Zeitpunkt für den Server. */
export function toInstant(day: string, time: string): Date {
  return new Date(`${day}T${time}:00`);
}

export function monthOf(day: string): Month {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Wochen eines Monats ab Montag; null = Tag eines anderen Monats. */
export function monthWeeks({ year, month }: Month): (string | null)[][] {
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const days = new Date(year, month, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => isoDay(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** Uhrzeit aus Texten wie „18:00" oder „ab 7:30 Uhr"; ohne Treffer null. */
export function parseTime(value: string | null | undefined): string | null {
  const m = value?.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)/);
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null;
}

type PostLike = { id: string; status: string; scheduled_at: string | null; published_at: string | null };
export type DayItem<P extends PostLike> =
  | { kind: 'entry'; day: string; time: string | null; entry: PlanEntry }
  | { kind: 'post'; day: string; time: string | null; post: P };

/** Geplante Einträge und Beiträge nach Tag, innerhalb des Tages nach Uhrzeit (ohne Uhrzeit zuerst). */
export function byDay<P extends PostLike>(entries: PlanEntry[], posts: P[]): Map<string, DayItem<P>[]> {
  const items: DayItem<P>[] = entries.flatMap((entry) =>
    entry.planned_on
      ? [{ kind: 'entry' as const, day: entry.planned_on, time: entry.planned_time?.slice(0, 5) ?? null, entry }]
      : [],
  );
  for (const post of posts) {
    const at = post.status === 'planned' ? post.scheduled_at : post.published_at;
    if (at) items.push({ kind: 'post', day: localDay(at), time: localTime(at), post });
  }
  items.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  const days = new Map<string, DayItem<P>[]>();
  for (const item of items) days.set(item.day, [...(days.get(item.day) ?? []), item]);
  return days;
}
