import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import { buildTests, type HookTest } from './hookTest';
import { buildTiles, type Account, type Day, type InsightPost, type Tile, type Video } from './model';

const VIDEO_FIELDS =
  'id, post_id, group_id, social_account_id, platform, title, caption, permalink, cover_url, published_at, synced_at, views, likes, comments, shares, saves, reach, avg_watch_ms, skip_rate, trial';
const POST_FIELDS =
  'id, project_id, social_account_id, platform, status, caption, permalink, published_at, created_at, error, variant, hook, brands(is_demo), projects(title, cover:timeline_json->>cover)';

export type Insights = {
  tiles: Tile[];
  tests: HookTest[];
  videos: Video[];
  accounts: Account[];
  syncedAt: string | null;
};

/** Alle Videos aller Nischen, denn die verbundenen Konten gehören dem Nutzer und nicht einer Nische. */
export function useInsights() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['insights', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Insights> => {
      const db = requireSupabase();
      const [videos, posts, accounts] = await Promise.all([
        db.from('social_videos').select(VIDEO_FIELDS).order('published_at', { ascending: false }).limit(500),
        db
          .from('posts')
          .select(POST_FIELDS)
          .neq('status', 'planned')
          .order('created_at', { ascending: false })
          .limit(500),
        db.from('social_accounts').select('id, platform, display_name, status, insights_error, insights_synced_at'),
      ]);
      const error = videos.error ?? posts.error ?? accounts.error;
      if (error) throw error;
      const own = (posts.data ?? []).filter((p) => !p.brands?.is_demo);
      return {
        tests: buildTests((videos.data ?? []) as Video[], own as InsightPost[]),
        tiles: buildTiles((videos.data ?? []) as Video[], own as InsightPost[], accounts.data ?? []),
        videos: (videos.data ?? []) as Video[],
        accounts: accounts.data ?? [],
        syncedAt:
          (videos.data ?? [])
            .map((v) => v.synced_at)
            .sort()
            .at(-1) ?? null,
      };
    },
  });
}

/** Holt beim Öffnen frische Zahlen von den Plattformen; der Server lässt das je Konto alle zehn Minuten zu. */
export function useSyncInsights() {
  const { session } = useAuth();
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['insights-sync', session?.user.id],
    enabled: Boolean(session),
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const result = await invokeFunction<{ synced: number; failed: number }>('sync-insights', {});
      await qc.invalidateQueries({ queryKey: ['insights'] });
      return result;
    },
  });
}

export function useVideoDays(videoIds: string[]) {
  return useQuery({
    queryKey: ['insights', 'days', ...videoIds],
    enabled: videoIds.length > 0,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('social_video_days')
        .select('video_id, day, views')
        .in('video_id', videoIds)
        .order('day', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Tagesstände aller Videos der letzten drei Wochen für den Wochenrückblick (D-119). */
export function useRecentDays() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: ['insights', 'recent-days', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Day[]> => {
      const since = new Date(Date.now() - 21 * 86_400_000).toISOString().slice(0, 10);
      // Neueste zuerst: Liefert der Server weniger als alles, fehlt nur die Vorwoche
      const { data, error } = await requireSupabase()
        .from('social_video_days')
        .select('video_id, day, views')
        .gte('day', since)
        .order('day', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}
