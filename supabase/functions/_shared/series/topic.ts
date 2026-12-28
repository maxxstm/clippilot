import { z } from 'zod';

/** Zeichnungen, die die Engine kennt (dort `MOTIVE`). „paket“ passt immer. */
export const MOTIFS = [
  'popcorn',
  'eis',
  'kaffee',
  'buch',
  'shirt',
  'gluehbirne',
  'flugzeug',
  'brille',
  'wein',
  'bier',
  'brot',
  'paket',
] as const;
export const UNITS = ['percent', 'eur', 'usd', 'gbp'] as const;
export type Unit = (typeof UNITS)[number];
export type Language = 'de' | 'en';
export const LANGUAGES: Language[] = ['de', 'en'];

const both = (max: number) => z.object({ de: z.string().min(1).max(max), en: z.string().min(1).max(max) });

export const factSchema = z.object({
  id: z.string().regex(/^[a-z]{2,20}$/),
  /** total = Preis, part = geht ab, result = bleibt übrig, extra = nur zum Erzählen */
  role: z.enum(['total', 'part', 'result', 'extra']),
  amount: z.number(),
  unit: z.enum(UNITS),
  /** Kurz genug für ein Schild im Bild und den Bon */
  label: both(24),
  claim: z.string().min(1).max(400),
  /** So steht die Zahl in der Quelle, danach wird dort gesucht */
  value: z.string().min(1).max(60),
  /** ISO-Kürzel, WW = weltweit */
  country: z.string().regex(/^[A-Z]{2}$/),
  year: z.number().int().min(2000).max(2100),
  source: z.string().min(2).max(60),
  url: z.url({ protocol: /^https$/ }),
  checkedOn: z.iso.date().nullish(),
  /** Ergebnis des Nachlesens: gefunden, nicht maschinell lesbar oder dort nicht vorhanden */
  check: z.enum(['found', 'unreadable', 'missing']).nullish(),
});
export type Fact = z.infer<typeof factSchema>;

export const briefSchema = z.object({
  motif: z.enum(MOTIFS),
  question: both(90),
  /** Name des Postens, der sich aus dem Rest ergibt */
  restLabel: both(24).default({ de: 'Alles andere', en: 'Everything else' }),
});

export const topicSchema = z.object({
  title: z.string().min(1).max(200),
  brief: briefSchema,
  facts: z.array(factSchema).min(3).max(12),
});
export type Topic = z.infer<typeof topicSchema>;

export type Receipt = {
  unit: Unit;
  /** Beträge stehen als ganze Zahlen in der kleinsten Einheit; geteilt durch `divider` sind sie lesbar */
  divider: 1 | 10 | 100;
  total: number;
  lines: { fact: Fact | null; amount: number }[];
  result: number;
};

const byRole = (facts: Fact[], role: Fact['role']) => facts.filter((f) => f.role === role);
export const totalOf = (t: Topic) => byRole(t.facts, 'total')[0]!;
export const resultOf = (t: Topic) => byRole(t.facts, 'result')[0]!;

export const toUnits = (amount: number, divider: number) => Math.round(amount * divider);

/** Rechnet den Bon aus den Zahlen des Themas. Was keine eigene Zahl hat, steht ehrlich als Rest darauf. */
export function buildReceipt(topic: Topic): Receipt {
  const [total, ...moreTotals] = byRole(topic.facts, 'total');
  const [result, ...moreResults] = byRole(topic.facts, 'result');
  const parts = byRole(topic.facts, 'part').sort((a, b) => b.amount - a.amount);
  if (!total || !result || moreTotals.length || moreResults.length)
    throw new Error('Das Thema braucht genau einen Preis und genau ein Ergebnis');
  if (parts.length < 2 || parts.length > 7) throw new Error('Der Bon braucht zwei bis sieben Posten');
  const onReceipt = [total, result, ...parts];
  if (onReceipt.some((f) => f.unit !== total.unit))
    throw new Error('Alle Zahlen auf dem Bon brauchen dieselbe Einheit');
  if (total.unit === 'percent' && total.amount !== 100) throw new Error('In Prozent ist das Ganze immer 100');
  const divider = total.unit !== 'percent' ? 100 : onReceipt.every((f) => Number.isInteger(f.amount)) ? 1 : 10;
  for (const f of onReceipt)
    if (Math.abs(toUnits(f.amount, divider) - f.amount * divider) > 1e-6)
      throw new Error(`${f.label.de} hat zu viele Nachkommastellen`);
  if (total.amount <= 0 || parts.some((p) => p.amount <= 0))
    throw new Error('Preis und Posten müssen größer als null sein');
  const lines: Receipt['lines'] = parts.map((fact) => ({ fact, amount: toUnits(fact.amount, divider) }));
  const units = toUnits(total.amount, divider);
  const left = toUnits(result.amount, divider);
  const rest = units - left - lines.reduce((n, l) => n + l.amount, 0);
  if (rest < 0) throw new Error('Die Posten sind zusammen größer als der Preis');
  if (rest > units * 0.5) throw new Error('Mehr als die Hälfte des Preises ist nicht belegt');
  if (rest > 0) lines.push({ fact: null, amount: rest });
  return { unit: total.unit, divider, total: units, lines, result: left };
}
