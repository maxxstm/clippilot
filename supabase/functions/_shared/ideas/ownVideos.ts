import type { SupabaseClient } from '@supabase/supabase-js';

import type { OwnVideo } from './types.ts';

/** Erst ab so vielen Videos mit Zahlen ist „das Beste“ mehr als Zufall */
const MIN_VIDEOS = 5;
const TOP = 3;

export type VideoRow = { title: string | null; caption: string | null; views: number | null };

/** Die stärksten eigenen Videos aus den Insights, je Titel nur einmal (dasselbe Video läuft oft auf mehreren Plattformen). */
export function pickBest(rows: VideoRow[]): OwnVideo[] {
  const named = rows.flatMap((r) => {
    const title = (r.title || r.caption || '').split('\n')[0]?.trim() ?? '';
    return title && r.views ? [{ title, views: r.views }] : [];
  });
  const unique = new Map<string, OwnVideo>();
  for (const v of named.sort((a, b) => b.views - a.views))
    if (!unique.has(v.title.toLowerCase())) unique.set(v.title.toLowerCase(), v);
  return unique.size < MIN_VIDEOS ? [] : [...unique.values()].slice(0, TOP);
}

/** Fehler (z. B. Tabelle fehlt noch) heißt: Ideen ohne diesen Hinweis. */
export async function loadOwnBest(admin: SupabaseClient, userId: string): Promise<OwnVideo[]> {
  const { data, error } = await admin
    .from('social_videos')
    .select('title, caption, views')
    .eq('user_id', userId)
    .not('views', 'is', null)
    .order('views', { ascending: false })
    .limit(30);
  return error ? [] : pickBest((data ?? []) as VideoRow[]);
}
