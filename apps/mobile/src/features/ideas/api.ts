import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useEffect, useRef } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useActiveBrandId } from '@/features/profile/api';
import { requireSupabase } from '@/lib/supabase';

import { berlinDate } from './date';
import { isAiBusy, type Idea, type IdeaStatus } from './model';
import { postingStats, type IdeaProject } from './progress';
import { sourceMedia } from './reel';

const SELECT =
  '*, idea_references(id, url, platform, creator_handle, why_it_works, is_source, title, view_count, like_count, comment_count, share_count, video_url, thumbnail_url)';

export const todayIdeasKey = (brandId: string | undefined, date: string) => ['ideas', brandId, date] as const;

/** true = nach dem Onboarding zuerst groß die erste Idee zeigen */
export const firstIdeaKey = ['first-idea'] as const;

export function useFirstIdeaIntro(): [boolean, () => void] {
  const queryClient = useQueryClient();
  const { data } = useQuery<boolean>({ queryKey: firstIdeaKey, queryFn: skipToken });
  return [data === true, () => queryClient.setQueryData(firstIdeaKey, false)];
}

export function useTodayIdeas() {
  const { session } = useAuth();
  const brandId = useActiveBrandId();
  const date = berlinDate();
  return useQuery({
    queryKey: todayIdeasKey(brandId, date),
    enabled: Boolean(session && brandId),
    queryFn: async (): Promise<Idea[]> => {
      const { data, error } = await requireSupabase()
        .from('daily_ideas')
        .select(SELECT)
        .eq('brand_id', brandId as string)
        .eq('idea_date', date)
        .order('position', { nullsFirst: false })
        .order('created_at');
      if (error) throw error;
      return (data ?? []) as Idea[];
    },
    // KI war überlastet: jede Minute nachsehen, ob der Server die Beispiel-Ideen ersetzt hat (D-080)
    refetchInterval: ({ state }) => (isAiBusy((state.data ?? []).filter((i) => i.source === 'daily')) ? 60_000 : false),
  });
}

export function useIdea(id: string | undefined) {
  return useQuery({
    queryKey: ['idea', id],
    enabled: Boolean(id),
    queryFn: async (): Promise<Idea | null> => {
      const { data, error } = await requireSupabase()
        .from('daily_ideas')
        .select(SELECT)
        .eq('id', id as string)
        .maybeSingle();
      if (error) throw error;
      return data as Idea | null;
    },
  });
}

/** Erzeugt die heutigen Ideen sofort (Edge Function, idempotent) – z. B. direkt nach dem Onboarding. */
export function useGenerateIdeas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ replaceDemo = false }: { replaceDemo?: boolean } = {}) => {
      const { error } = await requireSupabase().functions.invoke('generate-daily-ideas', { body: { replaceDemo } });
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['ideas'] }),
  });
}

/**
 * Tagesideen ohne Bild oder Video einmal pro App-Start nachrüsten lassen (D-060), ohne die Karten zu blockieren.
 * Nicht für Ideen mit Vorlagen-Video, die haben ihr Motiv schon.
 */
export function useMissingCovers(ideas: Idea[]) {
  const queryClient = useQueryClient();
  const asked = useRef('');
  const missing = ideas.filter((i) => !i.cover_image_url && !i.cover_video_url && !sourceMedia(i.idea_references));
  const key = missing.map((i) => i.id).join();
  useEffect(() => {
    if (!key || asked.current === key) return;
    asked.current = key;
    void requireSupabase()
      .functions.invoke<{ covers?: number }>('generate-daily-ideas', { body: {} })
      .then(({ data }) => (data?.covers ? queryClient.invalidateQueries({ queryKey: ['ideas'] }) : undefined))
      // Ohne Bild bleibt die farbige Karte, das ist kein Fehler für den Nutzer
      .catch(() => undefined);
  }, [key, queryClient]);
}

export function useSetIdeaStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: IdeaStatus }) => {
      const { error } = await requireSupabase().from('daily_ideas').update({ status }).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, status }) => {
      // Optimistisches Update für schnelles Feedback
      queryClient.setQueriesData<Idea[]>({ queryKey: ['ideas'] }, (old) =>
        old?.map((i) => (i.id === id ? { ...i, status } : i)),
      );
      queryClient.setQueryData<Idea | null>(['idea', id], (old) => (old ? { ...old, status } : old));
    },
    onSettled: (_d, _e, { id }) => {
      void queryClient.invalidateQueries({ queryKey: ['ideas'] });
      void queryClient.invalidateQueries({ queryKey: ['idea', id] });
    },
  });
}

/** Anderen Hook übernehmen; steht der alte wörtlich im Skript, wandert der neue mit (D-085). */
export function useSetIdeaHook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ idea, hook }: { idea: Pick<Idea, 'id' | 'hook' | 'script'>; hook: string }) => {
      const { error } = await requireSupabase()
        .from('daily_ideas')
        .update({ hook, script: idea.script.replace(idea.hook, () => hook) })
        .eq('id', idea.id);
      if (error) throw error;
    },
    onSettled: (_d, _e, { idea }) => {
      void queryClient.invalidateQueries({ queryKey: ['ideas'] });
      void queryClient.invalidateQueries({ queryKey: ['idea', idea.id] });
    },
  });
}

/** Projekte zu den Ideen der aktiven Marke – daraus berechnet sich der Fortschritt pro Idee. */
export function useIdeaProjects(ideaIds: string[]) {
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['projects', brandId, 'by-idea', ideaIds.join(',')],
    enabled: Boolean(brandId) && ideaIds.length > 0,
    queryFn: async (): Promise<IdeaProject[]> => {
      const { data, error } = await requireSupabase()
        .from('projects')
        .select('id, idea_id, output_path, timeline_json, created_at, posts(status)')
        .in('idea_id', ideaIds)
        .neq('status', 'archived');
      if (error) throw error;
      return (data ?? []) as IdeaProject[];
    },
  });
}

/** Streak und Posts dieser Woche für die aktive Marke. */
export function usePostingStats() {
  const brandId = useActiveBrandId();
  return useQuery({
    queryKey: ['posts', brandId, 'stats'],
    enabled: Boolean(brandId),
    queryFn: async () => {
      const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
      const { data, error } = await requireSupabase()
        .from('posts')
        .select('published_at')
        .eq('brand_id', brandId as string)
        .eq('status', 'published')
        .gte('published_at', since);
      if (error) throw error;
      return postingStats((data ?? []).flatMap((p) => (p.published_at ? [p.published_at] : [])));
    },
  });
}

/** Was zum Limit zu sagen ist; coinPrice nur, wenn es mit Münzen weitergeht */
export type IdeaLimit = { resetsAt: string | null; coinPrice: number | null; coins: number };

export class CustomIdeaError extends Error {
  constructor(
    readonly code: 'limit_reached' | 'failed',
    readonly info: IdeaLimit | null = null,
  ) {
    super(code);
  }
}

/** "Eigene Idee": Thema eintippen, die KI baut eine komplette Idee (Edge Function create-custom-idea). */
export function useCreateCustomIdea() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: string | { topic: string; coins: true } | { trendId: string } | { campaignId: string },
    ): Promise<string> => {
      const { data, error } = await requireSupabase().functions.invoke<{ id: string }>('create-custom-idea', {
        body: typeof input === 'string' ? { topic: input } : input,
      });
      if (error) {
        const res = (error as { context?: Response }).context;
        if (res?.status !== 429) throw new CustomIdeaError('failed');
        const body = (await res.json?.().catch(() => null)) as { info?: IdeaLimit } | null;
        throw new CustomIdeaError('limit_reached', body?.info ?? null);
      }
      if (!data?.id) throw new CustomIdeaError('failed');
      return data.id;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['billing'] });
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      return queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}
