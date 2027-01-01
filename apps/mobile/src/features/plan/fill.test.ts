import { describe, expect, it } from 'vitest';

import { fillWeek, nextDays, type FillEntry, type FillIdea } from './fill';

const entry = (id: string, more: Partial<FillEntry> = {}): FillEntry => ({
  id,
  title: id,
  idea_id: null,
  planned_on: null,
  done_at: null,
  created_at: '2027-01-01T00:00:00Z',
  ...more,
});
const idea = (id: string, more: Partial<FillIdea> = {}): FillIdea => ({
  id,
  title: id,
  status: 'new',
  idea_date: '2027-01-01',
  position: 1,
  best_time: null,
  ...more,
});
const base = {
  today: '2027-01-01',
  taken: new Set<string>(),
  entries: [] as FillEntry[],
  ideas: [] as FillIdea[],
  perWeek: 3,
  bestTime: null,
  timeOf: (i: FillIdea) => i.best_time,
};

describe('fillWeek', () => {
  it('zählt sieben Tage ab morgen, auch über den Monatswechsel', () => {
    expect(nextDays('2027-01-28')).toEqual([
      '2027-01-29',
      '2027-01-30',
      '2027-01-31',
      '2027-02-01',
      '2027-02-02',
      '2027-02-03',
      '2027-02-04',
    ]);
  });

  it('verteilt Gemerktes zuerst, dann Ideen, über die Woche', () => {
    const { placements } = fillWeek({
      ...base,
      entries: [entry('jung', { created_at: '2027-01-01T09:00:00Z' }), entry('alt')],
      ideas: [idea('neu', { best_time: '12:00' }), idea('angenommen', { status: 'accepted', position: 2 })],
    });
    expect(placements).toEqual([
      { kind: 'entry', entryId: 'alt', day: '2027-01-02', time: '18:00' },
      { kind: 'entry', entryId: 'jung', day: '2027-01-04', time: '18:00' },
      { kind: 'idea', ideaId: 'angenommen', title: 'angenommen', day: '2027-01-06', time: '18:00' },
    ]);
  });

  it('nimmt die beste Uhrzeit vor der Uhrzeit der Idee', () => {
    const ideas = [idea('a', { best_time: '12:00' })];
    expect(fillWeek({ ...base, ideas }).placements[0]?.time).toBe('12:00');
    expect(fillWeek({ ...base, ideas, bestTime: '19:00' }).placements[0]?.time).toBe('19:00');
  });

  it('lässt belegte Tage und schon Geplantes, Verworfenes oder Produziertes aus', () => {
    const { placements } = fillWeek({
      ...base,
      taken: new Set(['2027-01-02']),
      entries: [entry('p', { idea_id: 'geplant', planned_on: '2027-01-02' }), entry('fertig', { done_at: 'x' })],
      ideas: [
        idea('geplant'),
        idea('weg', { status: 'dismissed' }),
        idea('gedreht', { status: 'produced' }),
        idea('frei'),
      ],
    });
    expect(placements).toEqual([{ kind: 'idea', ideaId: 'frei', title: 'frei', day: '2027-01-03', time: '18:00' }]);
  });

  it('sagt, warum nichts passiert', () => {
    const taken = new Set(['2027-01-02', '2027-01-03', '2027-01-04']);
    expect(fillWeek({ ...base, taken, ideas: [idea('a')] })).toEqual({ placements: [], reason: 'full' });
    expect(fillWeek(base)).toEqual({ placements: [], reason: 'nothing' });
  });
});
