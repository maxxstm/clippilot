import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { demoFetch } from '@/features/demo/backend';

import type { Database } from './database.types';
import { envResult } from './env';

export type TypedSupabaseClient = SupabaseClient<Database>;

function createSupabase(): TypedSupabaseClient | null {
  if (!envResult.ok) return null;
  const isServer = typeof window === 'undefined';
  return createClient<Database>(envResult.env.supabaseUrl, envResult.env.supabaseAnonKey, {
    // Im Demo-Modus antwortet die App selbst, ohne den Server (D-080)
    global: { fetch: demoFetch },
    auth: {
      // Web: localStorage (Standard). Native: AsyncStorage. Beim statischen Rendern: kein Storage.
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      autoRefreshToken: !isServer,
      persistSession: !isServer,
      // Magic-Link-Callback wird explizit in src/app/auth/callback.tsx verarbeitet.
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}

/** null, wenn die Konfiguration fehlt (dann zeigt die App einen Hinweis statt abzustürzen). */
export const supabase = createSupabase();

export function requireSupabase(): TypedSupabaseClient {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert (siehe .env.example).');
  return supabase;
}

// Token-Refresh nur, solange die App im Vordergrund ist (empfohlenes Muster für React Native).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
