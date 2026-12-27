// Edge Function: Abos und Münzen über Stripe (D-081). Die Logik liegt testbar in _shared/billing/handler.ts.
// POST mit Stripe-Signature → Ereignis von Stripe
// POST {action:'checkout'|'portal'|'resume'|'cancel'|'withdraw'} mit Nutzer-JWT
// POST {action:'notice'} ohne Anmeldung: Kündigung oder Widerruf vermerken
import { createClient } from '@supabase/supabase-js';

import { handleBilling } from '../_shared/billing/handler.ts';
import { json } from '../_shared/http.ts';

const env = (k: string) => Deno.env.get(k);

Deno.serve((req) => {
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  return handleBilling(req, { admin: createClient(url, serviceKey, { auth: { persistSession: false } }), env });
});
