import { describe, expect, it } from 'vitest';

import { topic } from './fixtures.ts';
import { integerWords, looseNumber, spoken, wrongShare, written } from './numbers.ts';
import { checkFacts, containsValue, fetchText, isPublicUrl, toText } from './sourceCheck.ts';
import { buildReceipt, type Fact } from './topic.ts';

const withFacts = (change: (f: Fact) => Fact | null) => ({
  ...topic,
  facts: topic.facts.flatMap((f) => change(f) ?? []),
});

describe('buildReceipt', () => {
  it('rechnet in Cent und weist den unbelegten Rest aus', () => {
    const r = buildReceipt(topic);
    expect(r).toMatchObject({ divider: 100, total: 2000, result: 80 });
    expect(r.lines.map((l) => [l.fact?.id ?? 'rest', l.amount])).toEqual([
      ['lager', 900],
      ['fahrt', 500],
      ['karton', 250],
      ['rest', 270],
    ]);
    expect(r.lines.reduce((n, l) => n + l.amount, r.result)).toBe(r.total);
  });
  it.each([
    ['Posten größer als der Preis', (f: Fact) => (f.id === 'lager' ? { ...f, amount: 19 } : f)],
    ['mehr als die Hälfte unbelegt', (f: Fact) => (f.id === 'lager' ? { ...f, amount: 1 } : f)],
    ['verschiedene Einheiten', (f: Fact) => (f.id === 'fahrt' ? { ...f, unit: 'gbp' as const } : f)],
    ['kein Ergebnis', (f: Fact) => (f.role === 'result' ? null : f)],
    ['zu viele Nachkommastellen', (f: Fact) => (f.id === 'fahrt' ? { ...f, amount: 5.123 } : f)],
  ])('lehnt ab: %s', (_, change) => {
    expect(() => buildReceipt(withFacts(change))).toThrow();
  });
});

describe('Zahlen', () => {
  it('spricht und schreibt Beträge in beiden Sprachen', () => {
    expect(spoken(1.81, 'eur', 'de')).toBe('ein Euro einundachtzig');
    expect(spoken(0.18, 'gbp', 'en')).toBe('eighteen pence');
    expect(spoken(23.9, 'percent', 'de')).toBe('dreiundzwanzig Komma neun Prozent');
    expect(written(1.8, 'eur', 'de')).toBe('1,80 €');
    expect(written(1.8, 'gbp', 'en')).toBe('£1.80');
    expect(written(0.8, 'eur', 'en')).toBe('80 cents');
    expect(integerWords(1234, 'de')).toBe('eintausendzweihundertvierunddreißig');
    expect(integerWords(1234, 'en')).toBe('one thousand two hundred and thirty-four');
  });
  it('findet frei geschriebene Zahlen, aber keine gewöhnlichen Wörter', () => {
    expect(looseNumber('Das sind zwanzig Euro', 'de')).toBe('zwanzig');
    expect(looseNumber('about 30 of them', 'en')).toBe('30');
    expect(looseNumber('Achtung, ein Karton! Das dreht sich.', 'de')).toBeNull();
    expect(looseNumber('Someone often listened to one coin', 'en')).toBeNull();
  });
  it('lässt „Hälfte“ nur zu, wenn eine Zahl dazu passt', () => {
    expect(wrongShare('Fast die Hälfte', 'de', [0.45])).toBeNull();
    expect(wrongShare('Fast die Hälfte', 'de', [0.25])).toBe('Hälfte');
  });
});

describe('Quellenprüfung', () => {
  it('findet nur ganze Zahlen', () => {
    expect(containsValue('Es sind 30&nbsp;Prozent.'.replace('&nbsp;', '\u00a0'), '30 %')).toBe(true);
    expect(containsValue('Es sind 130 %', '30 %')).toBe(false);
    expect(containsValue('Es sind 2,30 %', '30 %')).toBe(false);
    expect(containsValue('Preis: 3,501 Euro', '3,50')).toBe(false);
    expect(containsValue('Personal', 'Personal')).toBe(false);
  });
  it('ignoriert Skripte und Markup', () => {
    expect(toText('<script>30 %</script><p>12&#8239;<b>%</b> &euro;</p>').replace(/\s+/g, ' ').trim()).toBe('12 % €');
  });
  it('ruft keine internen Adressen ab, auch nicht nach einer Weiterleitung', async () => {
    for (const url of [
      'http://example.org',
      'https://127.0.0.1/',
      'https://[::1]/',
      'https://db.internal/',
      'https://example.org:8443/',
      'https://a@example.org/',
      'https://2130706433/',
    ])
      expect(isPublicUrl(url), url).toBe(false);
    const asked: string[] = [];
    const text = await fetchText('https://example.org/a', async (url) => {
      asked.push(url);
      return new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/latest' } });
    });
    expect(text).toBeNull();
    expect(asked).toEqual(['https://example.org/a']);
  });
  it('vermerkt je Zahl gefunden, fehlt oder nicht lesbar und liest jede Seite einmal', async () => {
    let calls = 0;
    const facts = [
      ...topic.facts.map((f) => ({ ...f, check: null })),
      { ...topic.facts[1]!, id: 'pdf', url: 'https://example.org/x.pdf' },
    ];
    const checked = await checkFacts(facts, '2026-12-28', async (url) => {
      calls++;
      if (url.endsWith('.pdf')) return new Response('%PDF', { headers: { 'content-type': 'application/pdf' } });
      return new Response('<p>20,00 Euro, davon 9,00 Euro und 5,00 Euro, dann 2,50 Euro</p>', {
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    });
    expect(calls).toBe(2);
    expect(checked.map((f) => f.check)).toEqual(['found', 'found', 'found', 'found', 'missing', 'unreadable']);
    expect(checked.every((f) => f.checkedOn === '2026-12-28')).toBe(true);
  });
});
