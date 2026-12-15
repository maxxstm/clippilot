import { describe, expect, it } from 'vitest';

import { parseEnv } from './env';

describe('parseEnv', () => {
  it('akzeptiert gültige Werte', () => {
    const r = parseEnv({
      supabaseUrl: 'http://127.0.0.1:54321',
      supabaseAnonKey: 'sb_publishable_abcdefghijklmnop',
    });
    expect(r.ok).toBe(true);
  });

  it('meldet fehlende Werte', () => {
    const r = parseEnv({});
    expect(r).toEqual({
      ok: false,
      missing: ['supabaseUrl', 'supabaseAnonKey'],
    });
  });

  it('lehnt ungültige URL ab', () => {
    const r = parseEnv({
      supabaseUrl: 'kein-link',
      supabaseAnonKey: 'sb_publishable_abcdefghijklmnop',
    });
    expect(r.ok).toBe(false);
  });
});
