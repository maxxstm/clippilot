import { describe, expect, it } from 'vitest';

import { byDay, monthWeeks, parseTime, shiftMonth, toInstant, localDay, localTime, type PlanEntry } from './model';

const entry = (over: Partial<PlanEntry>) => ({ id: 'e', planned_on: null, planned_time: null, ...over }) as PlanEntry;

describe('Kalender', () => {
  it('beginnt die Woche am Montag und füllt nur mit leeren Feldern auf', () => {
    const weeks = monthWeeks({ year: 2027, month: 1 }); // 1. Januar 2027 ist ein Freitag
    expect(weeks[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weeks.at(-1)?.at(-1)).toBe('2027-01-31');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(monthWeeks({ year: 2028, month: 2 }).flat().filter(Boolean)).toHaveLength(29);
  });

  it('blättert über den Jahreswechsel', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
  });

  it('liest Uhrzeiten aus freien Texten', () => {
    expect(parseTime('18:00')).toBe('18:00');
    expect(parseTime('ab 7:30 Uhr')).toBe('07:30');
    expect(parseTime('abends')).toBeNull();
    expect(parseTime(null)).toBeNull();
  });

  it('rechnet Tag und Uhrzeit des Geräts hin und zurück', () => {
    const at = toInstant('2026-12-31', '23:45').toISOString();
    expect([localDay(at), localTime(at)]).toEqual(['2026-12-31', '23:45']);
  });

  it('sortiert Einträge und Beiträge in ihre Tage', () => {
    const post = (id: string, status: string, day: string) => ({
      id,
      status,
      scheduled_at: status === 'planned' ? toInstant(day, '12:00').toISOString() : null,
      published_at: status === 'published' ? toInstant(day, '09:00').toISOString() : null,
    });
    const days = byDay(
      [
        entry({ id: 'spät', planned_on: '2026-12-28', planned_time: '18:00:00' }),
        entry({ id: 'offen', planned_on: '2026-12-28' }),
        entry({ id: 'gemerkt' }),
      ],
      [
        post('geplant', 'planned', '2026-12-28'),
        post('fertig', 'published', '2026-12-27'),
        post('kaputt', 'failed', '2026-12-28'),
      ],
    );
    const ids = (day: string) => days.get(day)?.map((i) => (i.kind === 'entry' ? i.entry.id : i.post.id));
    expect(ids('2026-12-28')).toEqual(['offen', 'geplant', 'spät']);
    expect(ids('2026-12-27')).toEqual(['fertig']);
    expect(days.size).toBe(2);
  });
});
