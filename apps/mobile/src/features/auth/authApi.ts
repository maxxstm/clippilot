import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { z } from 'zod';

import { webAppUrl } from '@/lib/basePath';
import { removeDevice } from '@/features/reminders/device';
import { requireSupabase } from '@/lib/supabase';

export const emailSchema = z.email();
export const otpSchema = z.string().regex(/^\d{6}$/);

/** Ziel-URL für den Magic Link: Web → <origin>/auth/callback, Native → clippilot://auth/callback */
export function authRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return webAppUrl('/auth/callback');
  }
  return Linking.createURL('/auth/callback');
}

export type AuthErrorKey = 'rateLimit' | 'invalidCode' | 'generic';

export function mapAuthError(error: { status?: number; code?: string } | null | undefined): AuthErrorKey {
  if (!error) return 'generic';
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') return 'rateLimit';
  if (error.code === 'otp_expired' || error.code === 'invalid_credentials' || error.status === 403)
    return 'invalidCode';
  return 'generic';
}

export async function sendMagicLink(email: string, create = true): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email,
    options: { emailRedirectTo: authRedirectUrl(), shouldCreateUser: create },
  });
  // Beim Löschen ohne Anmeldung nicht verraten, ob es zu einer Adresse ein Konto gibt
  if (error && !(!create && error.code === 'otp_disabled')) throw error;
}

export async function verifyEmailCode(email: string, token: string): Promise<void> {
  const { error } = await requireSupabase().auth.verifyOtp({
    email,
    token,
    type: 'email',
  });
  if (error) throw error;
}

/** Nur für die Prüfkonten der Stores, die keine E-Mail empfangen können (D-085). */
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await requireSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function exchangeCode(code: string): Promise<void> {
  const { error } = await requireSupabase().auth.exchangeCodeForSession(code);
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  // Auf einem abgemeldeten Gerät sollen keine Erinnerungen mehr ankommen
  await removeDevice().catch(() => {});
  await requireSupabase().auth.signOut();
}
