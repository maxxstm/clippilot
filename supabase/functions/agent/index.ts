// Edge Function: Schnittstelle für eigene Rechner und Agents unter /agent/v1 (D-077).
// Anmeldung nur mit API-Schlüssel (gehasht gespeichert, mit Scope und Tempolimit).
import { createClient } from '@supabase/supabase-js';

import { handleAgent } from '../_shared/agent/handler.ts';
import { json } from '../_shared/http.ts';

Deno.serve((req) => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  return handleAgent(req, createClient(url, serviceKey, { auth: { persistSession: false } }));
});
