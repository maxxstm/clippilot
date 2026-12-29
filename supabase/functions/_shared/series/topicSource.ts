import { z } from 'zod';

import { askGemini, type GeminiOptions } from '../gemini.ts';
import { isPublicUrl } from './sourceCheck.ts';
import { buildReceipt, MOTIFS, topicSchema, UNITS, type Topic } from './topic.ts';

/** Schlägt neue Themen vor. Sie sind nur Vorschläge: Die Quellen liest danach `checkFacts` nach. */
export interface TopicSource {
  suggest(input: { known: string[]; count: number }): Promise<Topic[]>;
}

const both = {
  type: 'object',
  properties: { de: { type: 'string' }, en: { type: 'string' } },
  required: ['de', 'en'],
};
export const topicsJsonSchema = {
  type: 'object',
  properties: {
    topics: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          brief: {
            type: 'object',
            properties: { motif: { type: 'string', enum: [...MOTIFS] }, question: both, restLabel: both },
            required: ['motif', 'question', 'restLabel'],
          },
          facts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                role: { type: 'string', enum: ['total', 'part', 'result', 'extra'] },
                amount: { type: 'number' },
                unit: { type: 'string', enum: [...UNITS] },
                label: both,
                claim: { type: 'string' },
                value: { type: 'string' },
                country: { type: 'string' },
                year: { type: 'integer' },
                source: { type: 'string' },
                url: { type: 'string' },
              },
              required: ['id', 'role', 'amount', 'unit', 'label', 'claim', 'value', 'country', 'year', 'source', 'url'],
            },
          },
        },
        required: ['title', 'brief', 'facts'],
      },
    },
  },
  required: ['topics'],
} as const;

/** Google-Suche gibt es im kostenlosen Zugang nur mit diesen Modellen (geprüft am 27.12.2026, 500 Anfragen am Tag) */
export const SEARCH_MODEL = 'gemini-2.5-flash';
const SEARCH_FALLBACKS = ['gemini-2.5-flash-lite'];
const MAX_AGE_YEARS = 8;

const searchPrompt = (
  known: string[],
  count: number,
) => `Suche im Web nach belastbaren Aufschlüsselungen von Preisen: Wohin geht das Geld, wenn man etwas kauft?

Finde ${count} Themen, für die ALLES gilt:
1. Fast jeder hat es schon gekauft oder bezahlt.
2. Die Antwort überrascht.
3. Es gibt eine seriöse Quelle (Verband, Behörde, Hochschule, große Zeitung), die den Preis in mindestens drei Posten mit Zahlen aufteilt, höchstens fünf Jahre alt. Die Posten zusammen erklären mindestens die Hälfte des Preises.
4. Es funktioniert auf Deutsch und auf Englisch.
5. Kein Rat zu Geldanlage, Gesundheit, Recht oder Parteipolitik, keine Vorwürfe gegen einzelne Firmen.

Diese Themen gibt es schon, nimm keine ähnlichen: ${known.join('; ') || 'keine'}

Schreibe zu jedem Thema: den Gesamtpreis oder 100 Prozent, jeden Posten mit seiner Zahl genau so, wie sie in der Quelle steht, was am Ende übrig bleibt, Land, Jahr, Name der Quelle und die vollständige Adresse der Seite, auf der die Zahlen stehen. Bevorzuge normale Webseiten vor PDFs. Erfinde nichts. Findest du weniger Themen, nenne weniger.`;

const structurePrompt = (
  notes: string,
  sources: string[],
) => `Übertrage diese Recherche in das vorgegebene Format. Übernimm nur Zahlen und Adressen, die darin stehen, und lass ein Thema weg, wenn ihm Zahlen fehlen.

- facts: genau eine Zahl mit role total (der Preis oder 100 bei Prozent), zwei bis sieben mit role part, genau eine mit role result (was übrig bleibt, oft der überraschend kleine Anteil). Alle drei in derselben unit. Weitere Zahlen als extra.
- amount ist die Zahl, bei Geld in ganzen Euro, Dollar oder Pfund (18 Cent = 0.18). value ist die Zahl wörtlich wie in der Quelle, zum Beispiel "30 Prozent" oder "€3.50".
- id: ein kurzes deutsches Wort in Kleinbuchstaben ohne Umlaute, je Thema eindeutig. label: höchstens 24 Zeichen.
- country: ISO-Kürzel mit zwei Buchstaben, WW für weltweit. source: Name der Quelle, höchstens 60 Zeichen.
- motif: das passende Bild, sonst paket. question: die Preisfrage als ein Satz ohne Zahlen. restLabel: Name für den nicht einzeln belegten Rest, höchstens 24 Zeichen.

RECHERCHE
${notes}

GEFUNDENE SEITEN
${sources.join('\n')}`;

const groundingSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })).default([]) }).optional(),
        groundingMetadata: z
          .object({
            groundingChunks: z
              .array(z.object({ web: z.object({ uri: z.string(), title: z.string().optional() }).optional() }))
              .default([]),
          })
          .optional(),
      }),
    )
    .min(1),
});

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;
type Options = Pick<GeminiOptions<unknown>, 'sleep' | 'fallbacks'> & { apiKey: string; fetchImpl?: FetchLike };

export class GeminiTopicSource implements TopicSource {
  constructor(private readonly options: Options) {}

  async suggest({ known, count }: Parameters<TopicSource['suggest']>[0]): Promise<Topic[]> {
    const { notes, sources } = await this.search(searchPrompt(known, count));
    const { value } = await askGemini({
      ...this.options,
      budgetMs: 60_000,
      request: {
        contents: [{ role: 'user', parts: [{ text: structurePrompt(notes, sources) }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseJsonSchema: topicsJsonSchema,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      },
      parse: (json) => z.object({ topics: z.array(z.unknown()) }).parse(json).topics,
    });
    return usableTopics(value, known, new Date().getFullYear()).slice(0, count);
  }

  /** Freitext, weil Suche und festes Format zusammen in diesem Modell nicht gehen */
  private async search(prompt: string): Promise<{ notes: string; sources: string[] }> {
    const fetchImpl = this.options.fetchImpl ?? fetch;
    let last = '';
    for (const model of [SEARCH_MODEL, ...SEARCH_FALLBACKS]) {
      try {
        const res = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.options.apiKey },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              tools: [{ google_search: {} }],
            }),
            signal: AbortSignal.timeout(40_000),
          },
        );
        if (!res.ok) {
          last = `Google antwortet mit ${res.status}`;
          await res.body?.cancel();
          continue;
        }
        const answer = groundingSchema.parse(await res.json()).candidates[0]!;
        const notes = (answer.content?.parts ?? [])
          .map((p) => p.text ?? '')
          .join('')
          .trim();
        const chunks = answer.groundingMetadata?.groundingChunks ?? [];
        // Ohne echte Suche wären die Quellen ausgedacht
        if (!notes || !chunks.length) {
          last = 'Die Suche hat nichts geliefert';
          continue;
        }
        return { notes, sources: chunks.flatMap((c) => (c.web ? [`${c.web.title ?? ''} ${c.web.uri}`.trim()] : [])) };
      } catch (err) {
        last = err instanceof Error ? err.message : 'Suche fehlgeschlagen';
      }
    }
    throw new Error(`Themensuche: ${last}`);
  }
}

/** Behält nur vollständige Themen, deren Bon rechnerisch aufgeht und die neu sind */
export function usableTopics(raw: unknown[], known: string[], year: number): Topic[] {
  const taken = new Set(known.map((k) => k.toLowerCase()));
  return raw.flatMap((item) => {
    const parsed = topicSchema.safeParse(item);
    if (!parsed.success) return [];
    // Ein Ergebnis darf nie von der KI selbst kommen
    const topic = { ...parsed.data, facts: parsed.data.facts.map((f) => ({ ...f, check: null, checkedOn: null })) };
    try {
      buildReceipt(topic);
    } catch {
      return [];
    }
    if (new Set(topic.facts.map((f) => f.id)).size !== topic.facts.length) return [];
    if (topic.facts.some((f) => !isPublicUrl(f.url) || f.year < year - MAX_AGE_YEARS || f.year > year + 1)) return [];
    if (taken.has(topic.title.toLowerCase())) return [];
    taken.add(topic.title.toLowerCase());
    return [topic];
  });
}
