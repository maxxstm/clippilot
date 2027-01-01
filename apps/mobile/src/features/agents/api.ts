import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';

import { useAuth } from '@/features/auth/AuthProvider';
import { requireSupabase } from '@/lib/supabase';

export type PostMode = 'review' | 'direct';

export function useAgentKeys() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['agent-keys', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('api_keys')
        .select('id, name, key_prefix, post_mode, scopes, last_used_at')
        .is('revoked_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      // Der Schlüssel des Render-Dienstes gehört nicht hierher
      return (data ?? []).filter((k) => k.scopes.includes('posts:write'));
    },
  });
}

/** Alle Aufträge der Agents, neueste zuerst, samt Video und Stand des Beitrags. */
export function useSubmissions() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['agent-submissions', session?.user.id],
    enabled: Boolean(session),
    refetchInterval: 30_000,
    queryFn: async () => {
      const db = requireSupabase();
      const { data, error } = await db
        .from('agent_submissions')
        .select('id, project_id, platform, caption, publish_at, status, post_id, error, created_at')
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      const rows = data ?? [];
      if (!rows.length) return [];
      const ids = (pick: (r: (typeof rows)[number]) => string | null) => rows.flatMap((r) => pick(r) ?? []);
      const [projects, posts] = await Promise.all([
        db
          .from('projects')
          .select('id, title, output_path')
          .in(
            'id',
            ids((r) => r.project_id),
          ),
        db
          .from('posts')
          .select('id, status')
          .in(
            'id',
            ids((r) => r.post_id),
          ),
      ]);
      return rows.map((r) => ({
        ...r,
        project: projects.data?.find((p) => p.id === r.project_id),
        postStatus: posts.data?.find((p) => p.id === r.post_id)?.status ?? null,
      }));
    },
  });
}
export type Submission = NonNullable<ReturnType<typeof useSubmissions>['data']>[number];

/** Anlegen gibt den Schlüssel genau einmal zurück; gespeichert ist nur sein Hash. */
export function useCreateAgentKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, mode }: { name: string; mode: PostMode }) => {
      const { data, error } = await requireSupabase().rpc('create_agent_key', { p_name: name, p_post_mode: mode });
      if (error || !data) throw error ?? new Error('no_key');
      return data;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['agent-keys'] }),
  });
}

export function useUpdateAgentKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: { id: string; post_mode?: PostMode; revoked_at?: string }) => {
      const { error } = await requireSupabase().from('api_keys').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['agent-keys'] }),
  });
}

export function useDecide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; decision: 'approve' | 'reject'; caption?: string }) => {
      const { error } = await requireSupabase().functions.invoke('agent/app/decide', { body: input });
      if (!error) return;
      const body =
        error instanceof FunctionsHttpError
          ? ((await (error.context as Response).json().catch(() => null)) as { error?: string } | null)
          : null;
      throw new Error(body?.error ?? 'failed');
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['agent-submissions'] });
      void qc.invalidateQueries({ queryKey: ['posts'] });
    },
  });
}
