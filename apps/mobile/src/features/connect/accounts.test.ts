import { describe, expect, it } from 'vitest';

import { chooseAccount } from './accounts';

const row = (id: string, brand_id: string | null, status = 'connected', platform = 'instagram') => ({
  id,
  brand_id,
  status,
  platform,
});

describe('chooseAccount', () => {
  it('nimmt das Konto der Nische, egal in welcher Reihenfolge', () => {
    const list = [row('a', 'de'), row('b', 'en')];
    for (const accounts of [list, [...list].reverse()]) {
      expect(chooseAccount(accounts, 'instagram', 'de')).toMatchObject({ account: { id: 'a' } });
      expect(chooseAccount(accounts, 'instagram', 'en')).toMatchObject({ account: { id: 'b' } });
    }
  });
  it('nimmt ein einzelnes Konto nur, wenn es keiner anderen Nische gehört', () => {
    expect(chooseAccount([row('a', null)], 'instagram', 'de')).toMatchObject({ account: { id: 'a' } });
    expect(chooseAccount([row('a', 'en')], 'instagram', 'de')).toEqual({ error: 'account_not_assigned' });
    expect(chooseAccount([row('a', null), row('b', null)], 'instagram', 'de')).toEqual({
      error: 'account_not_assigned',
    });
  });
  it('weicht bei abgelaufener Anmeldung nicht auf ein anderes Konto aus', () => {
    expect(chooseAccount([row('a', 'de', 'expired'), row('b', null)], 'instagram', 'de')).toEqual({
      error: 'not_connected',
    });
    expect(chooseAccount([row('a', null, 'expired'), row('b', null)], 'instagram', 'de')).toEqual({
      error: 'account_not_assigned',
    });
    expect(chooseAccount([row('a', null, 'connected', 'youtube')], 'instagram', 'de')).toEqual({
      error: 'not_connected',
    });
  });
});
