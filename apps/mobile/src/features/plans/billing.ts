import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { webAppUrl } from '@/lib/basePath';
import { invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import type { Billing, PaidPlan, PlanId } from './model';

export const USAGE_KINDS = ['ideas', 'trends', 'export', 'post', 'preset_video'] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];
/** limit null = unbegrenzt */
export type Usage = { used: number; limit: number | null; period: string | null; resetsAt: string | null };
export type Overview = {
  plan: PlanId;
  /** Grenzen gelten für dieses Konto */
  enforced: boolean;
  canBuy: boolean;
  /** Es fließt kein echtes Geld */
  test: boolean;
  coins: number;
  usage: Partial<Record<UsageKind, Usage>>;
  /** Treue-Münzen (D-145); level 0 = noch nichts abgebucht */
  loyalty: { level: number; nextAt: string; nextCoins: number } | null;
  subscription: {
    id: string;
    plan: PaidPlan;
    billing: Billing;
    amount: number;
    periodEnd: string;
    cancels: boolean;
  } | null;
};
export type PurchaseItem = { plan: PaidPlan; billing: Billing } | { coins: number };

/** In den Store-Apps verkaufen wir nicht über Stripe, das regeln Apple und Google selbst. */
const CAN_PAY = Platform.OS === 'web';

/** Abo, Verbrauch und Münzen. waitFor: nach dem Kauf nachfragen, bis die Zahlung angekommen ist. */
export function useBilling(waitFor?: (o: Overview | undefined) => boolean) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['billing', session?.user.id],
    enabled: Boolean(session),
    // Die Abo-Seite kommt beim Öffnen und soll nicht auf Wiederholungen warten
    retry: false,
    refetchInterval: (q) => (waitFor && !waitFor(q.state.data) && q.state.dataUpdateCount < 20 ? 2000 : false),
    queryFn: async (): Promise<Overview> => {
      const { data, error } = await requireSupabase().rpc('billing_overview');
      if (error) throw error;
      const overview = data as unknown as Overview;
      return { ...overview, canBuy: overview.canBuy && CAN_PAY };
    },
  });
}

/** Wird schon verkauft, also braucht man ein Abo? Auch ohne Anmeldung; ohne Antwort gilt nein. */
export function useTrialRequired(): boolean {
  const { data } = useQuery({
    queryKey: ['trial-required'],
    retry: false,
    queryFn: async () => {
      const { required } = await invokeFunction<{ required: boolean }>('billing', { action: 'status' });
      return required === true;
    },
  });
  return CAN_PAY && data === true;
}

export function useContracts() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['contracts', session?.user.id],
    enabled: Boolean(session),
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from('contracts')
        .select(
          'id, kind, plan, billing, coins, amount_cents, status, paid_at, current_period_end, cancel_at_period_end',
        )
        .not('paid_at', 'is', null)
        .order('paid_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
export type Contract = NonNullable<ReturnType<typeof useContracts>['data']>[number];

const leaveTo = (url: string) => window.location.assign(url);

/** Zur Kasse von Stripe. Bleibt im Ladezustand, bis der Browser die Seite wechselt. */
export function useCheckout() {
  return useMutation({
    mutationFn: async (item: PurchaseItem) => {
      const { url } = await invokeFunction<{ url: string }>('billing', {
        action: 'checkout',
        item,
        // Nur bei Münzen gefragt, siehe CoinSheet
        ...('coins' in item ? { consent: true } : {}),
        returnTo: webAppUrl(),
      });
      leaveTo(url);
    },
  });
}

/** Kundenportal: Rechnungen und Zahlungsart, mit change direkt der Abo-Wechsel. */
export function usePortal() {
  return useMutation({
    mutationFn: async (change: boolean) => {
      const { url } = await invokeFunction<{ url: string }>('billing', {
        action: 'portal',
        change,
        returnTo: webAppUrl(),
      });
      leaveTo(url);
    },
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    for (const key of ['billing', 'contracts', 'profile']) void qc.invalidateQueries({ queryKey: [key] });
  };
}

export function useResume() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () => invokeFunction('billing', { action: 'resume' }),
    onSettled: refresh,
  });
}

export type Declaration = {
  kind: 'cancel' | 'withdraw';
  /** Eigener Vertrag; ohne Anmeldung stattdessen ref in eigenen Worten */
  contractId: string | null;
  ref: string;
  name: string;
  email: string;
  reason: string;
};
export type Receipt = {
  id: string;
  receivedAt: string;
  endsAt?: string | null;
  refundCents?: number;
  manual?: boolean;
};

/** Kündigung oder Widerruf abschicken. */
export function useDeclare() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ kind, contractId, ref, name, email, reason }: Declaration) =>
      invokeFunction<Receipt>('billing', {
        ...(contractId ? { action: kind, contractId } : { action: 'notice', kind, contractRef: ref }),
        name,
        email,
        ...(kind === 'cancel' && reason ? { reason } : {}),
      }),
    onSettled: refresh,
  });
}

export type LimitInfo = {
  reason: 'limit' | 'budget';
  limit: number | null;
  resetsAt: string | null;
  coinPrice: number | null;
  coins: number;
};

/** Export buchen; null = los geht's, sonst warum nicht. Der Server prüft beim Speichern noch einmal. */
export async function startExport(projectId: string, coins: boolean): Promise<LimitInfo | null> {
  const { data } = await requireSupabase().rpc('start_export', { p_project: projectId, p_coins: coins });
  const result = data as unknown as ({ allowed: boolean } & LimitInfo) | null;
  return result?.allowed === false ? result : null;
}
