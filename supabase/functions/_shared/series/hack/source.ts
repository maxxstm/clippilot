import { z } from 'zod';

import { askGemini, type GeminiOptions } from '../../gemini.ts';
import { usableHackTopics, type HackTopic } from './topic.ts';

/** Schlägt Hacks vor. Ob ein Prompt wirklich hilft, zeigt erst die Probe. */
export interface HackSource {
  suggest(input: { known: string[]; count: number }): Promise<HackTopic[]>;
}

const str = { type: 'string' };
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
});
const textJson = object(
  Object.fromEntries(
    ['headline', 'problem', 'prompt', 'marked', 'example', 'attachment', 'doubt', 'why', 'note'].map((k) => [k, str]),
  ),
);
export const hackTopicsJsonSchema = object({
  topics: { type: 'array', items: object({ title: str, brief: object({ de: textJson, en: textJson }) }) },
});

export const hackSearchPrompt = (known: string[], count: number) =>
  `Du planst eine Serie kurzer Videos „AI-Hack des Tages“: ein Alltagsproblem, ein Prompt zum Abschreiben, das Ergebnis. Zielgruppe: Studenten, Angestellte, Selbstständige, keine Technikfans.

Schlage ${count} Hacks vor, für die ALLES gilt:
1. Das Problem hat fast jeder, und es passiert immer wieder (Briefe, Mails, Verträge verstehen, Planen, Lernen, Kochen, Reisen, Absagen, Reklamationen).
2. Der Prompt funktioniert mit jedem kostenlosen KI-Chat ohne besondere Funktionen, höchstens mit Text oder Foto als Anhang.
3. Er ist besser als die naheliegende Frage, weil er etwas Bestimmtes verlangt. Genau das steht in marked.
4. Man will das Video speichern oder jemandem schicken.
5. Keine Firmen, Marken oder echten Personen. Kein Rat zu Geldanlage, Gesundheit, Recht oder Politik. Nichts, womit man andere täuscht oder kontrolliert.

Diese gibt es schon, nimm keine ähnlichen: ${known.join('; ') || 'keine'}

Je Hack: title (kurzer deutscher Name) und brief mit de und en. Deutsch in Du-Form, Englisch neu formuliert statt übersetzt.
- headline: das Problem als Schlagzeile, höchstens 50 Zeichen
- problem: ein gesprochener Satz von jemandem, der genervt ist, höchstens 100 Zeichen
- prompt: zum Abschreiben, 60 bis 220 Zeichen, ohne eckige oder geschweifte Klammern, funktioniert ohne Ändern
- marked: der entscheidende Teil, wörtlich aus prompt, höchstens 70 Zeichen
- example: ein vollständig erfundenes Beispiel, mit dem man den Prompt ausprobiert (zum Beispiel der Text eines Briefs), 100 bis 700 Zeichen, mit erfundenen Namen
- attachment: kurzer Name des Anhangs, zum Beispiel „Foto vom Brief“
- doubt: skeptische Nachfrage, höchstens 50 Zeichen
- why: warum der Prompt so besser ist, ein gesprochener Satz, höchstens 110 Zeichen
- note: ehrlicher Hinweis, höchstens 60 Zeichen, zum Beispiel „Fristen immer im Original prüfen“ oder „Namen vorher abdecken“`;

type Options = Pick<GeminiOptions<unknown>, 'fetchImpl' | 'sleep' | 'fallbacks'> & { apiKey: string };

export class GeminiHackSource implements HackSource {
  constructor(private readonly options: Options) {}

  async suggest({ known, count }: { known: string[]; count: number }): Promise<HackTopic[]> {
    const { value } = await askGemini({
      ...this.options,
      budgetMs: 100_000,
      request: {
        contents: [{ role: 'user', parts: [{ text: hackSearchPrompt(known, count) }] }],
        generationConfig: {
          temperature: 1,
          responseMimeType: 'application/json',
          responseJsonSchema: hackTopicsJsonSchema,
        },
      },
      parse: (json) => z.object({ topics: z.array(z.unknown()) }).parse(json).topics,
    });
    return usableHackTopics(value, known).slice(0, count);
  }
}
