import { useMutation } from '@tanstack/react-query';

import { requireSupabase } from '@/lib/supabase';

import type { ProfileFormValues } from './schema';
import { fromImported, parseSetupText, type ImportedProfile } from './setupImport';

/** Text aufteilen: Überschriften erkennt die App selbst, die KI ergänzt den Rest (wenn verbunden). */
export function useImportSetupText() {
  return useMutation({
    mutationFn: async (text: string): Promise<Partial<ProfileFormValues>> => {
      const local = parseSetupText(text);
      const { data, error } = await requireSupabase().functions.invoke<{ profile: ImportedProfile }>(
        'setup-assistant',
        { body: { action: 'import', text } },
      );
      const ai = !error && data?.profile ? fromImported(data.profile) : null;
      if (!local && !ai) throw new Error('import_failed');
      return { ...ai, ...local };
    },
  });
}

/** KI-Vorschläge für Probleme der Zielgruppe; ohne KI zeigt der Assistent feste Vorschläge zum Thema. */
export function useSuggestPainPoints() {
  return useMutation({
    mutationFn: async (input: { niche: string; audience: string }): Promise<string[]> => {
      const { data, error } = await requireSupabase().functions.invoke<{ painPoints: string[] }>('setup-assistant', {
        body: { action: 'suggest', ...input },
      });
      if (error) throw error;
      return data?.painPoints ?? [];
    },
  });
}
