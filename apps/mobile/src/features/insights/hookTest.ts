/** Hook-Test (D-148): zwei Einstiege desselben Videos als Instagram-Testreels vergleichen. Ohne UI testbar. */
import type { InsightPost, Video } from './model';

/** Instagram liefert Zahlen bis zu 48 Stunden verspätet, vorher wäre der Vergleich geraten */
export const TEST_HOURS = 48;
/** Darunter entscheiden einzelne Zuschauer */
export const MIN_VIEWS = 100;
/** Ohne Wegwisch-Quote zählt die Sehdauer; für sie kennen wir keine Streuung, deshalb ein deutlicher Abstand */
const WATCH_GAP = 0.15;
/** Rund 90 % Sicherheit, dass der Unterschied kein Zufall ist */
const Z = 1.645;

export type Side = { name: 'A' | 'B'; post: InsightPost; video: Video | null };
export type HookTest = {
  /** Projekt, zugleich die Kennung der Kachel */
  id: string;
  title: string;
  at: string;
  a: Side;
  b: Side;
};
export type Verdict =
  | { state: 'running'; until: string }
  | { state: 'failed' | 'missing' | 'few' | 'tie' }
  | { state: 'winner'; winner: Side; by: 'skip' | 'watch' };

const startOf = (p: InsightPost) => p.published_at ?? p.created_at;

/** Je Projekt der jüngste Test, neueste zuerst. */
export function buildTests(videos: Video[], posts: InsightPost[]): HookTest[] {
  const videoOfPost = new Map(videos.flatMap((v) => (v.post_id ? [[v.post_id, v] as const] : [])));
  const tests = new Map<string, Partial<Record<'a' | 'b', InsightPost>>>();
  // Ein gelungener Beitrag geht vor einem gescheiterten Versuch
  const rank = (p: InsightPost) => (p.status === 'failed' ? 0 : 1);
  const sorted = [...posts].sort((x, y) => rank(y) - rank(x) || y.created_at.localeCompare(x.created_at));
  for (const p of sorted) {
    if (!p.project_id || (p.variant !== 'a' && p.variant !== 'b')) continue;
    const test = tests.get(p.project_id) ?? {};
    test[p.variant] ??= p;
    tests.set(p.project_id, test);
  }
  return [...tests]
    .flatMap(([id, { a, b }]): HookTest[] => {
      if (!a || !b) return [];
      const side = (name: Side['name'], post: InsightPost): Side => ({
        name,
        post,
        video: videoOfPost.get(post.id) ?? null,
      });
      const at = [startOf(a), startOf(b)].sort()[1] as string;
      return [{ id, title: a.projects?.title || '', at, a: side('A', a), b: side('B', b) }];
    })
    .sort((x, y) => y.at.localeCompare(x.at));
}

/** Was oben in der Übersicht steht: höchstens drei aus den letzten zwei Wochen. */
export const recentTests = (tests: HookTest[], now = Date.now()) =>
  tests.filter((x) => now - Date.parse(x.at) < 14 * 86_400_000).slice(0, 3);

export function judge({ a, b, at }: HookTest, now = Date.now()): Verdict {
  if (a.post.status === 'failed' || b.post.status === 'failed') return { state: 'failed' };
  const until = Date.parse(at) + TEST_HOURS * 3_600_000;
  if (now < until) return { state: 'running', until: new Date(until).toISOString() };
  const [va, vb] = [a.video, b.video];
  if (va?.views == null || vb?.views == null) return { state: 'missing' };
  if (Math.min(va.views, vb.views) < MIN_VIEWS) return { state: 'few' };
  if (va.skip_rate != null && vb.skip_rate != null) {
    const [pa, pb] = [va.skip_rate / 100, vb.skip_rate / 100];
    const p = (pa * va.views + pb * vb.views) / (va.views + vb.views);
    const error = Math.sqrt(p * (1 - p) * (1 / va.views + 1 / vb.views));
    if (Math.abs(pa - pb) <= Z * error) return { state: 'tie' };
    return { state: 'winner', winner: pa < pb ? a : b, by: 'skip' };
  }
  if (va.avg_watch_ms == null || vb.avg_watch_ms == null) return { state: 'missing' };
  const [low, high] = [va.avg_watch_ms, vb.avg_watch_ms].sort((x, y) => x - y) as [number, number];
  if (high < low * (1 + WATCH_GAP)) return { state: 'tie' };
  return { state: 'winner', winner: va.avg_watch_ms > vb.avg_watch_ms ? a : b, by: 'watch' };
}
