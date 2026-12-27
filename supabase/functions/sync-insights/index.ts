// Edge Function: Zahlen der Videos von den verbundenen Konten holen. Die Logik liegt testbar in
// _shared/social/insightsHandler.ts.
import { createClient } from '@supabase/supabase-js';

import { json } from '../_shared/http.ts';
import { handleInsights } from '../_shared/social/insightsHandler.ts';

const env = (k: string) => Deno.env.get(k);

Deno.serve((req) => {
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  return handleInsights(req, { admin: createClient(url, serviceKey, { auth: { persistSession: false } }), env });
});
