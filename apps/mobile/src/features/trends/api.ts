import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { berlinDate } from '@/features/ideas/date';
import { useActiveBrandId } from '@/features/profile/api';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import type { Trend } from './model';

/** Die zuletzt gefundenen Trends der aktiven Nische (heute, sonst vom letzten Lauf). */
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
        .order('found_on', { ascending: false })
        .order('rank')
        .limit(12);
      if (error) throw error;
      return data.filter((t) => t.found_on === data[0]?.found_on);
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

type Research = { status: string; trends: number; attached: number };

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
  const { trends = 0, attached = 0 } = query.data ?? {};
  useEffect(() => {
    if (trends) void queryClient.invalidateQueries({ queryKey: ['trends'] });
    if (attached) void queryClient.invalidateQueries({ queryKey: ['ideas'] });
  }, [trends, attached, queryClient]);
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
