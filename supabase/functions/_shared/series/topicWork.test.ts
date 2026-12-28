import { describe, expect, it } from 'vitest';

import { topic } from './fixtures.ts';
import { hackProof, hackTopic } from './hack/fixtures.ts';
import { GeminiTopicSource, usableTopics } from './topicSource.ts';
import { runTopicWork } from './topicWork.ts';

const ID = '11111111-1111-4111-8111-111111111111';
function setup(work: object | null, over: Partial<Parameters<typeof runTopicWork>[0]> = {}) {
  const calls: [string, Record<string, unknown> | undefined][] = [];
  const admin = {
    rpc: async (name: string, args?: Record<string, unknown>) => {
      calls.push([name, args]);
      const claimed = work && {
        seriesId: ID,
        number: 3,
        topic: null,
        known: ['Altes Thema'],
        lastDirection: null,
        ...work,
      };
      return { data: name === 'claim_series_topic_work' ? claimed : 1, error: null };
    },
  };
  const result = runTopicWork({
    admin: admin as unknown as Parameters<typeof runTopicWork>[0]['admin'],
    writer: { write: async () => ({ title: 'T', script: {}, direction: {} }) },
    source: { suggest: async () => [topic] },
    hack: {
      source: { suggest: async () => [hackTopic] },
      tester: { test: async () => hackProof },
    },
    today: '2026-12-28',
    check: async (facts) => facts,
    ...over,
  });
  return { calls, result };
}
const stored = { id: ID, ...topic };

describe('runTopicWork', () => {
  it('tut nichts, wenn nichts ansteht', async () => {
    const s = setup(null);
    expect(await s.result).toBeNull();
    expect(s.calls).toHaveLength(1);
  });
  it('legt gefundene Themen nur als Vorschläge ab', async () => {
    const s = setup({ kind: 'search' });
    expect(await s.result).toEqual({ kind: 'search', added: 1 });
    expect(s.calls.map((c) => c[0])).toEqual(['claim_series_topic_work', 'propose_topics']);
  });
  it('speichert das Ergebnis der Quellenprüfung', async () => {
    const s = setup({ kind: 'check', topic: stored });
    expect(await s.result).toMatchObject({ kind: 'check', found: 5, of: 5 });
    expect(s.calls[1]![0]).toBe('save_topic_check');
  });
  it('schreibt kein Skript, solange eine Zahl in der Quelle fehlt', async () => {
    const facts = topic.facts.map((f, i) => (i === 2 ? { ...f, check: 'missing' as const } : f));
    const s = setup({ kind: 'script', topic: { ...stored, facts } });
    expect(await s.result).toMatchObject({ error: expect.stringContaining('Fahrt') });
    expect(s.calls.map((c) => c[0])).toEqual(['claim_series_topic_work', 'fail_topic_work']);
  });
  it('meldet einen Fehler beim Schreiben, ohne eine Folge anzulegen', async () => {
    const s = setup(
      { kind: 'script', topic: stored },
      { writer: { write: async () => Promise.reject(new Error('besetzt')) } },
    );
    expect(await s.result).toMatchObject({ error: 'besetzt' });
    expect(s.calls.at(-1)).toEqual(['fail_topic_work', { p_topic: ID, p_error: 'besetzt' }]);
  });
  it('legt aus einem geprüften Thema eine Folge an', async () => {
    const s = setup({ kind: 'script', topic: stored });
    await s.result;
    expect(s.calls.at(-1)).toEqual([
      'save_series_script',
      { p_topic: ID, p_title: 'T', p_script: {}, p_direction: {} },
    ]);
  });
});

describe('usableTopics', () => {
  it('glaubt der KI kein Prüfergebnis', () => {
    const [found] = usableTopics([topic], [], 2026);
    expect(found!.facts.every((f) => f.check === null && f.checkedOn === null)).toBe(true);
  });
  it('wirft Bekanntes, Doppeltes, Altes, Internes und Unstimmiges weg', () => {
    const change = (over: object) => ({
      ...topic,
      title: 'Neu',
      facts: topic.facts.map((f, i) => (i === 1 ? { ...f, ...over } : f)),
    });
    expect(usableTopics([topic], [topic.title.toUpperCase()], 2026)).toEqual([]);
    expect(usableTopics([topic, topic], [], 2026)).toHaveLength(1);
    for (const over of [
      { year: 2010 },
      { url: 'https://localhost/x' },
      { amount: 19 },
      { id: 'fahrt' },
      { url: 'http://example.org' },
    ])
      expect(usableTopics([change(over)], [], 2026), JSON.stringify(over)).toEqual([]);
  });
});

describe('GeminiTopicSource', () => {
  const text = (value: string, chunks: object[] = []) =>
    Response.json({
      candidates: [{ content: { parts: [{ text: value }] }, groundingMetadata: { groundingChunks: chunks } }],
    });
  it('sucht zuerst und strukturiert dann', async () => {
    const bodies: string[] = [];
    const source = new GeminiTopicSource({
      apiKey: 'k',
      fallbacks: [],
      fetchImpl: async (_, init) => {
        bodies.push(String(init.body));
        return bodies.length === 1
          ? text('Notizen', [{ web: { uri: 'https://example.org/paket', title: 'example.org' } }])
          : text(JSON.stringify({ topics: [topic] }));
      },
    });
    const topics = await source.suggest({ known: ['Altes Thema'], count: 5 });
    expect(topics).toHaveLength(1);
    expect(bodies[0]).toContain('google_search');
    expect(bodies[0]).toContain('Altes Thema');
    expect(bodies[1]).toContain('https://example.org/paket');
  });
  it('bricht ab, wenn die KI ohne Suche antwortet', async () => {
    const source = new GeminiTopicSource({ apiKey: 'k', fetchImpl: async () => text('Ausgedacht') });
    await expect(source.suggest({ known: [], count: 5 })).rejects.toThrow('nichts geliefert');
  });
});

describe('runTopicWork mit der Vorlage AI-Hack', () => {
  const template = 'ai_hack';
  const open = { id: ID, ...hackTopic, facts: [] };

  it('legt Vorschläge ohne Zahlen ab', async () => {
    const s = setup({ kind: 'search', template });
    expect(await s.result).toEqual({ kind: 'search', added: 1 });
    expect(s.calls[1]![1]).toMatchObject({ p_topics: [{ title: hackTopic.title, facts: [] }] });
  });
  it('speichert die Probe als einzigen Eintrag', async () => {
    const s = setup({ kind: 'check', template, topic: open });
    expect(await s.result).toMatchObject({ found: 1, of: 1 });
    expect(s.calls[1]).toEqual(['save_topic_check', { p_topic: ID, p_facts: [hackProof] }]);
  });
  it('schreibt das Skript aus Thema und Probe', async () => {
    const s = setup({ kind: 'script', template, topic: { ...open, facts: [hackProof] } });
    expect(await s.result).toMatchObject({ kind: 'script', episode: 1 });
    expect(s.calls[1]![1]).toMatchObject({ p_title: hackTopic.title, p_direction: { format: 'ai_hack' } });
  });
});
