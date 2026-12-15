import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { requireSupabase } from '@/lib/supabase';

import { toProfileUpdate, type ProfileFormOutput, type ProfileRow } from './schema';

export const profileQueryKey = (userId: string | undefined) => ['profile', userId] as const;

export function useProfile() {
  const { session } = useAuth();
  const userId = session?.user.id;
  return useQuery({
    queryKey: profileQueryKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<ProfileRow | null> => {
      const { data, error } = await requireSupabase()
        .from('profiles')
        .select('*')
        .eq('user_id', userId as string)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useSaveProfile() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ data, completeOnboarding }: { data: ProfileFormOutput; completeOnboarding?: boolean }) => {
      if (!userId) throw new Error('Nicht angemeldet');
      const update = toProfileUpdate(data);
      if (completeOnboarding) update.onboarding_completed_at = new Date().toISOString();
      const { data: row, error } = await requireSupabase()
        .from('profiles')
        .update(update)
        .eq('user_id', userId)
        .select('*')
        .single();
      if (error) throw error;
      return row;
    },
    onSuccess: (row) => {
      queryClient.setQueryData(profileQueryKey(userId), row);
    },
  });
}
