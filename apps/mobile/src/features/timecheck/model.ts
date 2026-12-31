/** Zeitrechnung vor der Anmeldung (D-106): Wie viel Lebenszeit stecken die eigenen Videos? */
export const PARTS = ['idea', 'filming', 'editing', 'posting'] as const;
export type Part = (typeof PARTS)[number];

/** Auswahl je Schritt in Minuten pro Video */
export const CHOICES: Record<Part, readonly number[]> = {
  idea: [15, 30, 60, 120, 180],
  filming: [15, 30, 45, 60, 120],
  editing: [30, 60, 120, 180, 300],
  posting: [5, 15, 30, 60],
};
export const DEFAULT_MINUTES: Record<Part, number> = { idea: 60, filming: 45, editing: 60, posting: 15 };

/** Anteil, den die App je Schritt abnimmt. Schätzung, noch nicht gemessen. Gedreht wird weiter selbst. */
export const SAVED: Record<Part, number> = { idea: 0.8, filming: 0, editing: 0.5, posting: 0.75 };

export const VIDEOS_PER_WEEK = [2, 3, 5, 7] as const;
export const AGE = { min: 13, max: 65 } as const;
/** Gerechnet wird bis zu diesem Alter, mindestens aber über fünf Jahre */
export const UNTIL_AGE = 67;
/** Ein Jahr Vollzeitjob: 40 Stunden pro Woche, 46 Wochen */
export const FULL_TIME_HOURS = 40 * 46;
/** Schon eingetragen, damit niemand bei null anfängt */
export const DEFAULT_AGE = 25;
export const DEFAULT_VIDEOS = 5;
const MIN_YEARS = 5;

export type TimeCheck = { age: number; videos: number; minutes: Record<Part, number> };

/** In Jahren Vollzeitjob, nachrechenbar aus den eigenen Angaben (D-110) */
export function lifetime({ age, videos, minutes }: TimeCheck) {
  const horizon = Math.max(UNTIL_AGE - age, MIN_YEARS);
  const perYear = (weighted: (p: Part) => number) =>
    (PARTS.reduce((sum, p) => sum + minutes[p] * weighted(p), 0) / 60) * videos * 52;
  const hoursPerYear = perYear(() => 1);
  const inYears = (hours: number) => (hours * horizon) / FULL_TIME_HOURS;
  return {
    horizon,
    untilAge: age + horizon,
    hoursPerYear,
    years: inYears(hoursPerYear),
    savedYears: inYears(perYear((p) => SAVED[p])),
  };
}

/** Unter einem Jahr in Monaten oder Tagen, damit nie „0 Jahre“ dasteht. */
export function span(years: number): { unit: 'years' | 'months' | 'days'; value: number } {
  if (years >= 1) return { unit: 'years', value: Math.round(years * 10) / 10 };
  if (years * 12 >= 2) return { unit: 'months', value: Math.round(years * 12) };
  return { unit: 'days', value: Math.round(years * 365) };
}

export function parseAge(text: string): number | null {
  const age = Number(text.trim());
  return Number.isInteger(age) && age >= AGE.min && age <= AGE.max ? age : null;
}

export function parseTimeCheck(value: unknown): TimeCheck | null {
  const v = value as Partial<TimeCheck> | null | undefined;
  if (!v || parseAge(String(v.age)) === null || !VIDEOS_PER_WEEK.includes(v.videos as 2)) return null;
  if (!PARTS.every((p) => CHOICES[p].includes(v.minutes?.[p] as number))) return null;
  return v as TimeCheck;
}
