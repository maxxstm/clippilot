import { useMutation, useQueryClient } from '@tanstack/react-query';

import { useAppSecrets, useIsAdmin, useSocialAccounts, type AppSecretName } from '@/features/settings/api';
import { webAppUrl } from '@/lib/basePath';
import { FunctionError, invokeFunction } from '@/lib/functions';
import { requireSupabase } from '@/lib/supabase';

import { KEY_STEPS, toConnectError, type KeyStepName, type PostPlatform } from './steps';

export function errorCode(err: unknown) {
  return toConnectError(err instanceof FunctionError ? err.code : 'failed');
}

/** Startet die Anmeldung bei der Plattform; die App wird dafür verlassen. */
export function useStartConnect() {
  return useMutation({
    mutationFn: async (platform: PostPlatform) => {
      const r = await invokeFunction<{ url: string }>('social-connect', {
        action: 'start',
        platform,
        returnTo: webAppUrl(),
      });
      window.location.assign(r.url);
    },
  });
}

/** Prüft Schlüssel erst beim Anbieter und speichert sie nur, wenn sie funktionieren. */
export function useVerifyAndSaveKeys() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ step, id, secret }: { step: KeyStepName | 'geminiKey'; id: string; secret: string }) => {
      const gemini = step === 'geminiKey';
      await invokeFunction(
        'social-connect',
        gemini
          ? { action: 'verify', service: 'gemini', id }
          : { action: 'verify', service: KEY_STEPS[step].service, id, secret },
      );
      const values: [AppSecretName, string][] = gemini
        ? [['gemini_api_key', id]]
        : [
            [KEY_STEPS[step].id, id],
            [KEY_STEPS[step].secret, secret],
          ];
      for (const [secret_name, secret_value] of values) {
        const { error } = await requireSupabase().rpc('set_app_secret', { secret_name, secret_value });
        if (error) throw error;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['app-secrets'] }),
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
    /** Verbundenes oder abgelaufenes Konto einer Plattform (neuestes zuerst) */
    account: (p: PostPlatform) =>
      accounts.data?.find((a) => a.platform === p && a.status === 'connected') ??
      accounts.data?.find((a) => a.platform === p),
  };
}
