import { describe, expect, it } from 'vitest';

import { claimSchema, toDialogue } from '../../voice/seriesVoice.ts';
import { buildHackEpisode } from './build.ts';
import { hackProof, hackTopic } from './fixtures.ts';
import { GeminiHackTester } from './proof.ts';
import { hackProofSchema, hackTopicSchema, usableHackTopics } from './topic.ts';

const answer = (value: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }));
/** Erst antwortet die KI auf den Prompt, dann prüft ein zweiter Aufruf die Antwort */
const gemini = (verdict: object) => async (_: string, init: RequestInit) =>
  String(init.body).includes('ANTWORT DER KI')
    ? answer({ useful: true, problem: '', ...hackProof.answer!.de, ...verdict })
    : answer({ answer: 'Du musst den Antrag bis zum 15.03. einreichen.' });

describe('Themen', () => {
  it('nimmt das Beispiel an', () => {
    expect(hackTopicSchema.safeParse(hackTopic).success).toBe(true);
    expect(hackProofSchema.safeParse(hackProof).success).toBe(true);
  });
  it('verwirft Doppelte, Marken, Klammern und eine Markierung, die nicht im Prompt steht', () => {
    const change = (over: object) => ({
      ...hackTopic,
      title: 'Neu',
      brief: { ...hackTopic.brief, de: { ...hackTopic.brief.de, ...over } },
    });
    expect(usableHackTopics([hackTopic], [hackTopic.title])).toHaveLength(0);
    expect(usableHackTopics([change({ why: 'So antwortet ChatGPT viel genauer als sonst.' })], [])).toHaveLength(0);
    expect(usableHackTopics([change({ doubt: '[seufzt] Echt?' })], [])).toHaveLength(0);
    expect(usableHackTopics([change({ marked: 'steht nirgends im Prompt' })], [])).toHaveLength(0);
    expect(usableHackTopics([change({})], [])).toHaveLength(1);
  });
});

describe('Probe', () => {
  it('besteht nur, wenn die Antwort in beiden Sprachen hilft', async () => {
    const good = await new GeminiHackTester({ apiKey: 'x', fetchImpl: gemini({}) }).test(hackTopic, '2026-12-28');
    expect(good).toMatchObject({ id: 'probe', check: 'found', checkedOn: '2026-12-28' });
    const bad = await new GeminiHackTester({
      apiKey: 'x',
      fetchImpl: gemini({ useful: false, problem: 'Die Frist ist falsch.' }),
    }).test(hackTopic, '2026-12-28');
    expect(bad).toMatchObject({ check: 'missing', answer: null, problem: 'Die Frist ist falsch.' });
  });
});

describe('Skript', () => {
  const episode = buildHackEpisode(hackTopic, hackProof, 1);
  const versions = episode.script.fassungen as Record<'de' | 'en', { zeilen: { text: string }[]; caption: string }>;

  it('bleibt kurz und trägt den Prompt in der Caption', () => {
    for (const lang of ['de', 'en'] as const) {
      const chars = versions[lang].zeilen.reduce((n, z) => n + z.text.length, 0);
      expect(chars).toBeLessThan(520);
      expect(versions[lang].caption).toContain(hackTopic.brief[lang].prompt);
      expect(versions[lang].caption.match(/#/g)!.length).toBeLessThanOrEqual(5);
    }
  });
  it('lässt sich mit den zwei Stimmen der Vorlage vertonen', () => {
    const claim = claimSchema.parse({
      variant_id: '11111111-1111-4111-8111-111111111111',
      owner_id: '22222222-2222-4222-8222-222222222222',
      language: 'de',
      take: 1,
      script: versions.de,
      voices: { roles: { frage: { voice: 'Puck' }, erklaerer: { voice: 'Kore' } } },
    });
    expect(toDialogue(claim).lines).toHaveLength(8);
  });
  it('entsteht nicht ohne bestandene Probe', () => {
    expect(() => buildHackEpisode(hackTopic, { ...hackProof, check: 'missing', answer: null }, 1)).toThrow();
  });
});
