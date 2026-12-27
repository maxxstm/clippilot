import { describe, expect, it } from 'vitest';

import { defaultAccount } from './accounts';

const row = (id: string, language: string | null, status = 'connected', platform = 'instagram') => ({
  id,
  language,
  status,
  platform,
});
const pick = (accounts: ReturnType<typeof row>[], language: string | null = 'de') =>
  defaultAccount(accounts, 'instagram', language)?.id;

describe('defaultAccount', () => {
  it('nimmt das Konto in der Sprache des Videos, egal in welcher Reihenfolge', () => {
    const list = [row('a', 'de'), row('b', 'en')];
    for (const accounts of [list, [...list].reverse()]) {
      expect(pick(accounts, 'de')).toBe('a');
      expect(pick(accounts, 'en')).toBe('b');
    }
  });
  it('nimmt ein einzelnes Konto nur, wenn es keine andere Sprache hat', () => {
    expect(pick([row('a', null)])).toBe('a');
    expect(pick([row('a', 'en')])).toBeUndefined();
    expect(pick([row('a', null), row('b', null)])).toBeUndefined();
    expect(pick([row('a', null, 'connected', 'youtube')])).toBeUndefined();
  });
  it('rät nicht bei zwei passenden oder abgelaufenen Konten', () => {
    expect(pick([row('a', 'de'), row('b', 'de')])).toBeUndefined();
    expect(pick([row('a', 'de', 'expired'), row('b', null)])).toBeUndefined();
  });
});
