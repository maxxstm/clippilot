import { useMutation } from '@tanstack/react-query';

import { removeDevice } from '@/features/reminders/device';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

/** Löscht das Konto auf dem Server und meldet dieses Gerät ab. */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: async () => {
      // Vorher abmelden, danach kennt der Server das Gerät nicht mehr
      await removeDevice().catch(() => {});
      await invokeFunction('delete-account', { confirm: true });
      // Die Sitzung gibt es auf dem Server nicht mehr, nur noch hier
      await requireSupabase().auth.signOut({ scope: 'local' });
    },
  });
}
