/** Autopilot-Logik ohne UI (D-080). */
import { z } from 'zod';

import type { Json } from '@/lib/database.types';

/** Vorlagen mit Autopilot; andere kennt diese App-Version nicht. */
export const SERIES_TEMPLATES = ['follow_the_money'] as const;
export type SeriesTemplateId = (typeof SERIES_TEMPLATES)[number];
export const SERIES_LANGUAGES = ['de', 'en'] as const;
export type SeriesLanguage = (typeof SERIES_LANGUAGES)[number];
/** So viele Folgen gibt der Nutzer selbst frei, bevor „Vollautomatisch“ geht (prüft auch der Server). */
export const APPROVALS_FOR_AUTO = 5;

export const EPISODE_STATUS = [
  'producing',
  'review',
  'approved',
  'scheduled',
  'posted',
  'skipped',
  'discarded',
  'failed',
] as const;

export type Variant = { status: string; attempts: number; progress: number | null };
export type Stage =
  | { key: 'script' | 'voice' | 'renderWaiting' | Exclude<(typeof EPISODE_STATUS)[number], 'producing'> }
  | { key: 'render'; progress: number };

/** Was gerade mit einer Folge passiert. Während der Produktion zählt die Fassung, die am weitesten zurückliegt. */
export function stageOf(status: string, variants: Variant[]): Stage {
  if (status !== 'producing') {
    const known = EPISODE_STATUS.find((s) => s === status);
    return { key: known && known !== 'producing' ? known : 'failed' };
  }
  if (variants.every((v) => v.status === 'queued' && v.attempts === 0)) return { key: 'script' };
  if (variants.some((v) => v.status === 'queued' || v.status === 'voicing')) return { key: 'voice' };
  const done = variants.map((v) => (v.status === 'ready' ? 100 : (v.progress ?? 0)));
  const progress = Math.round(done.reduce((a, b) => a + b, 0) / Math.max(1, done.length));
  return progress > 0 ? { key: 'render', progress } : { key: 'renderWaiting' };
}

/** Voreingestellte Tage, passend zum Rhythmus aus dem Setup der Nische. 1 = Montag. */
export function defaultWeekdays(perWeek: number | undefined): number[] {
  if (!perWeek) return [1, 3, 5, 7];
  if (perWeek >= 7) return [1, 2, 3, 4, 5, 6, 7];
  return { 1: [3], 2: [1, 4], 3: [1, 3, 5], 4: [1, 3, 5, 7], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 7] }[perWeek] ?? [];
}

export type SeriesAccount = { id: string; platform: string; status: string; language: string | null };

/** Konten, die für eine Sprache infrage kommen: verbunden und nicht auf eine andere Sprache festgelegt. */
export function accountsFor<T extends SeriesAccount>(accounts: T[], language: SeriesLanguage): T[] {
  return accounts.filter((a) => a.status === 'connected' && (!a.language || a.language === language));
}

/** Konto an- oder abwählen; je Plattform höchstens eins. */
export function toggleAccount(selected: string[], account: SeriesAccount, all: SeriesAccount[]): string[] {
  if (selected.includes(account.id)) return selected.filter((id) => id !== account.id);
  const samePlatform = all.filter((a) => a.platform === account.platform).map((a) => a.id);
  return [...selected.filter((id) => !samePlatform.includes(id)), account.id];
}

const sourceSchema = z.object({
  titel: z.string(),
  url: z.url({ protocol: /^https?$/ }),
  hinweis: z.string().optional(),
  abgerufen: z.string().optional(),
});
export type Source = z.infer<typeof sourceSchema>;

/** Quellen einer Folge. Ein unlesbarer Eintrag fällt weg, die übrigen bleiben. */
export function sourcesOf(script: Json): Source[] {
  const parsed = z.object({ quellen: z.record(z.string(), z.unknown()) }).safeParse(script);
  if (!parsed.success) return [];
  return Object.values(parsed.data.quellen).flatMap((q) => {
    const source = sourceSchema.safeParse(q);
    return source.success ? [source.data] : [];
  });
}

export const voicesSchema = z.array(z.object({ id: z.string() }));
export const samplesSchema = z.partialRecord(z.enum(SERIES_LANGUAGES), z.string());

/** 1 → „001“, wie auf dem Kassenbon im Video */
export const episodeNumber = (n: number) => String(n).padStart(3, '0');
