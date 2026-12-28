import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { signedVideoUrl } from '@/features/editor/api';
import { useActiveBrandId } from '@/features/profile/api';
import { useActiveBrand } from '@/features/profile/brands';
import { de } from '@/i18n/de';
import { en } from '@/i18n/en';
import { requireSupabase } from '@/lib/supabase';

import { samplesSchema, SERIES_TEMPLATES, voicesSchema, type SeriesLanguage, type SeriesTemplateId } from './model';

/** Vorlagen mit Autopilot, die für dieses Konto freigeschaltet sind, in der Reihenfolge der App */
export function useSeriesTemplates() {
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
      return SERIES_TEMPLATES.flatMap((id) => {
        const row = data.find((r) => r.id === id);
        return row
          ? [{ id, voices: voicesSchema.parse(row.voices), samples: samplesSchema.catch({}).parse(row.samples) }]
          : [];
      });
    },
  });
}

/** Alle Serien der aktiven Nische, höchstens eine je Vorlage */
function useBrandSeries() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['series', brandId],
    enabled: Boolean(session && brandId),
    retry: false,
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('series')
        .select(
          'id, template_id, active, mode, post_time, weekdays, series_channels(language, voice_id, series_accounts(social_account_id))',
        )
        .eq('brand_id', brandId as string);
      if (error) throw error;
      return data;
    },
  });
}

let picked: SeriesTemplateId | null = null;
const listeners = new Set<() => void>();
/** Die auf dem Autopilot-Bildschirm gewählte Vorlage, gilt bis zum Schließen der App */
export function pickTemplate(id: SeriesTemplateId) {
  picked = id;
  listeners.forEach((l) => l());
}
function usePicked() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => picked,
    () => picked,
  );
}

/** Die gerade betrachtete Vorlage: die gewählte, sonst die mit eingerichteter Serie, sonst die zur Nische passende. */
export function useSeriesTemplate() {
  const templates = useSeriesTemplates();
  const series = useBrandSeries();
  const choice = usePicked();
  const { brand } = useActiveBrand();
  const all = templates.data;
  const data =
    all &&
    (all.find((x) => x.id === choice) ??
      all.find((x) => series.data?.some((s) => s.template_id === x.id)) ??
      // Eine mit der Vorlage angelegte Nische beginnt bei ihrer eigenen
      all.find((x) => [de, en].some((texts) => texts.formats.presets[x.id].niche === brand?.niche)) ??
      all[0] ??
      null);
  return { data, isError: templates.isError, isSuccess: templates.isSuccess, refetch: templates.refetch };
}

/** Autopilot der aktiven Nische für die betrachtete Vorlage, null = noch nicht eingerichtet */
export function useSeries() {
  const template = useSeriesTemplate();
  const series = useBrandSeries();
  const id = template.data?.id;
  return {
    data: series.data && id ? (series.data.find((s) => s.template_id === id) ?? null) : undefined,
    isError: series.isError,
    isPending: series.isPending || !id,
    refetch: series.refetch,
  };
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
        .select('id, title, status, brief, facts, checked_at, error')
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
