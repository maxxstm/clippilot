import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { profileQueryKey, useProfile } from '@/features/profile/api';
import type { ProfileRow } from '@/features/profile/schema';
import { useSocialAccounts } from '@/features/settings/api';
import { requireSupabase } from '@/lib/supabase';

/**
 * Das Hauptkonto (D-104). `missing` = mehrere Konten, aber keins gewählt. Bei nur einem setzt es die Datenbank.
 */
export function useMainAccount() {
  const profile = useProfile();
  const social = useSocialAccounts();
  const connected = (social.data ?? []).filter((a) => a.status === 'connected');
  const mainId = profile.data?.main_account_id;
  return { mainId, connected, missing: mainId === null && connected.length > 1 };
}

export function useSetMainAccount() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (accountId: string | null) => {
      const { data, error } = await requireSupabase()
        .from('profiles')
        .update({ main_account_id: accountId })
        .eq('user_id', userId as string)
        .select('*')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (profile) => queryClient.setQueryData<ProfileRow>(profileQueryKey(userId), profile),
  });
}
