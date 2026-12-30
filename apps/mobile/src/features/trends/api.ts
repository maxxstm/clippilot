import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { berlinDate } from '@/features/ideas/date';
import { useActiveBrandId } from '@/features/profile/api';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import { toTopic, type Topic, type Trend } from './model';

/** Nur bewiesene Reichweite (D-068), gleiche Grenzen wie PROVEN_FILTER in supabase/functions/_shared/ideas/apifySource.ts. */
const PROVEN_FILTER =
  'and(like_count.gte.10000,or(view_count.is.null,view_count.gte.100000)),and(like_count.is.null,view_count.gte.500000)';

/** Die zuletzt gefundenen Trends der aktiven Nische (neueste zuerst, frühere Hits danach). */
export function useTrends() {
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['trends', brandId],
    enabled: Boolean(brandId),
    queryFn: async (): Promise<Trend[]> => {
      const { data, error } = await requireSupabase()
        .from('trend_reels')
        .select('*')
        .eq('brand_id', brandId as string)
        .or(PROVEN_FILTER)
        .order('found_on', { ascending: false })
        .order('rank')
        .limit(24);
      if (error) throw error;
      return data;
    },
  });
}

export function useTrend(id: string | undefined) {
  return useQuery({
    queryKey: ['trend', id],
    enabled: Boolean(id),
    queryFn: async (): Promise<Trend | null> => {
      const { data, error } = await requireSupabase()
        .from('trend_reels')
        .select('*')
        .eq('id', id as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

type Research = { status: string; trends: number; attached: number; topics?: number };

/**
 * Stößt die heutige Trend-Suche an, falls sie noch nicht lief (sonst macht das der Cron um 03:30 UTC).
 * Der Server sucht höchstens einmal pro Tag; weitere Aufrufe kosten nichts.
 */
export function useDailyResearch(enabled = true) {
  const brandId = useActiveBrandId();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['trend-research', brandId, berlinDate()],
    enabled: Boolean(brandId) && enabled,
    staleTime: Infinity,
    retry: false,
    queryFn: () => invokeFunction<Research>('research-trends', {}),
  });
  const { trends = 0, attached = 0, topics = 0 } = query.data ?? {};
  useEffect(() => {
    if (trends) void queryClient.invalidateQueries({ queryKey: ['trends'] });
    if (topics) void queryClient.invalidateQueries({ queryKey: ['trend-topics'] });
    if (attached) void queryClient.invalidateQueries({ queryKey: ['ideas'] });
  }, [trends, attached, topics, queryClient]);
  return query;
}

export function useSaveTrendTags(brandId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (trend_tags: string[]) => {
      const { error } = await requireSupabase().from('brands').update({ trend_tags }).eq('id', brandId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['trend-research'] });
      return queryClient.invalidateQueries({ queryKey: ['brands'] });
    },
  });
}

/** Die gebündelten Trends der aktiven Nische, #1 zuerst (D-107). */
export function useTopics() {
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['trend-topics', brandId],
    enabled: Boolean(brandId),
    queryFn: async (): Promise<Topic[]> => {
      const { data, error } = await requireSupabase()
        .from('trend_topics')
        .select('*')
        .eq('brand_id', brandId as string)
        .order('rank');
      if (error) throw error;
      return data.map(toTopic);
    },
  });
}
