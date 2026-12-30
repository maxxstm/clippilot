import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { BILLINGS, PAID_PLANS, type Billing, type PaidPlan } from '@/features/plans/model';
import { parseTimeCheck, type TimeCheck } from '@/features/timecheck/model';

import { parseFormat, type FormatId } from './formats';

const STORAGE_KEY = 'clippilot.start';
const queryKey = ['start'] as const;

/** Das Abo, das nach der Zeitrechnung gewählt wurde */
export type Pick = { plan: PaidPlan; billing: Billing };
const parsePick = (v: Pick | null | undefined): Pick | null =>
  v && PAID_PLANS.includes(v.plan) && BILLINGS.includes(v.billing) ? v : null;

/** Merkt sich auf dem Gerät, ob die Auswahl schon kam und was gewählt wurde. Überlebt so auch den Login-Link. */
export type Start = { seen: boolean; format: FormatId | null; check: TimeCheck | null; pick: Pick | null };
const FRESH: Start = { seen: false, format: null, check: null, pick: null };

async function read(): Promise<Start> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? 'null') as Partial<Start> | null;
    return {
      seen: raw?.seen === true,
      format: parseFormat(raw?.format),
      check: parseTimeCheck(raw?.check),
      pick: parsePick(raw?.pick),
    };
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
  /** Ändert nur die genannten Angaben */
  const save = (change: Partial<Start>) => {
    const next = { ...(queryClient.getQueryData<Start>(queryKey) ?? FRESH), ...change };
    queryClient.setQueryData<Start>(queryKey, next);
    // Ohne Speicher (z. B. privates Fenster) gilt die Auswahl bis zum Neuladen
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
  };
  return { start: data ?? FRESH, isPending, save };
}
