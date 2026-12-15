/** Heutiges Datum (YYYY-MM-DD) in Europe/Berlin – identisch zu supabase/functions/_shared/ideas/date.ts. */
export function berlinDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
