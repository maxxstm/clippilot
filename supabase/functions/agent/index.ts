// Edge Function: Schnittstelle für eigene Rechner und Agents (D-077, D-111). Routen in _shared/agent/router.ts.
// Anmeldung nur mit API-Schlüssel (gehasht gespeichert, mit Scope und Tempolimit).
import { createClient } from '@supabase/supabase-js';

import { routeAgent } from '../_shared/agent/router.ts';
import { json } from '../_shared/http.ts';

Deno.serve((req) => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  return routeAgent(req, {
    admin: createClient(url, serviceKey, { auth: { persistSession: false } }),
    env: (k) => Deno.env.get(k),
  });
});
