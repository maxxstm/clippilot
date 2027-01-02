import type { SupabaseClient } from '@supabase/supabase-js';

import { learn, LEARNING_ROWS, type LearningRow } from './learning.ts';
import type { OwnVideos } from './types.ts';

/**
 * Stärkste und schwächste eigene Videos aus den Insights (D-096). Bei Videos aus Max Media AI kommt der Hook der
 * ursprünglichen Idee dazu. Fehler (z. B. Tabelle fehlt noch) heißt: Ideen ohne diesen Hinweis.
 */
export async function loadOwnVideos(admin: SupabaseClient, userId: string): Promise<OwnVideos> {
  const { data, error } = await admin
    .from('social_videos')
    .select('group_id, platform, title, caption, published_at, views, likes, comments, shares, saves')
    .eq('user_id', userId)
    .not('views', 'is', null)
    // Testreels erreichen nur Nicht-Follower und wären sonst immer die schwächsten (D-148)
    .eq('trial', false)
    .order('published_at', { ascending: false })
    .limit(LEARNING_ROWS);
  const { best, weak } = learn(error ? [] : ((data ?? []) as LearningRow[]));
  const ids = [...best, ...weak].map((v) => v.groupId);
  const hooks = new Map<string, string>();
  if (ids.length) {
    // Bei Videos aus Max Media AI ist die Gruppe das Projekt
    const { data: projects } = await admin
      .from('projects')
      .select('id, daily_ideas(hook)')
      .eq('user_id', userId)
      .in('id', ids);
    for (const p of (projects ?? []) as unknown as { id: string; daily_ideas: { hook: string } | null }[])
      if (p.daily_ideas) hooks.set(p.id, p.daily_ideas.hook);
  }
  const withHook = ({ groupId, ...video }: (typeof best)[number]) => ({ ...video, hook: hooks.get(groupId) ?? null });
  return { ownBest: best.map(withHook), ownWeak: weak.map(withHook) };
}
