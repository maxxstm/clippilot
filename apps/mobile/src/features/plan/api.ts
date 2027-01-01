import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { berlinDate } from '@/features/ideas/date';
import { useActiveBrandId } from '@/features/profile/api';
import { requireSupabase } from '@/lib/supabase';

import { fillWeek, type Fill, type FillEntry, type FillIdea, type Placement } from './fill';
import { parseTime, type PlanEntry } from './model';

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

/** So weit zurück gelten Ideen noch als frisch genug zum Einplanen */
const IDEA_DAYS = 7;

export type Filled = { reason: Fill['reason']; days: string[]; moved: string[]; added: string[] };

/** Freie Tage der nächsten Woche mit Gemerktem und Ideen füllen (D-118). */
export function useFillWeek() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      today: string;
      taken: ReadonlySet<string>;
      entries: FillEntry[];
      perWeek: number;
      bestTime: string | null;
    }): Promise<Filled> => {
      if (!session || !brandId) throw new Error('Keine Nische');
      const sb = requireSupabase();
      const since = berlinDate(new Date(Date.now() - IDEA_DAYS * 86_400_000));
      const { data: ideas, error } = await sb
        .from('daily_ideas')
        .select('id, title, status, idea_date, position, best_time')
        .eq('brand_id', brandId)
        .gte('idea_date', since);
      if (error) throw error;
      const { placements, reason } = fillWeek({
        ...input,
        ideas: ideas as FillIdea[],
        timeOf: (i) => parseTime(i.best_time),
      });

      const moved: string[] = [];
      const fresh = placements.filter((p): p is Placement & { kind: 'idea' } => p.kind === 'idea');
      for (const p of placements) {
        if (p.kind !== 'entry') continue;
        const { error: failed } = await sb
          .from('content_plan')
          .update({ planned_on: p.day, planned_time: p.time })
          .eq('id', p.entryId);
        if (failed) throw failed;
        moved.push(p.entryId);
      }
      let added: string[] = [];
      if (fresh.length) {
        const { data, error: failed } = await sb
          .from('content_plan')
          .insert(
            fresh.map((p) => ({
              user_id: session.user.id,
              brand_id: brandId,
              title: p.title.slice(0, 300),
              idea_id: p.ideaId,
              planned_on: p.day,
              planned_time: p.time,
            })),
          )
          .select('id');
        if (failed) throw failed;
        added = data.map((row) => row.id);
      }
      return { reason, days: placements.map((p) => p.day), moved, added };
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['plan'] }),
  });
}

/** Zurücknehmen: Gemerktes verliert nur den Termin, neu Angelegtes verschwindet wieder. */
export function useUndoFill() {
  return usePlanMutation(async ({ moved, added }: Pick<Filled, 'moved' | 'added'>) => {
    const sb = requireSupabase();
    if (moved.length) {
      const { error } = await sb.from('content_plan').update({ planned_on: null, planned_time: null }).in('id', moved);
      if (error) throw error;
    }
    if (added.length) {
      const { error } = await sb.from('content_plan').delete().in('id', added);
      if (error) throw error;
    }
  });
}
