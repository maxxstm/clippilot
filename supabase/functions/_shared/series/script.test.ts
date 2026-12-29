import { describe, expect, it } from 'vitest';

import { goodDraft, topic } from './fixtures.ts';
import { buildEpisode, buildPrompt, fill, GeminiScriptWriter, reviewDraft, type Draft } from './script.ts';
import { spoken, written } from './numbers.ts';

const edit = (change: (d: Draft) => void) => {
  const d = goodDraft();
  change(d);
  return reviewDraft(d, topic).join('\n');
};

describe('reviewDraft', () => {
  it('nimmt einen Entwurf an, der alle Regeln erfüllt', () => {
    expect(reviewDraft(goodDraft(), topic)).toEqual([]);
  });
  it.each<[string, (d: Draft) => void, string]>([
    ['freie Zahl', (d) => (d.lines[7]!.de.text = 'Das sind ja zwanzig Rechnungen!'), 'freie Zahl'],
    ['Ziffer im Titel', (d) => (d.en.title = 'Where 20 euros go'), 'ohne Zahlen'],
    [
      'falscher Anteil',
      (d) => (d.lines[10]!.de.text = 'Die Pappe kostet ein Drittel von allem, was du bezahlst.'),
      'passt zu keiner Zahl',
    ],
    [
      'andere Zahl je Sprache',
      (d) => (d.lines[8]!.en.text = 'And the courier is left with {karton} in the end.'),
      'dieselben Zahlen',
    ],
    ['unbekannte Kennung', (d) => (d.lines[8]!.facts = ['chef']), 'unbekannte Kennungen'],
    [
      'Land fehlt',
      (d) => (d.lines[2]!.en.text = 'It costs {paket}, according to one sample calculation.'),
      'aus DE stammen',
    ],
    ['Wendung fehlt', (d) => (d.lines[10]!.scene = 'waage'), 'wende muss genau einmal'],
    ['falscher Sprecher', (d) => (d.lines[4]!.scene = 'gesicht'), 'spricht die Münze'],
    [
      'Regieangabe beim Erzähler',
      (d) => (d.lines[4]!.de.text = '[sighs] Der größte Posten ist das Lager mit {lager}.'),
      'nur bei der Münze',
    ],
  ])('beanstandet: %s', (_, change, expected) => {
    expect(edit(change)).toContain(expected);
  });
  it('verlangt eine andere Abfolge als in der letzten Folge', () => {
    const { direction } = buildEpisode(goodDraft(), topic, 1);
    expect(reviewDraft(goodDraft(), topic, direction).join()).toContain('dieselbe wie in der letzten Folge');
  });
});

describe('fill', () => {
  it('setzt genau, gerundet und in Worten ein', () => {
    expect(fill('Es sind {karton}.', topic, 'de', written)).toBe('Es sind 2,50 €.');
    expect(fill('Es sind {karton~}.', topic, 'de', spoken)).toBe('Es sind rund drei Euro.');
    expect(fill('Es sind etwa {lager~}.', topic, 'de', written)).toBe('Es sind etwa 9 €.');
    expect(fill('{lager} go.', topic, 'en', spoken)).toBe('Nine euros go.');
  });
});

describe('buildEpisode', () => {
  const { script, direction, title } = buildEpisode(goodDraft(), topic, 7);
  const de = (
    script.fassungen as Record<
      string,
      {
        zeilen: { text: string; untertitel: string }[];
        bon: { zeilen: { wert: number }[]; start: { wert: number }; ergebnis: { wert: number }; untertitel: string };
        caption: string;
      }
    >
  ).de!;
  it('fügt die Schlussfrage vor der letzten Zeile ein', () => {
    expect(de.zeilen).toHaveLength(15);
    expect(de.zeilen.at(-2)!.text).toBe('Was sollen wir als Nächstes zerlegen?');
  });
  it('spricht Worte und zeigt Ziffern', () => {
    expect(de.zeilen[8]).toMatchObject({
      text: expect.stringContaining('achtzig Cent'),
      untertitel: expect.stringContaining('80 Cent'),
    });
    expect(de.zeilen[9]).toMatchObject({
      text: expect.stringContaining('[gasps]'),
      untertitel: expect.not.stringContaining('['),
    });
  });
  it('führt jede Seite einmal mit Adresse und Abrufdatum', () => {
    expect(Object.values(script.quellen as object)).toEqual([
      expect.objectContaining({
        titel: 'Testquelle (2025)',
        url: 'https://example.org/paket',
        abgerufen: '2026-12-27',
      }),
    ]);
  });
  it('hat einen Bon, der aufgeht, und nennt die Quelle', () => {
    expect(de.bon.start.wert + de.bon.zeilen.reduce((n, z) => n + z.wert, 0)).toBe(de.bon.ergebnis.wert);
    expect(de.bon.untertitel).toBe('NR. 007 / ALLES IN EURO');
    expect(de.caption).toContain('Quellen: Testquelle (2025)');
    expect(title).toBe('Das Testpaket');
  });
  it('gibt jeder Zeile Bilder, der Bon steht bis zum Schluss', () => {
    const pictures = direction.bilder as { typ: string }[][];
    expect(pictures).toHaveLength(de.zeilen.length);
    expect(pictures.findLastIndex((p) => p.length > 0)).toBe(12);
    expect(pictures[12]).toEqual([{ typ: 'bon', werte: {} }]);
  });
});

describe('GeminiScriptWriter', () => {
  const answer = (value: unknown) =>
    Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
  const run = (replies: unknown[]) => {
    const bodies: string[] = [];
    const writer = new GeminiScriptWriter({
      apiKey: 'k',
      fallbacks: [],
      sleep: async () => {},
      fetchImpl: async (_, init) => {
        bodies.push(String(init.body));
        return answer(replies[Math.min(bodies.length, replies.length) - 1]);
      },
    });
    return { bodies, result: writer.write({ topic, number: 2 }) };
  };
  it('lässt Fehler nachbessern und prüft das Ergebnis gegen die Belege', async () => {
    const bad = goodDraft();
    bad.lines[7]!.de.text = 'Das sind ja zwanzig Rechnungen!';
    const { bodies, result } = run([bad, goodDraft(), { problems: [] }]);
    expect((await result).script.nummer).toBe(2);
    expect(bodies).toHaveLength(3);
    expect(bodies[1]).toContain('freie Zahl');
  });
  it('gibt bei unbelegten Behauptungen auf, statt einen Ersatztext zu liefern', async () => {
    const { result } = run([
      goodDraft(),
      { problems: ['Unbelegt'] },
      goodDraft(),
      { problems: ['Unbelegt'] },
      goodDraft(),
      { problems: ['Unbelegt'] },
      goodDraft(),
      { problems: ['Unbelegt'] },
    ]);
    await expect(result).rejects.toThrow('Unbelegt');
  });
  it('nennt im Auftrag nur Zahlen aus dem Thema', () => {
    const prompt = buildPrompt(topic, null);
    for (const f of topic.facts) expect(prompt).toContain(`{${f.id}} = ${written(f.amount, f.unit, 'de')}`);
  });
});

describe('Anfrage an die KI', () => {
  it('lässt wenig nachdenken und verträgt Kennungen mit Klammern', async () => {
    const braces = goodDraft();
    for (const l of braces.lines) l.facts = l.facts.map((f) => `{${f}}`);
    const bodies: string[] = [];
    const writer = new GeminiScriptWriter({
      apiKey: 'k',
      fallbacks: [],
      sleep: async () => {},
      fetchImpl: async (_, init) => {
        bodies.push(String(init.body));
        const value = bodies.length === 1 ? braces : { problems: [] };
        return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
      },
    });
    await writer.write({ topic, number: 2 });
    expect(bodies).toHaveLength(2);
    for (const body of bodies) expect(body).toContain('"thinkingLevel":"low"');
  });
});

describe('Überlastetes Hauptmodell', () => {
  it('fragt für die nächsten Aufrufe das Modell, das geantwortet hat', async () => {
    const asked: string[] = [];
    let answers = 0;
    const writer = new GeminiScriptWriter({
      apiKey: 'k',
      fallbacks: ['ersatz'],
      sleep: async () => {},
      fetchImpl: async (url) => {
        const model = /models\/([^:]+):/.exec(url)![1]!;
        asked.push(model);
        if (model !== 'ersatz') return new Response('', { status: 503 });
        const value = answers++ === 0 ? goodDraft() : { problems: [] };
        return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
      },
    });
    await writer.write({ topic, number: 2 });
    expect(asked.slice(asked.indexOf('ersatz'))).toEqual(['ersatz', 'ersatz']);
  });
});

describe('Szenenliste', () => {
  it('bietet Preisschild und Kasse nur bei einem Preis in Geld an', () => {
    // Testpaket kostet 20: mal fünf ergibt Anteile von 100
    const percent = {
      ...topic,
      facts: topic.facts.map((f) => ({ ...f, unit: 'percent' as const, amount: f.amount * 5 })),
    };
    expect(buildPrompt(topic, null)).toContain('- kasse (');
    expect(buildPrompt(percent, null)).not.toMatch(/- (kasse|preisschild) \(/);
  });
});

describe('Zu lange Texte', () => {
  it('lässt die KI nachbessern statt aufzugeben', async () => {
    const long = goodDraft();
    long.de.stamp = 'VIEL ZU LANGER STEMPEL';
    const bodies: string[] = [];
    const answers = [long, goodDraft(), { problems: [] }];
    const writer = new GeminiScriptWriter({
      apiKey: 'k',
      fallbacks: [],
      sleep: async () => {},
      fetchImpl: async (_, init) => {
        bodies.push(String(init.body));
        const value = answers[bodies.length - 1];
        return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });
      },
    });
    await writer.write({ topic, number: 2 });
    expect(bodies[1]).toContain('de.stamp');
  });
});
