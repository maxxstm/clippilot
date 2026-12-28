import { describe, expect, it } from 'vitest';

import { accountsFor, defaultWeekdays, sourcesOf, stageOf, toggleAccount, hackOf } from './model';

const v = (status: string, attempts = 1, progress: number | null = null) => ({ status, attempts, progress });

describe('stageOf', () => {
  it('zeigt den Schritt, an dem eine Folge gerade hängt', () => {
    expect(stageOf('producing', [v('queued', 0), v('queued', 0)])).toEqual({ key: 'script' });
    expect(stageOf('producing', [v('rendering', 1, 40), v('voicing')])).toEqual({ key: 'voice' });
    expect(stageOf('producing', [v('rendering', 1, 0), v('rendering')])).toEqual({ key: 'renderWaiting' });
    expect(stageOf('producing', [v('ready'), v('rendering', 1, 24)])).toEqual({ key: 'render', progress: 62 });
    expect(stageOf('review', [v('ready')])).toEqual({ key: 'review' });
  });
});

describe('Konten', () => {
  const accounts = [
    { id: 'de', platform: 'instagram', status: 'connected', language: 'de' },
    { id: 'en', platform: 'instagram', status: 'connected', language: 'en' },
    { id: 'yt', platform: 'youtube', status: 'connected', language: null },
    { id: 'alt', platform: 'instagram', status: 'expired', language: 'de' },
  ];
  it('bietet nur verbundene Konten an, die zur Sprache passen', () => {
    expect(accountsFor(accounts, 'de').map((a) => a.id)).toEqual(['de', 'yt']);
  });
  it('erlaubt je Plattform nur eins', () => {
    expect(toggleAccount(['de', 'yt'], accounts[1]!, accounts)).toEqual(['yt', 'en']);
    expect(toggleAccount(['de', 'yt'], accounts[2]!, accounts)).toEqual(['de']);
  });
});

describe('defaultWeekdays', () => {
  it('trifft den Rhythmus aus dem Setup', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7]) expect(defaultWeekdays(n)).toHaveLength(n);
    expect(defaultWeekdays(14)).toHaveLength(7);
  });
});

describe('sourcesOf', () => {
  it('lässt kaputte und gefährliche Links weg', () => {
    const quellen = {
      a: { titel: 'A', url: 'https://example.org/a.pdf', abgerufen: '2026-12-27' },
      b: { titel: 'B', url: 'javascript:alert(1)' },
      c: 'x',
    };
    expect(sourcesOf({ quellen }).map((s) => s.titel)).toEqual(['A']);
    expect(sourcesOf(null)).toEqual([]);
  });
});

describe('hackOf', () => {
  const text = { problem: 'P', prompt: 'Frag genau so', example: 'E', note: 'N' };
  const brief = { de: text, en: { ...text, prompt: 'Ask like this' } };
  const facts = [{ check: 'found', answer: { de: { lines: ['Kurz'] }, en: { lines: ['Short'] } } }];

  it('zeigt Prompt und Antwort in der Sprache der App', () => {
    expect(hackOf(brief, facts, '2026-12-28', 'de')).toMatchObject({ state: 'found', answer: ['Kurz'] });
    expect(hackOf(brief, facts, '2026-12-28', 'en-GB')).toMatchObject({ prompt: 'Ask like this', answer: ['Short'] });
  });
  it('wartet, bis die Probe gelaufen ist, und kennt Zahlen-Themen nicht', () => {
    expect(hackOf(brief, [], null, 'de')).toMatchObject({ state: 'pending', answer: [] });
    expect(hackOf({ motif: 'eis' }, [], null, 'de')).toBeNull();
  });
});
