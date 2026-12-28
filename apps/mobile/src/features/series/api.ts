import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { signedVideoUrl } from '@/features/editor/api';
import { useActiveBrandId } from '@/features/profile/api';
import { requireSupabase } from '@/lib/supabase';

import { samplesSchema, SERIES_TEMPLATES, voicesSchema, type SeriesLanguage } from './model';

/** Vorlage mit Autopilot. Leer, solange sie für dieses Konto nicht freigeschaltet ist. */
export function useSeriesTemplate() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['series-template', session?.user.id],
    enabled: Boolean(session),
    staleTime: Infinity,
    // Ohne die Tabelle (App neuer als Datenbank) bleibt der Autopilot einfach verborgen
    retry: false,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('format_templates').select('id, voices, samples');
      if (error) throw error;
      for (const id of SERIES_TEMPLATES) {
        const row = data.find((r) => r.id === id);
        if (row)
          return { id, voices: voicesSchema.parse(row.voices), samples: samplesSchema.catch({}).parse(row.samples) };
      }
      return null;
    },
  });
}

/** Autopilot der aktiven Nische, null = noch nicht eingerichtet */
export function useSeries() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  const template = useSeriesTemplate();
  const templateId = template.data?.id;
  return useQuery({
    queryKey: ['series', brandId],
    enabled: Boolean(session && brandId && templateId),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('series')
        .select(
          'id, active, mode, post_time, weekdays, series_channels(language, voice_id, series_accounts(social_account_id))',
        )
        .eq('brand_id', brandId as string)
        .eq('template_id', templateId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

const EPISODE_FIELDS =
  'id, number, title, status, scheduled_at, approved_at, error, episode_variants(id, language, status, attempts, take, report, projects(output_path, caption), render_jobs(progress))';

/** Offene und die letzten Folgen. Solange etwas entsteht, alle 15 Sekunden neu. */
export function useEpisodes(seriesId: string | undefined) {
  return useQuery({
    queryKey: ['episodes', seriesId],
    enabled: Boolean(seriesId),
    refetchInterval: (q) => (q.state.data?.some((e) => e.status === 'producing') ? 15_000 : false),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('episodes')
        .select(EPISODE_FIELDS)
        .eq('series_id', seriesId as string)
        .neq('status', 'discarded')
        .order('number', { ascending: false })
        .limit(60);
      if (error) throw error;
      return data;
    },
  });
}
export type Episode = NonNullable<ReturnType<typeof useEpisodes>['data']>[number];

export function useEpisode(id: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['episode', id],
    enabled: Boolean(session && id),
    refetchInterval: (q) => (q.state.data?.status === 'producing' ? 15_000 : false),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('episodes')
        .select(`script, ${EPISODE_FIELDS}` as `script, ${typeof EPISODE_FIELDS}`)
        .eq('id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/** Vorschläge und freigegebene Themen. Solange Quellen nachgelesen werden, alle 30 Sekunden neu. */
export function useTopics(seriesId: string | undefined) {
  return useQuery({
    queryKey: ['series-topics', seriesId],
    enabled: Boolean(seriesId),
    refetchInterval: (q) => (q.state.data?.some((x) => x.status === 'proposed' && !x.checked_at) ? 30_000 : false),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('series_topics')
        .select('id, title, status, facts, checked_at, error')
        .eq('series_id', seriesId as string)
        .in('status', ['proposed', 'verified'])
        .order('created_at');
      if (error) throw error;
      return data;
    },
  });
}

/** Adresse eines Videos aus dem privaten Bucket, eine Stunde gültig */
export function useVideoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['video-url', path],
    enabled: Boolean(path),
    staleTime: 50 * 60_000,
    queryFn: () => signedVideoUrl(path as string),
  });
}

function useSeriesMutation<T, R>(mutationFn: (input: T) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () =>
      Promise.all(
        ['series', 'series-topics', 'episodes', 'episode', 'posts'].map((k) => qc.invalidateQueries({ queryKey: [k] })),
      ),
  });
}

export type SeriesInput = {
  brandId: string;
  templateId: string;
  weekdays: number[];
  time: string;
  mode: 'review' | 'auto';
  channels: { language: SeriesLanguage; voice: string; accounts: string[] }[];
};

export const useSaveSeries = () =>
  useSeriesMutation(async (s: SeriesInput) => {
    const { error } = await requireSupabase().rpc('save_series', {
      p_brand: s.brandId,
      p_template: s.templateId,
      p_weekdays: s.weekdays,
      p_time: s.time,
      p_mode: s.mode,
      p_channels: s.channels,
    });
    if (error) throw error;
  });

export const useSetSeriesActive = () =>
  useSeriesMutation(async (p: { id: string; active: boolean }) => {
    const { error } = await requireSupabase().rpc('set_series_active', { p_series: p.id, p_active: p.active });
    if (error) throw error;
  });

export const useDecideEpisode = () =>
  useSeriesMutation(async (p: { id: string; action: 'approve' | 'discard' | 'regenerate' }) => {
    const { error } = await requireSupabase().rpc('decide_episode', { p_episode: p.id, p_action: p.action });
    if (error) throw error;
  });

export const useDecideTopic = () =>
  useSeriesMutation(async (p: { id: string; action: 'approve' | 'reject' }) => {
    const { error } = await requireSupabase().rpc('decide_topic', { p_topic: p.id, p_action: p.action });
    if (error) throw error;
  });
