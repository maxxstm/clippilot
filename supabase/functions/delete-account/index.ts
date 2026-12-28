// Edge Function: eigenes Konto samt Daten und Dateien löschen (D-085).
// POST {confirm:true} mit Nutzer-JWT. Die Logik liegt testbar in _shared/account/delete.ts.
import { createClient } from '@supabase/supabase-js';

import { deleteAccount, DeleteAccountError } from '../_shared/account/delete.ts';
import { bearer, corsHeaders, json } from '../_shared/http.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const token = bearer(req);
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data: auth, error: authError } = await admin.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'unauthorized' }, 401);

  const body = (await req.json().catch(() => null)) as { confirm?: unknown } | null;
  if (body?.confirm !== true) return json({ error: 'invalid_body' }, 400);

  try {
    await deleteAccount(auth.user.id, { admin, env: (k) => Deno.env.get(k) });
    return json({ deleted: true });
  } catch (err) {
    if (err instanceof DeleteAccountError) return json({ error: err.code }, err.status);
    console.error('Konto löschen fehlgeschlagen', err);
    return json({ error: 'failed' }, 500);
  }
});
