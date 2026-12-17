import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { webAppUrl } from '@/lib/basePath';
import { requireSupabase } from '@/lib/supabase';

/** Schlüssel, die in der App gepflegt werden (Reihenfolge = Anzeige). */
export const APP_SECRET_NAMES = [
  'gemini_api_key',
  'apify_token',
  'pexels_api_key',
  'youtube_api_key',
  'instagram_app_id',
  'instagram_app_secret',
] as const;
export type AppSecretName = (typeof APP_SECRET_NAMES)[number];

export function useIsAdmin() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['is-admin', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('app_admins').select('user_id').maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },
  });
}

export function useAppSecrets(enabled: boolean) {
  return useQuery({
    queryKey: ['app-secrets'],
    enabled,
    queryFn: async () => {
      const { data, error } = await requireSupabase().from('app_secrets').select('name, hint, updated_at');
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.name, r]));
    },
  });
}

export function useSetAppSecret() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, value }: { name: AppSecretName; value: string }) => {
      const { error } = await requireSupabase().rpc('set_app_secret', { secret_name: name, secret_value: value });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['app-secrets'] }),
  });
}

export function useDeleteAppSecret() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: AppSecretName) => {
      const { error } = await requireSupabase().rpc('delete_app_secret', { secret_name: name });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['app-secrets'] }),
  });
}

export function useSocialAccounts() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['social-accounts', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('social_accounts')
        .select('id, platform, display_name, status, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Holt die Instagram-Anmelde-URL (signierter State) und leitet dorthin weiter. */
export function useConnectInstagram() {
  return useMutation({
    mutationFn: async () => {
      const returnTo = typeof window !== 'undefined' ? webAppUrl() : '';
      const { data, error } = await requireSupabase().functions.invoke<{ url?: string; error?: string }>(
        'instagram-oauth',
        { body: { returnTo } },
      );
      if (error) throw error;
      if (!data?.url) throw new Error(data?.error ?? 'no_url');
      window.location.assign(data.url);
    },
  });
}

export function useDisconnectAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await requireSupabase().from('social_accounts').delete().eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  });
}
