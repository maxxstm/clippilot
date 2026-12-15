import { z } from 'zod';

const envSchema = z.object({
  supabaseUrl: z.url(),
  supabaseAnonKey: z.string().min(20),
});

export type Env = z.infer<typeof envSchema>;

export type EnvResult = { ok: true; env: Env } | { ok: false; missing: string[] };

/** Validiert die öffentlichen Umgebungsvariablen. Werte werden zur Build-Zeit eingesetzt. */
export function parseEnv(raw: { supabaseUrl?: string; supabaseAnonKey?: string }): EnvResult {
  const result = envSchema.safeParse(raw);
  if (result.success) return { ok: true, env: result.data };
  const missing = result.error.issues.map((i) => String(i.path[0]));
  return { ok: false, missing: [...new Set(missing)] };
}

// Wichtig: EXPO_PUBLIC_* muss statisch ausgelesen werden, damit Expo die Werte einsetzt.
export const envResult = parseEnv({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});
