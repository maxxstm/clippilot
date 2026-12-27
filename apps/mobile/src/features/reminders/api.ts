import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/AuthProvider';
import type { Database } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

import { addDevice, deviceState, removeDevice } from './device';

type Row = Database['public']['Tables']['notification_settings']['Row'];
export type ReminderSettings = Pick<Row, 'ideas' | 'plan' | 'posts' | 'evening' | 'morning_time' | 'evening_time'>;
const DEFAULTS: ReminderSettings = {
  ideas: true,
  plan: true,
  posts: true,
  evening: true,
  morning_time: '08:00',
  evening_time: '19:00',
};

/** Bekommt dieses Gerät Erinnerungen? */
export function useDevice() {
  return useQuery({ queryKey: ['device'], queryFn: deviceState });
}

export function useSwitchDevice() {
  const queryClient = useQueryClient();
  const { i18n } = useTranslation();
  return useMutation({
    mutationFn: async (on: boolean) => {
      if (on) return addDevice(i18n.language.startsWith('en') ? 'en' : 'de');
      await removeDevice();
      return deviceState();
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['device'] });
      void queryClient.invalidateQueries({ queryKey: ['reminders'] });
    },
  });
}

export function useReminderSettings() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['reminders', session?.user.id],
    enabled: Boolean(session),
    queryFn: async (): Promise<ReminderSettings> => {
      const { data, error } = await requireSupabase()
        .from('notification_settings')
        .select('ideas, plan, posts, evening, morning_time, evening_time')
        .maybeSingle();
      if (error) throw error;
      return data ?? DEFAULTS;
    },
  });
}

/** Schalter wirken sofort; scheitert das Speichern, springen sie zurück. */
export function useSaveReminders() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const key = ['reminders', session?.user.id];
  return useMutation({
    mutationFn: async (patch: Partial<ReminderSettings>) => {
      if (!session) throw new Error('not_signed_in');
      const { error } = await requireSupabase()
        .from('notification_settings')
        .upsert({ user_id: session.user.id, ...patch });
      if (error) throw error;
    },
    onMutate: async (patch) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<ReminderSettings>(key);
      queryClient.setQueryData<ReminderSettings>(key, { ...DEFAULTS, ...before, ...patch });
      return { before };
    },
    onError: (_e, _p, context) => queryClient.setQueryData(key, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
