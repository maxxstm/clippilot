import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { useActiveBrandId } from '@/features/profile/api';
import type { TablesUpdate } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

import { buildCampaigns, type Campaign, type CampaignProject, type CampaignView, type Entry } from './model';

/** Alle Kampagnen der aktiven Nische samt Skripten, Videos und Einnahmen. */
export function useCampaigns() {
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['campaigns', brandId],
    enabled: Boolean(brandId),
    queryFn: async (): Promise<CampaignView[]> => {
      const db = requireSupabase();
      const { data: campaigns, error } = await db
        .from('campaigns')
        .select('*')
        .eq('brand_id', brandId as string)
        .order('created_at', { ascending: false });
      if (error) throw error;
      if (!campaigns.length) return [];
      const ids = campaigns.map((c) => c.id);
      const [ideas, projects] = await Promise.all([
        db.from('daily_ideas').select('id, title, campaign_id').in('campaign_id', ids).order('created_at'),
        db
          .from('projects')
          .select('id, title, status, output_path, idea_id, campaign_id, posts(id, platform, status, permalink)')
          .in('campaign_id', ids)
          .order('created_at', { ascending: false }),
      ]);
      const list = (projects.data ?? []) as CampaignProject[];
      const posts = list.flatMap((p) => p.posts.map((x) => x.id));
      const [entries, views] = posts.length
        ? await Promise.all([
            db.from('campaign_entries').select('post_id, submitted_at, paid').in('post_id', posts),
            db.from('social_videos').select('post_id, views').in('post_id', posts),
          ])
        : [
            { data: [] as Entry[], error: null },
            { data: [], error: null },
          ];
      const failed = ideas.error ?? projects.error ?? entries.error ?? views.error;
      if (failed) throw failed;
      return buildCampaigns({
        campaigns,
        ideas: ideas.data ?? [],
        projects: list,
        entries: entries.data ?? [],
        views: views.data ?? [],
      });
    },
  });
}

function useCampaignMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => queryClient.invalidateQueries({ queryKey: ['campaigns'] }) });
}

export type CampaignValues = Pick<
  Campaign,
  | 'program'
  | 'name'
  | 'url'
  | 'brief'
  | 'tags'
  | 'currency'
  | 'per_thousand'
  | 'per_video'
  | 'max_per_video'
  | 'ends_on'
>;

export function useSaveCampaign() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  return useCampaignMutation(async ({ id, ...values }: CampaignValues & { id?: string }): Promise<string> => {
    if (!session || !brandId) throw new Error('Keine Nische');
    const db = requireSupabase().from('campaigns');
    const { data, error } = await (
      id ? db.update(values).eq('id', id) : db.insert({ ...values, user_id: session.user.id, brand_id: brandId })
    )
      .select('id')
      .single();
    if (error) throw error;
    return data.id;
  });
}

export function useUpdateCampaign() {
  return useCampaignMutation(async ({ id, ...values }: { id: string } & TablesUpdate<'campaigns'>) => {
    const { error } = await requireSupabase().from('campaigns').update(values).eq('id', id);
    if (error) throw error;
  });
}

export function useDeleteCampaign() {
  return useCampaignMutation(async (id: string) => {
    const { error } = await requireSupabase().from('campaigns').delete().eq('id', id);
    if (error) throw error;
  });
}

/** Beim Anbieter eingereicht und was er gezahlt hat. */
export function useSaveEntry() {
  const { session } = useAuth();
  return useCampaignMutation(async (entry: { postId: string; submitted: boolean; paid: number | null }) => {
    const { error } = await requireSupabase()
      .from('campaign_entries')
      .upsert(
        {
          post_id: entry.postId,
          user_id: session?.user.id as string,
          submitted_at: entry.submitted ? new Date().toISOString() : null,
          paid: entry.paid,
        },
        { onConflict: 'post_id' },
      );
    if (error) throw error;
  });
}
