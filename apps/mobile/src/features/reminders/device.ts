import { Platform } from 'react-native';

import { webAppUrl } from '@/lib/basePath';
import { requireSupabase } from '@/lib/supabase';

/**
 * install = iPhone im Browser: Erinnerungen gehen erst vom Startbildschirm aus.
 * denied = im Browser blockiert; das kann nur der Nutzer selbst wieder erlauben.
 */
export type DeviceState = 'unsupported' | 'install' | 'denied' | 'off' | 'on';

const registration = () => navigator.serviceWorker.getRegistration(webAppUrl('/'));

export async function deviceState(): Promise<DeviceState> {
  if (Platform.OS !== 'web') return 'unsupported';
  const standalone = window.matchMedia('(display-mode: standalone)').matches;
  const apple =
    /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return apple && !standalone ? 'install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await (await registration())?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

const toBytes = (base64Url: string) =>
  Uint8Array.from(atob(base64Url.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function notify<T>(action: 'key' | 'test') {
  return requireSupabase().functions.invoke<T>('notify', { body: { action } });
}

/** Erlaubnis holen, Gerät anmelden, beim Konto speichern. Muss direkt aus einem Tipp heraus starten. */
export async function addDevice(language: string): Promise<DeviceState> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  await navigator.serviceWorker.register(webAppUrl('/sw.js'));
  const ready = await navigator.serviceWorker.ready;
  const { data, error } = await notify<{ key: string }>('key');
  if (error || !data) throw error ?? new Error('no_key');
  // Ein altes Abo könnte noch zu einem anderen Schlüssel gehören
  await (await ready.pushManager.getSubscription())?.unsubscribe();
  const sub = await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(data.key) });
  const { p256dh, auth } = sub.toJSON().keys ?? {};
  const saved = await requireSupabase().rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: p256dh ?? '',
    p_auth: auth ?? '',
    p_language: language,
  });
  if (saved.error) {
    await sub.unsubscribe();
    throw saved.error;
  }
  return 'on';
}

export async function removeDevice(): Promise<void> {
  if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return;
  const sub = await (await registration())?.pushManager?.getSubscription();
  if (!sub) return;
  await requireSupabase().from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export type TestResult = 'testSent' | 'testWait' | 'testFailed';
export async function sendTest(): Promise<TestResult> {
  const { data, error } = await notify<{ sent: number }>('test');
  if (error) return (error.context as Response | undefined)?.status === 429 ? 'testWait' : 'testFailed';
  return data?.sent ? 'testSent' : 'testFailed';
}
