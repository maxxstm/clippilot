import { describe, expect, it } from 'vitest';

import { de } from '@/i18n/de';

import { CONNECT_ERRORS, connectSteps, GUIDES, isConnectTarget, parseMetaLoginUrl, toConnectError } from './steps';

const none = () => false;
const only =
  (...names: string[]) =>
  (n: string) =>
    names.includes(n);

describe('connectSteps', () => {
  it('braucht für Gemini und Apify nur einen Schlüssel', () => {
    expect(connectSteps('gemini', true, () => false)).toEqual(['geminiKey']);
    expect(connectSteps('apify', true, () => false)).toEqual(['apifyKey']);
  });

  it('führt den Betreiber beim ersten Mal durch die komplette Einrichtung', () => {
    expect(connectSteps('instagram', true, none)).toEqual([
      'accountType',
      'metaAccount',
      'metaApp',
      'metaLogin',
      'metaKeys',
      'login',
    ]);
    expect(connectSteps('tiktok', true, none)).toEqual(['tiktokApp', 'tiktokProducts', 'tiktokKeys', 'login']);
    expect(connectSteps('youtube', true, none)).toEqual(['googleProject', 'googleKeys', 'googleApi', 'login']);
  });

  it('überspringt die Einrichtung nur, wenn alle Schlüssel da sind', () => {
    expect(connectSteps('tiktok', true, only('tiktok_client_key', 'tiktok_client_secret'))).toEqual(['login']);
    expect(connectSteps('youtube', true, only('google_client_id'))).toHaveLength(4);
    // Ohne Konfiguration (Einrichtung von vor D-057) geht es noch einmal durch die Anleitung
    const old = ['instagram_app_id', 'instagram_app_secret'];
    expect(connectSteps('instagram', true, only(...old))).toHaveLength(6);
    expect(connectSteps('instagram', true, only(...old, 'instagram_config_id'))).toEqual(['accountType', 'login']);
  });

  it('normale Nutzer sehen nie eine technische Einrichtung', () => {
    expect(connectSteps('instagram', false, none)).toEqual(['accountType', 'login']);
    expect(connectSteps('tiktok', false, none)).toEqual(['login']);
    expect(connectSteps('youtube', false, none)).toEqual(['login']);
  });
});

describe('parseMetaLoginUrl', () => {
  const redirect = 'https://x.supabase.co/functions/v1/social-connect';
  const query = `client_id=123456789&redirect_uri=${encodeURIComponent(redirect)}&response_type=code&config_id=987654321`;

  it('liest App-ID, Konfiguration und Adresse aus dem kopierten Link', () => {
    const expected = { appId: '123456789', configId: '987654321', redirectUri: redirect };
    expect(parseMetaLoginUrl(` https://www.facebook.com/v26.0/dialog/oauth?${query}\n`)).toEqual(expected);
    expect(parseMetaLoginUrl(`https://www.facebook.com/dialog/oauth?${query}`)).toEqual(expected);
  });

  it('lehnt alles andere ab', () => {
    for (const bad of [
      '',
      '123456789',
      redirect,
      `https://facebook.com.boese.example/dialog/oauth?${query}`,
      'https://www.facebook.com/dialog/oauth?client_id=123456789',
    ])
      expect(parseMetaLoginUrl(bad), bad).toBeNull();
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
