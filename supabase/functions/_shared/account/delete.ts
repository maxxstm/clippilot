// Konto samt Daten löschen (D-087). Reihenfolge: erst laufende Abos beenden, dann Dateien, zuletzt das Konto.
// Alles in der Datenbank hängt per Fremdschlüssel am Konto und geht beim Löschen mit.
import type { SupabaseClient } from '@supabase/supabase-js';

import { StripeClient, type FetchLike } from '../billing/stripe.ts';
import { getAppSecret } from '../secrets.ts';
import { coverFolder } from '../social/insightsHandler.ts';

export class DeleteAccountError extends Error {
  constructor(
    readonly code: 'admin_account' | 'subscription_active',
    readonly status: number,
  ) {
    super(code);
  }
}

export type DeleteDeps = {
  admin: SupabaseClient;
  env: (key: string) => string | undefined;
  fetchImpl?: FetchLike;
};

const PAGE = 100;

export async function deleteAccount(userId: string, deps: DeleteDeps): Promise<void> {
  const { admin } = deps;

  // Das Betreiberkonto verwaltet die Schlüssel der ganzen App und soll nicht aus Versehen verschwinden
  const { data: isAdmin, error: adminError } = await admin
    .from('app_admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (adminError) throw adminError;
  if (isAdmin) throw new DeleteAccountError('admin_account', 409);

  await endSubscriptions(userId, deps);
  await removeFiles(userId, admin);

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw error;
}

/** Ohne Konto darf nichts weiter abgebucht werden. Geht das Beenden schief, bleibt das Konto bestehen. */
async function endSubscriptions(userId: string, { admin, env, fetchImpl = fetch }: DeleteDeps): Promise<void> {
  const { data, error } = await admin
    .from('contracts')
    .select('stripe_subscription_id, status')
    .eq('user_id', userId)
    .eq('kind', 'subscription')
    .not('stripe_subscription_id', 'is', null);
  if (error) throw error;
  const open = (data ?? []).filter((c) => c.status === 'paid' || c.status === 'pending');
  if (!open.length) return;

  try {
    const key = await getAppSecret(admin, 'stripe_secret_key', env);
    if (!key) throw new Error('Stripe-Schlüssel fehlt');
    const stripe = new StripeClient(key, fetchImpl);
    for (const contract of open) {
      const path = `subscriptions/${contract.stripe_subscription_id}`;
      const sub = await stripe.get<{ status: string }>(path);
      if (sub.status !== 'canceled') await stripe.delete(path);
    }
  } catch (err) {
    console.error('Abo vor dem Löschen nicht beendet', err);
    throw new DeleteAccountError('subscription_active', 502);
  }
}

/** Dateien liegen nicht an Fremdschlüsseln und müssen einzeln weg. */
async function removeFiles(userId: string, admin: SupabaseClient): Promise<void> {
  const ids = async (table: 'brands' | 'social_accounts') => {
    const { data, error } = await admin.from(table).select('id').eq('user_id', userId);
    if (error) throw error;
    return (data ?? []).map((row) => row.id as string);
  };
  const folders: [string, string][] = [
    ['renders', userId],
    ['voice-takes', userId],
    ...(await ids('brands')).map((id): [string, string] => ['reel-media', id]),
    ...(await ids('social_accounts')).map((id): [string, string] => ['reel-media', coverFolder(id)]),
  ];
  for (const [bucket, folder] of folders) await emptyFolder(admin, bucket, folder);
}

async function emptyFolder(admin: SupabaseClient, bucket: string, folder: string): Promise<void> {
  const store = admin.storage.from(bucket);
  // Nach dem Löschen rutscht der Rest nach, deshalb immer wieder von vorn lesen
  for (let round = 0; round < 100; round++) {
    const { data, error } = await store.list(folder, { limit: PAGE });
    if (error) throw error;
    if (!data?.length) return;
    // Einträge ohne id sind Unterordner (z. B. renders/<Nutzer>/server)
    for (const entry of data.filter((e) => !e.id)) await emptyFolder(admin, bucket, `${folder}/${entry.name}`);
    const files = data.filter((e) => e.id).map((e) => `${folder}/${e.name}`);
    if (!files.length) return;
    const { error: removeError } = await store.remove(files);
    if (removeError) throw removeError;
  }
  throw new Error(`Ordner ${bucket}/${folder} ließ sich nicht leeren`);
}
