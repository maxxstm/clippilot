import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { parseFormat, type FormatId } from './formats';

const STORAGE_KEY = 'clippilot.start';
const queryKey = ['start'] as const;

/** Merkt sich auf dem Gerät, ob die Auswahl schon kam und was gewählt wurde. Überlebt so auch den Login-Link. */
export type Start = { seen: boolean; format: FormatId | null };
const FRESH: Start = { seen: false, format: null };

async function read(): Promise<Start> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? 'null') as Partial<Start> | null;
    return { seen: raw?.seen === true, format: parseFormat(raw?.format) };
  } catch {
    return FRESH;
  }
}

export function useStart() {
  const queryClient = useQueryClient();
  const { data, isPending } = useQuery({
    queryKey,
    queryFn: read,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
  });
  const save = (next: Start) => {
    queryClient.setQueryData<Start>(queryKey, next);
    // Ohne Speicher (z. B. privates Fenster) gilt die Auswahl bis zum Neuladen
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
  };
  return { start: data ?? FRESH, isPending, save };
}
