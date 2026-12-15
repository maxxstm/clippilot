import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-linking', () => ({
  createURL: (p: string) => `clippilot://${p.replace(/^\//, '')}`,
}));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('@/lib/supabase', () => ({ requireSupabase: () => ({}) }));

const { authRedirectUrl, emailSchema, mapAuthError, otpSchema } = await import('./authApi');

describe('authApi', () => {
  it('validiert E-Mail und Code', () => {
    expect(emailSchema.safeParse('max@example.de').success).toBe(true);
    expect(emailSchema.safeParse('max@').success).toBe(false);
    expect(otpSchema.safeParse('123456').success).toBe(true);
    expect(otpSchema.safeParse('12345a').success).toBe(false);
  });

  it('nutzt auf Native das App-Schema als Redirect', () => {
    expect(authRedirectUrl()).toBe('clippilot://auth/callback');
  });

  it('übersetzt Supabase-Fehler in i18n-Schlüssel', () => {
    expect(mapAuthError({ status: 429 })).toBe('rateLimit');
    expect(mapAuthError({ code: 'otp_expired' })).toBe('invalidCode');
    expect(mapAuthError({ status: 500 })).toBe('generic');
    expect(mapAuthError(null)).toBe('generic');
  });
});
