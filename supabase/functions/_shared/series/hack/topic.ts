/**
 * Vorlage „AI-Hack des Tages“: Ein Thema ist ein Alltagsproblem mit einem Prompt zum Abschreiben. Es liegt in
 * series_topics.brief, das Ergebnis der Probe in series_topics.facts.
 */
import { z } from 'zod';

import { LANGUAGES, type Language } from '../topic.ts';

export const HACK_TEMPLATE = 'ai_hack';

/** Keine eckigen Klammern: Die Stimme liest sie als Regieanweisung */
const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^[\]{}<>]*$/);

export const hackTextSchema = z
  .object({
    /** Steht groß im ersten Bild */
    headline: line(8, 56),
    /** So klagt jemand, der das Problem hat */
    problem: line(12, 110),
    prompt: line(40, 230),
    /** Worauf es im Prompt ankommt, wörtlich daraus */
    marked: line(8, 80),
    /** Erfundenes Beispiel, mit dem der Prompt ausprobiert wird */
    example: line(40, 900),
    /** Name des Anhangs im Bild */
    attachment: line(3, 40),
    doubt: line(6, 60),
    why: line(20, 130),
    /** Ehrliche Einschränkung, steht unter der Antwort */
    note: line(10, 70),
  })
  .refine((t) => t.prompt.includes(t.marked), 'marked steht nicht im Prompt');
export type HackText = z.infer<typeof hackTextSchema>;

export const hackTopicSchema = z.object({
  title: z.string().trim().min(3).max(60),
  brief: z.object({ de: hackTextSchema, en: hackTextSchema }),
});
export type HackTopic = z.infer<typeof hackTopicSchema>;

const answer = z.object({
  /** Kurzfassung der echten Antwort für das Bild */
  lines: z.array(line(4, 62)).min(2).max(4),
  /** Derselbe Befund in einem gesprochenen Satz */
  spoken: line(20, 140),
});
export type HackAnswer = z.infer<typeof answer>;

/** Die Probe als einziger Eintrag in facts: So gilt für die Freigabe dieselbe Regel wie bei Quellen */
export const hackProofSchema = z.object({
  id: z.literal('probe'),
  check: z.enum(['found', 'missing']),
  checkedOn: z.iso.date(),
  answer: z.object({ de: answer, en: answer }).nullable(),
  /** Warum die Probe nicht bestanden ist */
  problem: z.string().max(300).nullish(),
});
export type HackProof = z.infer<typeof hackProofSchema>;

const BANNED: Record<Language, RegExp> = {
  de: /chat ?gpt|gemini|copilot|claude|openai|google|microsoft|diagnos|medikament|aktie|krypto|anlageberat|hausarbeit abgeben|ohne dass .{0,20}(merkt|erkennt)|fälsch/i,
  en: /chat ?gpt|gemini|copilot|claude|openai|google|microsoft|diagnos|medication|stock tip|crypto|investment advice|without .{0,20}(noticing|detect)|forge|fake /i,
};

/** Behält nur vollständige, neue Themen ohne Marken und ohne heikle Gebiete */
export function usableHackTopics(raw: unknown[], known: string[]): HackTopic[] {
  const taken = new Set(known.map((k) => k.toLowerCase()));
  return raw.flatMap((item) => {
    const parsed = hackTopicSchema.safeParse(item);
    if (!parsed.success) return [];
    const topic = parsed.data;
    for (const lang of LANGUAGES) {
      const t = topic.brief[lang];
      // Das Beispiel darf heikle Wörter enthalten (zum Beispiel ein Brief von einer Bank), der Rest nicht
      if (BANNED[lang].test([t.headline, t.problem, t.prompt, t.why, t.doubt].join(' '))) return [];
    }
    if (taken.has(topic.title.toLowerCase())) return [];
    taken.add(topic.title.toLowerCase());
    return [topic];
  });
}
