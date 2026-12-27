import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { requireSupabase } from '@/lib/supabase';

import { localDay, type Billing, type PaidPlan } from './model';

const STORAGE_KEY = 'clippilot.paywall';

/** Merkt sich auf dem Gerät, an welchem Tag die Abos zuletzt beim Öffnen kamen. */
export function useLastShown() {
  return useQuery({
    queryKey: ['paywall-shown'],
    queryFn: () => AsyncStorage.getItem(STORAGE_KEY).catch(() => null),
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
  });
}

export function rememberShown() {
  AsyncStorage.setItem(STORAGE_KEY, localDay(new Date())).catch(() => undefined);
}

export type WaitlistEntry = { plan: PaidPlan; billing: Billing };

export function useWaitlist() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['plan-waitlist', session?.user.id],
    enabled: Boolean(session),
    // Entscheidet beim Öffnen mit: lieber schnell ohne Antwort weiter als die App aufhalten
    retry: false,
    networkMode: 'always',
    queryFn: async (): Promise<WaitlistEntry | null> => {
      const { data, error } = await requireSupabase().from('plan_waitlist').select('plan, billing').maybeSingle();
      if (error) throw error;
      return data as WaitlistEntry | null;
    },
  });
}

/** Eintragen, Plan wechseln oder mit null austragen. */
export function useSaveWaitlist() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entry: WaitlistEntry | null) => {
      if (!session) throw new Error('not_signed_in');
      const table = requireSupabase().from('plan_waitlist');
      const { error } = entry
        ? await table.upsert({ user_id: session.user.id, ...entry })
        : await table.delete().eq('user_id', session.user.id);
      if (error) throw error;
      return entry;
    },
    onSuccess: (entry) => queryClient.setQueryData(['plan-waitlist', session?.user.id], entry),
  });
}
