import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useActiveBrandId } from '@/features/profile/api';
import { requireSupabase } from '@/lib/supabase';

import type { PlanEntry } from './model';

/** Was man merken oder einplanen kann: eine Idee, ein Reel oder eine eigene Notiz. */
export type PlanSource = { title: string; ideaId?: string; reel?: { url: string; creator: string | null } };
export type PlanDate = { planned_on: string | null; planned_time: string | null };

/** Alle gemerkten und eingeplanten Einträge der aktiven Nische. */
export function usePlan() {
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['plan', brandId],
    enabled: Boolean(brandId),
    queryFn: async (): Promise<PlanEntry[]> => {
      const { data, error } = await requireSupabase()
        .from('content_plan')
        .select('*')
        .eq('brand_id', brandId as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

/** Eintrag zu einer Idee oder einem Reel, falls schon gemerkt. */
export function usePlanEntry(source: PlanSource) {
  const plan = usePlan();
  const entry = plan.data?.find((e) =>
    source.ideaId ? e.idea_id === source.ideaId : !!source.reel && e.reel_url === source.reel.url,
  );
  return { entry, isPending: plan.isPending };
}

function usePlanMutation<T>(mutationFn: (input: T) => Promise<void>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => queryClient.invalidateQueries({ queryKey: ['plan'] }) });
}

/** Neu merken; mit Datum landet der Eintrag gleich im Kalender. */
export function useAddToPlan() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  return usePlanMutation(async ({ title, ideaId, reel, ...date }: PlanSource & Partial<PlanDate>) => {
    if (!session || !brandId) throw new Error('Keine Nische');
    const { error } = await requireSupabase()
      .from('content_plan')
      .insert({
        user_id: session.user.id,
        brand_id: brandId,
        title: title.trim().slice(0, 300),
        idea_id: ideaId ?? null,
        reel_url: reel?.url ?? null,
        reel_creator: reel?.creator ?? null,
        ...date,
      });
    // 23505: schon gemerkt, zum Beispiel nach einem doppelten Tipp
    if (error && error.code !== '23505') throw error;
  });
}

export function useUpdatePlan() {
  return usePlanMutation(
    async ({ id, ...values }: { id: string } & Partial<PlanDate & Pick<PlanEntry, 'done_at' | 'title'>>) => {
      const { error } = await requireSupabase().from('content_plan').update(values).eq('id', id);
      if (error) throw error;
    },
  );
}

export function useRemoveFromPlan() {
  return usePlanMutation(async (id: string) => {
    const { error } = await requireSupabase().from('content_plan').delete().eq('id', id);
    if (error) throw error;
  });
}
