/** Probe: den Prompt wirklich mit dem Beispiel ausführen und die Antwort ehrlich zusammenfassen */
import { z } from 'zod';

import { askGemini, type GeminiOptions } from '../../gemini.ts';
import { LANGUAGES, type Language } from '../topic.ts';
import { hackProofSchema, type HackAnswer, type HackProof, type HackTopic } from './topic.ts';

export interface HackTester {
  test(topic: HackTopic, today: string): Promise<HackProof>;
}

const str = { type: 'string' };
const judgeJsonSchema = {
  type: 'object',
  properties: {
    useful: { type: 'boolean' },
    problem: str,
    lines: { type: 'array', items: str, minItems: 2, maxItems: 4 },
    spoken: str,
  },
  required: ['useful', 'problem', 'lines', 'spoken'],
};
const judgeSchema = z.object({
  useful: z.boolean(),
  problem: z.string(),
  lines: z.array(z.string()),
  spoken: z.string(),
});

const judgePrompt = (lang: Language, prompt: string, example: string, reply: string) =>
  `Ein Video verspricht: Wer diesen Prompt benutzt, bekommt eine wirklich hilfreiche Antwort. Prüfe das streng.

useful ist nur wahr, wenn die Antwort richtig ist, zum Beispiel passt, nichts erfindet, keine Zahlen oder Fristen verdreht und deutlich mehr hilft, als das Beispiel selbst zu lesen. Sonst false und in problem kurz warum.
lines: die Antwort in zwei bis vier Stichpunkten, je höchstens 55 Zeichen, nur was wirklich darin steht.
spoken: derselbe Befund in einem gesprochenen Satz, höchstens 130 Zeichen.
lines und spoken auf ${lang === 'de' ? 'Deutsch, Du-Form' : 'Englisch'}, ohne Klammern und ohne Aufzählungszeichen.

PROMPT
${prompt}

BEISPIEL
${example}

ANTWORT DER KI
${reply}`;

type Ask = Pick<GeminiOptions<unknown>, 'fetchImpl' | 'sleep' | 'fallbacks'> & { apiKey: string };

export class GeminiHackTester implements HackTester {
  constructor(private readonly ask: Ask) {}

  private async run(topic: HackTopic, lang: Language): Promise<{ answer: HackAnswer } | { problem: string }> {
    const { prompt, example } = topic.brief[lang];
    const { value: answered } = await reply(this.ask, `${prompt}\n\n${example}`);
    const { value } = await askGemini({
      ...this.ask,
      budgetMs: 40_000,
      request: {
        contents: [{ role: 'user', parts: [{ text: judgePrompt(lang, prompt, example, answered) }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseJsonSchema: judgeJsonSchema },
      },
      parse: (json) => judgeSchema.parse(json),
    });
    if (!value.useful) return { problem: value.problem || 'Die Antwort hat nicht geholfen.' };
    const parsed = hackProofSchema.shape.answer.unwrap().shape.de.safeParse(value);
    return parsed.success ? { answer: parsed.data } : { problem: 'Die Antwort passt nicht ins Bild.' };
  }

  async test(topic: HackTopic, today: string): Promise<HackProof> {
    const results = await Promise.all(LANGUAGES.map((lang) => this.run(topic, lang)));
    const [de, en] = results as [(typeof results)[number], (typeof results)[number]];
    const base = { id: 'probe' as const, checkedOn: today };
    if ('answer' in de && 'answer' in en)
      return { ...base, check: 'found', answer: { de: de.answer, en: en.answer }, problem: null };
    const problem = 'problem' in de ? de.problem : 'problem' in en ? en.problem : '';
    return { ...base, check: 'missing', answer: null, problem: problem.slice(0, 300) };
  }
}

/** Die Antwort so, wie ein Zuschauer sie bekäme; das Feld dient nur dem Transport */
function reply(ask: Ask, text: string) {
  return askGemini({
    ...ask,
    budgetMs: 40_000,
    request: {
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseJsonSchema: { type: 'object', properties: { answer: str }, required: ['answer'] },
      },
    },
    parse: (json) =>
      z
        .object({ answer: z.string().min(20) })
        .parse(json)
        .answer.slice(0, 6000),
  });
}
