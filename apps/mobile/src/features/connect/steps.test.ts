import { describe, expect, it } from 'vitest';

import { de } from '@/i18n/de';

import { CONNECT_ERRORS, connectSteps, GUIDES, isConnectTarget, toConnectError } from './steps';

const none = () => false;
const only =
  (...names: string[]) =>
  (n: string) =>
    names.includes(n);

describe('connectSteps', () => {
  it('führt den Betreiber beim ersten Mal durch die komplette Einrichtung', () => {
    expect(connectSteps('instagram', true, none)).toEqual(['accountType', 'metaApp', 'metaLogin', 'metaKeys', 'login']);
    expect(connectSteps('tiktok', true, none)).toEqual(['tiktokApp', 'tiktokProducts', 'tiktokKeys', 'login']);
    expect(connectSteps('youtube', true, none)).toEqual(['googleProject', 'googleKeys', 'googleApi', 'login']);
  });

  it('überspringt die Einrichtung nur, wenn beide Schlüssel da sind', () => {
    expect(connectSteps('tiktok', true, only('tiktok_client_key', 'tiktok_client_secret'))).toEqual(['login']);
    expect(connectSteps('youtube', true, only('google_client_id'))).toHaveLength(4);
  });

  it('normale Nutzer sehen nie eine technische Einrichtung', () => {
    expect(connectSteps('instagram', false, none)).toEqual(['accountType', 'login']);
    expect(connectSteps('tiktok', false, none)).toEqual(['login']);
    expect(connectSteps('youtube', false, none)).toEqual(['login']);
  });
});

describe('Texte und Fehler', () => {
  it('jede Anweisung und jeder Fehlercode hat einen Text', () => {
    for (const [name, items] of Object.entries(GUIDES)) {
      const texts = de.connect.guides[name as keyof typeof GUIDES] as Record<string, string>;
      items.forEach((_, i) => expect(texts[`s${i + 1}`], `${name}.s${i + 1}`).toBeTruthy());
    }
    for (const c of CONNECT_ERRORS) expect(de.connect.errors[c], c).toBeTruthy();
  });
  it('unbekannte Werte fallen auf die allgemeine Hilfe zurück', () => {
    expect(toConnectError('quatsch')).toBe('failed');
    expect(toConnectError('api_disabled')).toBe('api_disabled');
    expect(isConnectTarget('snapchat')).toBe(false);
    expect(isConnectTarget('youtube')).toBe(true);
  });
});
