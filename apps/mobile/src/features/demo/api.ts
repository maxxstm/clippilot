import { useMutation, useQueryClient } from '@tanstack/react-query';

import { requireSupabase } from '@/lib/supabase';

/**
 * Demo-Modus (D-046): eigene Demo-Nische mit Beispieldaten. Einschalten legt sie an und macht sie aktiv,
 * Ausschalten löscht sie und stellt die vorherige Nische wieder her. Deine eigenen Daten bleiben unberührt.
 */
export function useToggleDemo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (on: boolean) => {
      const { error } = await requireSupabase().rpc(on ? 'enable_demo' : 'disable_demo');
      if (error) throw error;
    },
    // Alles neu laden: Profil, Nischen, Ideen, Videos, Posts
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
