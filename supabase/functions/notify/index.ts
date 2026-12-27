// Edge Function: Erinnerungen aufs Handy (Web Push, D-070).
// {action:'key'}  → öffentlicher Schlüssel, mit dem sich ein Gerät anmeldet
// {action:'test'} → Probe-Erinnerung an die eigenen Geräte (höchstens eine pro Minute)
// Cron (x-cron-secret, {action:'due'}) → alle fälligen Erinnerungen verschicken
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { bearer, corsHeaders, json } from '../_shared/http.ts';
import { messageFor, type Notification } from '../_shared/push/messages.ts';
import { createPushKeys, sendPush, type PushKeys, type PushTarget } from '../_shared/push/webPush.ts';

const bodySchema = z.object({ action: z.enum(['key', 'test']) });
/** Absender-Adresse für die Push-Dienste (Pflichtangabe nach RFC 8292) */
const SUBJECT = 'https://maxxstm.github.io/clippilot/';
const PER_RUN = 100;

type Due = Notification & { user_id: string };
type Device = PushTarget & { id: string; user_id: string };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const pushKeys = async (): Promise<PushKeys> => {
    const read = async (fresh: PushKeys | null) => {
      const { data, error } = await admin.rpc('ensure_push_keys', {
        p_public: fresh?.publicKey ?? null,
        p_private: fresh?.privateKey ?? null,
      });
      if (error) throw error;
      const row = (data as { public_key: string; private_key: string }[] | null)?.[0];
      return row ? { publicKey: row.public_key, privateKey: row.private_key } : null;
    };
    const keys = (await read(null)) ?? (await read(await createPushKeys()));
    if (!keys) throw new Error('push_keys_missing');
    return keys;
  };

  const deliver = async (due: Due[]) => {
    if (!due.length) return { sent: 0, failed: 0 };
    const users = [...new Set(due.map((d) => d.user_id))];
    const { data, error } = await admin
      .from('push_subscriptions')
      .select('id, user_id, endpoint, p256dh, auth')
      .in('user_id', users);
    if (error) throw error;
    const keys = await pushKeys();
    const gone = new Set<string>();
    const jobs = due.flatMap((d) =>
      ((data ?? []) as Device[])
        .filter((device) => device.user_id === d.user_id)
        .map(async (device) => {
          const result = await sendPush(device, JSON.stringify(messageFor(d)), keys, SUBJECT);
          if (result === 'gone') gone.add(device.id);
          return result;
        }),
    );
    const results = await Promise.all(jobs);
    if (gone.size)
      await admin
        .from('push_subscriptions')
        .delete()
        .in('id', [...gone]);
    const sent = results.filter((r) => r === 'sent').length;
    return { sent, failed: results.length - sent };
  };

  try {
    const cronSecret = req.headers.get('x-cron-secret');
    if (cronSecret) {
      const { data: valid, error } = await admin.rpc('verify_cron_secret', { candidate: cronSecret });
      if (error || valid !== true) return json({ error: 'unauthorized' }, 401);
      const { data: due, error: dueError } = await admin.rpc('claim_notifications', { p_limit: PER_RUN });
      if (dueError) throw dueError;
      return json(await deliver((due ?? []) as Due[]));
    }

    const token = bearer(req);
    if (!token) return json({ error: 'unauthorized' }, 401);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: 'invalid_body' }, 400);
    if (parsed.data.action === 'key') return json({ key: (await pushKeys()).publicKey });

    const userId = auth.user.id;
    const ref = new Date().toISOString().slice(0, 16);
    const { error: logged } = await admin.from('notification_log').insert({ user_id: userId, kind: 'test', ref });
    if (logged) return json({ error: 'too_often' }, 429);
    const { data: settings } = await admin
      .from('notification_settings')
      .select('language')
      .eq('user_id', userId)
      .maybeSingle();
    return json(
      await deliver([{ user_id: userId, kind: 'test', ref, language: settings?.language ?? 'de', data: {} }]),
    );
  } catch (err) {
    console.error(err);
    return json({ error: 'failed' }, 500);
  }
});
