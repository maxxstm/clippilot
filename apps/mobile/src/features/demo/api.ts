import { useMutation, useQueryClient } from '@tanstack/react-query';

import { firstIdeaKey } from '@/features/ideas/api';
import { requireSupabase } from '@/lib/supabase';

/**
 * Demo-Modus (D-046): eigene Demo-Nische mit Beispieldaten. Einschalten legt sie an und macht sie aktiv,
 * Ausschalten löscht sie und stellt die vorherige Nische wieder her. Deine eigenen Daten bleiben unberührt.
 */
export function useToggleDemo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (on: boolean) => {
      const supabase = requireSupabase();
      const { error } = await supabase.rpc(on ? 'enable_demo' : 'disable_demo');
      if (error) throw error;
      // Passende Bilder zur Demo-Nische nachladen (D-050); schlägt das fehl, bleibt der Farbverlauf
      if (on) await supabase.functions.invoke('generate-daily-ideas', { body: {} }).catch(() => undefined);
    },
    // Alles neu laden: Profil, Nischen, Ideen, Videos, Posts
    onSuccess: () => {
      // Wer die Demo ansieht, ist über den Einstieg „erste Idee“ (D-054) hinaus
      queryClient.setQueryData(firstIdeaKey, false);
      return queryClient.invalidateQueries();
    },
  });
}
