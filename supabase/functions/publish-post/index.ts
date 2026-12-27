// Edge Function: Videos veröffentlichen und planen. Die Logik liegt testbar in _shared/social/publishHandler.ts.
import { createClient } from '@supabase/supabase-js';

import { json } from '../_shared/http.ts';
import { handlePublish } from '../_shared/social/publishHandler.ts';

const env = (k: string) => Deno.env.get(k);

Deno.serve((req) => {
  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return json({ error: 'server_misconfigured' }, 500);
  return handlePublish(req, { admin: createClient(url, serviceKey, { auth: { persistSession: false } }), env });
});
