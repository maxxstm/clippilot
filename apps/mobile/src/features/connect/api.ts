import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAppSecrets, useIsAdmin, useSocialAccounts, type AppSecretName } from '@/features/settings/api';
import { webAppUrl } from '@/lib/basePath';
import { FunctionError, invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import {
  isServiceStep,
  KEY_STEPS,
  SERVICE_STEPS,
  toConnectError,
  type KeyStepName,
  type PostPlatform,
  type ServiceStep,
} from './steps';

export function errorCode(err: unknown) {
  return toConnectError(err instanceof FunctionError ? err.code : 'failed');
}

/** Holt den Anmelde-Link der Plattform (15 Minuten gültig). */
export function useStartConnect() {
  return useMutation({
    mutationFn: async (platform: PostPlatform) => {
      const r = await invokeFunction<{ url: string }>('social-connect', {
        action: 'start',
        platform,
        returnTo: webAppUrl(),
      });
      return r.url;
    },
  });
}

type KeyInput = { step: KeyStepName | ServiceStep; id: string; secret: string };

/** Prüft Schlüssel erst beim Anbieter und speichert sie nur, wenn sie funktionieren. */
export function useVerifyAndSaveKeys() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ step, id, secret }: KeyInput) => {
      const single = isServiceStep(step) ? SERVICE_STEPS[step] : null;
      await invokeFunction(
        'social-connect',
        single
          ? { action: 'verify', service: single.service, id }
          : { action: 'verify', service: KEY_STEPS[step as KeyStepName].service, id, secret },
      );
      const values: [AppSecretName, string][] = single
        ? [[single.secret, id]]
        : [
            [KEY_STEPS[step as KeyStepName].id, id],
            [KEY_STEPS[step as KeyStepName].secret, secret],
          ];
      for (const [secret_name, secret_value] of values) {
        const { error } = await requireSupabase().rpc('set_app_secret', { secret_name, secret_value });
        if (error) throw error;
      }
    },
    onSettled: (_d, _e, { step }) => {
      // Neuer Apify-Token: die erste Trend-Suche darf sofort starten (D-061)
      if (step === 'apifyKey') void qc.invalidateQueries({ queryKey: ['trend-research'] });
      return qc.invalidateQueries({ queryKey: ['app-secrets'] });
    },
  });
}

export type SocialAccount = NonNullable<ReturnType<typeof useSocialAccounts>['data']>[number];
export type TokenChoice = { id: string; username?: string };

/**
 * Eigenes Instagram mit dem Schlüssel aus dem Meta-Dashboard verbinden; der Server prüft ihn vorher bei Meta.
 * Gehören mehrere Konten dazu, kommen sie als choices zurück und der Aufruf folgt mit accountId noch einmal (D-072).
 */
export function useConnectToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { token: string; accountId?: string }) =>
      invokeFunction<{ choices?: TokenChoice[] }>('social-connect', { action: 'token', platform: 'instagram', ...p }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  });
}

/** Legt fest, für welche Nische ein Konto postet; null löst die Zuordnung. */
export function useAssignAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ accountId, brandId }: { accountId: string; brandId: string | null }) => {
      const { error } = await requireSupabase().rpc('assign_social_account', {
        p_account: accountId,
        // Die generierten Typen kennen null bei Funktionsargumenten nicht
        p_brand: brandId as string,
      });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  });
}

export function useDisconnectAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (accountId: string) => invokeFunction('social-connect', { action: 'disconnect', accountId }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  });
}

/** Alles, was Übersicht und Assistent über den Stand der Verbindungen wissen müssen. */
export function useConnectionState() {
  const admin = useIsAdmin();
  const secrets = useAppSecrets(admin.data === true);
  const accounts = useSocialAccounts();
  const isPending = admin.isPending || accounts.isPending || (admin.data === true && secrets.isPending);
  return {
    isAdmin: admin.data === true,
    isPending,
    isError: admin.isError || accounts.isError || secrets.isError,
    refetch: () => Promise.all([admin.refetch(), accounts.refetch(), ...(admin.data ? [secrets.refetch()] : [])]),
    has: (name: string) => secrets.data?.has(name as AppSecretName) ?? false,
    accounts: (p: PostPlatform) => (accounts.data ?? []).filter((a) => a.platform === p),
    /** Verbundenes oder abgelaufenes Konto einer Plattform (neuestes zuerst) */
    account: (p: PostPlatform) =>
      accounts.data?.find((a) => a.platform === p && a.status === 'connected') ??
      accounts.data?.find((a) => a.platform === p),
  };
}
