import { describe, expect, it } from 'vitest';

import { DEFAULT_MINUTES, lifetime, parseAge, parseTimeCheck, span } from './model';

const example = { age: 22, videos: 5, minutes: DEFAULT_MINUTES };

describe('Zeitrechnung', () => {
  it('rechnet in Jahren Vollzeitjob bis 67', () => {
    const r = lifetime(example);
    expect(r.hoursPerYear).toBe(780);
    expect(r.untilAge).toBe(67);
    expect(span(r.years)).toEqual({ unit: 'years', value: 19.1 });
    expect(span(r.savedYears)).toEqual({ unit: 'years', value: 9.5 });
  });

  it('zählt Drehen nicht als gespart', () => {
    const only = { idea: 0, filming: 60, editing: 0, posting: 0 };
    expect(lifetime({ ...example, minutes: only }).savedYears).toBe(0);
  });

  it('rechnet auch kurz vor 67 über mindestens fünf Jahre', () => {
    expect(lifetime({ ...example, age: 65 }).horizon).toBe(5);
  });

  it('nennt kleine Werte in Monaten oder Tagen', () => {
    expect(span(0.5)).toEqual({ unit: 'months', value: 6 });
    expect(span(0.1)).toEqual({ unit: 'days', value: 37 });
  });

  it('nimmt nur gültige Eingaben', () => {
    expect(parseAge('12')).toBeNull();
    expect(parseAge('22,5')).toBeNull();
    expect(parseAge(' 22 ')).toBe(22);
    expect(parseTimeCheck(example)).toEqual(example);
    expect(parseTimeCheck({ ...example, videos: 4 })).toBeNull();
  });
});
