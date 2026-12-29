import { z } from 'zod';

import { askGemini, GEMINI_MODEL, type GeminiOptions } from '../gemini.ts';
import { affixes, looseNumber, spoken, written, wrongShare } from './numbers.ts';
import {
  buildReceipt,
  LANGUAGES,
  resultOf,
  toUnits,
  totalOf,
  type Fact,
  type Language,
  type Receipt,
  type Topic,
} from './topic.ts';

/** Szenen, aus denen das Skript besteht. Die Engine macht daraus die Einstellungen. */
export const SCENES = {
  frage: {
    by: 'narrator',
    facts: 0,
    text: 'Das Produkt riesengroß, die Münze winzig davor. Nur für die erste Zeile, die Preisfrage.',
  },
  treffer: { by: 'coin', facts: 0, text: 'Ein kleines Exemplar des Produkts fällt der Münze auf den Kopf.' },
  preisschild: {
    by: 'narrator',
    facts: 0,
    text: 'Ein Preisschild mit dem Preis fällt herunter und schrumpft. Nur, wenn der Preis ein Geldbetrag ist.',
  },
  kasse: { by: 'coin', facts: 0, text: 'Münzen marschieren über eine Rampe in eine Kasse, die am Ende rülpst.' },
  teilung: {
    by: 'narrator',
    facts: 1,
    text: 'Der Weg gabelt sich, viele kleine Münzen biegen zu dem Posten aus facts ab. Für den größten Posten.',
  },
  tor: {
    by: 'narrator',
    facts: 1,
    text: 'Münzen marschieren in ein Haus mit dem Namen des Postens, das Tor knallt zu.',
  },
  abschied: { by: 'coin', facts: 0, text: 'Die Münze winkt den anderen mit einem Taschentuch hinterher.' },
  steuer: {
    by: 'narrator',
    facts: 1,
    text: 'Ein Beamter mit müden Augen stempelt Münzen weg. Nur für Steuern und Abgaben.',
  },
  stempel: { by: 'coin', facts: 0, text: 'Der Münze wird ein Stempel auf die Stirn gedrückt. Nur direkt nach steuer.' },
  kosten: {
    by: 'narrator',
    facts: 3,
    text: 'Rechnungen fallen von oben, die Münze weicht aus. Für zwei oder drei Posten auf einmal.',
  },
  band: {
    by: 'narrator',
    facts: 3,
    text: 'Münzen auf dem Fließband, Greifarme holen sich ihren Teil. Für zwei oder drei Posten auf einmal.',
  },
  waage: {
    by: 'narrator',
    facts: 2,
    text: 'Zwei Beträge auf einer Waage, der größere zuerst. Für einen krassen Unterschied.',
  },
  lupe: { by: 'narrator', facts: 1, text: 'Ein winziger Betrag, den man nur mit der Lupe sieht.' },
  sturz: { by: 'coin', facts: 0, text: 'Die Münze fällt durch ein Loch ins Dunkle, zwischen Rechnungen hindurch.' },
  gesicht: { by: 'coin', facts: 0, text: 'Großaufnahme der Münze.' },
  wende: {
    by: 'narrator',
    facts: 0,
    text: 'Kurze Stille, dann regnet es Produkte. Genau einmal, für den Satz, den man weiterschickt.',
  },
  jubel: { by: 'coin', facts: 0, text: 'Die Münze surft auf einem Berg aus Produkten. Nur direkt nach wende.' },
  bon: { by: 'any', facts: 0, text: 'Der Kassenbon läuft aus dem Drucker. Für die letzten Zeilen.' },
} as const;
export type Scene = keyof typeof SCENES;
const SCENE_NAMES = Object.keys(SCENES) as [Scene, ...Scene[]];
const STATIONS: Scene[] = ['teilung', 'tor', 'steuer', 'kosten', 'band', 'waage', 'lupe'];

const wording = z.object({ text: z.string().min(1).max(220), highlight: z.string().max(40) });
const lineSchema = z.object({
  speaker: z.enum(['narrator', 'coin']),
  scene: z.enum(SCENE_NAMES),
  // Manche Modelle schreiben die Kennung mit Klammern wie im Text
  facts: z.array(z.string().transform((x) => x.replace(/[{}~]/g, ''))).max(3),
  de: wording,
  en: wording,
});
const packaging = z.object({
  title: z.string().min(3).max(60),
  headline: z.array(z.string().min(1).max(30)).min(1).max(2),
  caption: z.string().min(10).max(300),
  stamp: z.string().min(2).max(14),
});
export const draftSchema = z.object({
  lines: z.array(lineSchema).min(10).max(18),
  de: packaging,
  en: packaging,
});
export type Draft = z.infer<typeof draftSchema>;

const str = { type: 'string' };
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
});
const list = (items: unknown, limits: object = {}) => ({ type: 'array', items, ...limits });
const packagingJson = object({
  title: str,
  headline: list(str, { minItems: 1, maxItems: 2 }),
  caption: str,
  stamp: str,
});
export const draftJsonSchema = object({
  lines: list(
    object({
      speaker: { type: 'string', enum: ['narrator', 'coin'] },
      scene: { type: 'string', enum: SCENE_NAMES },
      facts: list(str),
      de: object({ text: str, highlight: str }),
      en: object({ text: str, highlight: str }),
    }),
    { minItems: 10, maxItems: 18 },
  ),
  de: packagingJson,
  en: packagingJson,
});

/** Mit der Voreinstellung dauert ein Skript länger, als die Function laufen darf (29.12.2026, über 125 Sekunden) */
export const QUICK = { thinkingLevel: 'low' };

const CLOSING: Record<Language, string> = {
  de: 'Was sollen wir als Nächstes zerlegen?',
  en: 'What should we take apart next?',
};
/** Gesprochene Zeichen: Folge 001 hat gut 700 und dauert 43 Sekunden, erlaubt sind 30 bis 50 */
const LENGTH = { min: 560, max: 760 };
const MAX_LINE = { narrator: 120, coin: 75 };

const TOKEN = /\{([a-z]+)(~?)\}/g;
/** Setzt die Zahlen aus den Quellen ein: `{id}` genau, `{id~}` gerundet mit „rund“ davor */
export function fill(text: string, topic: Topic, lang: Language, form: typeof spoken): string {
  return text
    .replace(TOKEN, (_, id: string, about: string) => {
      const f = topic.facts.find((x) => x.id === id);
      if (!f) throw new Error(`Unbekannte Zahl {${id}}`);
      if (!about) return form(f.amount, f.unit, lang);
      const rounded = Math.round(f.amount);
      // Was gerundet null wäre oder schon glatt ist, bleibt genau
      if (!rounded || rounded === f.amount) return form(f.amount, f.unit, lang);
      return `${lang === 'de' ? 'rund' : 'about'} ${form(rounded, f.unit, lang)}`;
    })
    .replace(/\b(rund|about|around|etwa|fast|almost|nearly) (rund|about) /gi, '$1 ')
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
    .replace(/([.!?] )(\p{Ll})/gu, (_, end: string, c: string) => end + c.toUpperCase());
}
const direction = (text: string) => text.match(/\[[^\]]*\]/g) ?? [];
const silent = (text: string) =>
  text
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Woran man im Text erkennt, dass das Land genannt ist */
const PLACES: Record<string, Record<Language, RegExp>> = {
  DE: { de: /deutsch/i, en: /german/i },
  AT: { de: /österreich/i, en: /austria/i },
  CH: { de: /schweiz/i, en: /swiss|switzerland/i },
  GB: { de: /britisch|großbritannien|england|briten/i, en: /\b(?:uk|u\.k\.|britain|british|england)\b/i },
  US: { de: /\busa\b|amerika/i, en: /\b(?:us|u\.s\.|usa|america|american)\b/i },
};
function namesCountry(text: string, country: string, lang: Language): boolean {
  const known = PLACES[country]?.[lang];
  if (known) return known.test(text);
  const name = new Intl.DisplayNames([lang], { type: 'region' }).of(country) ?? country;
  return text.toLowerCase().includes(name.toLowerCase().slice(0, Math.max(4, name.length - 2)));
}

/** Folge der Einstellungen einer Regie, zum Vergleich mit der vorigen Folge */
export function sequenceOf(direction: unknown): string {
  const d = direction as { bilder?: { typ: string }[][]; einstellungen?: { typ: string }[] } | null;
  return (d?.bilder?.flat() ?? d?.einstellungen ?? []).map((x) => x.typ).join(',');
}

/** Prüft einen Entwurf gegen alle Regeln, die sich ohne Ton prüfen lassen. Leer = in Ordnung. */
export function reviewDraft(draft: Draft, topic: Topic, lastDirection: unknown = null): string[] {
  const issues: string[] = [];
  const { lines } = draft;
  const total = totalOf(topic);
  const receipt = buildReceipt(topic);
  const small = receipt.result / receipt.total < 0.15;
  const at = (i: number) => `Zeile ${i + 1}`;

  const scenes = lines.map((l) => l.scene);
  if (scenes[0] !== 'frage' || scenes.indexOf('frage', 1) > 0) issues.push('Nur die erste Zeile hat die Szene frage.');
  if (lines[1]?.speaker !== 'coin')
    issues.push('Zeile 2 muss die Münze sprechen, damit sie in den ersten vier Sekunden zu hören ist.');
  const turn = scenes.indexOf('wende');
  if (turn < 0 || scenes.indexOf('wende', turn + 1) > 0) issues.push('Die Szene wende muss genau einmal vorkommen.');
  else if (turn < lines.length * 0.5) issues.push('Die Wendung kommt zu früh, sie gehört hinter die drei Stationen.');
  const stations = scenes.filter((s) => STATIONS.includes(s));
  if (stations.length < 3) issues.push(`Es braucht mindestens drei Stationen aus ${STATIONS.join(', ')}.`);
  const firstBon = scenes.indexOf('bon');
  if (firstBon < 0 || lines.length - firstBon < 2 || scenes.slice(firstBon).some((s) => s !== 'bon'))
    issues.push('Die letzten zwei bis vier Zeilen haben alle die Szene bon, davor keine.');
  if (firstBon >= 0 && lines.length - firstBon > 4) issues.push('Höchstens vier Zeilen dürfen die Szene bon haben.');
  if (lines.at(-1)?.speaker !== 'coin') issues.push('Die letzte Zeile spricht die Münze.');
  const coins = lines.filter((l) => l.speaker === 'coin').length;
  if (coins < 6 || coins > 8) issues.push(`Die Münze braucht sechs bis acht Einwürfe, es sind ${coins}.`);

  lines.forEach((l, i) => {
    const rule = SCENES[l.scene];
    if (rule.by !== 'any' && rule.by !== l.speaker)
      issues.push(`${at(i)}: In ${l.scene} spricht ${rule.by === 'coin' ? 'die Münze' : 'der Erzähler'}.`);
    if (i && lines[i - 1]!.speaker === 'coin' && l.speaker === 'coin')
      issues.push(`${at(i)}: Die Münze spricht zweimal hintereinander.`);
    if (l.scene !== 'gesicht' && l.scene !== 'bon' && scenes.indexOf(l.scene) < i)
      issues.push(`${at(i)}: Die Szene ${l.scene} gab es schon.`);
    if (l.scene === 'stempel' && scenes[i - 1] !== 'steuer') issues.push(`${at(i)}: stempel nur direkt nach steuer.`);
    if (l.scene === 'jubel' && scenes[i - 1] !== 'wende') issues.push(`${at(i)}: jubel nur direkt nach wende.`);
    if (l.scene === 'sturz' && !small) issues.push(`${at(i)}: sturz passt nur, wenn fast nichts übrig bleibt.`);
    if ((l.scene === 'preisschild' || l.scene === 'kasse') && total.unit === 'percent')
      issues.push(`${at(i)}: ${l.scene} braucht einen Preis in Geld.`);

    const known = l.facts.filter((id) => topic.facts.some((f) => f.id === id));
    if (known.length !== l.facts.length) issues.push(`${at(i)}: facts enthält unbekannte Kennungen.`);
    const parts = known.filter((id) => topic.facts.find((f) => f.id === id)?.role !== 'extra');
    if (rule.facts === 3 ? parts.length < 2 : parts.length < rule.facts)
      issues.push(
        `${at(i)}: ${l.scene} braucht ${rule.facts === 3 ? 'zwei oder drei' : rule.facts} Kennungen in facts, keine vom Typ extra.`,
      );

    const tokens = LANGUAGES.map((lang) => [...l[lang].text.matchAll(TOKEN)].map((m) => m[1]!));
    if (tokens[0]!.toSorted().join() !== tokens[1]!.toSorted().join())
      issues.push(`${at(i)}: Deutsch und Englisch müssen dieselben Zahlen nennen.`);
    for (const id of new Set(tokens.flat()))
      if (!l.facts.includes(id)) issues.push(`${at(i)}: {${id}} fehlt in facts.`);

    for (const lang of LANGUAGES) {
      const raw = l[lang].text;
      const plain = silent(raw).replace(TOKEN, '');
      if (/[{}]/.test(plain)) issues.push(`${at(i)} (${lang}): Ungültiger Platzhalter.`);
      const loose = looseNumber(plain, lang);
      if (loose)
        issues.push(
          `${at(i)} (${lang}): „${loose}“ ist eine freie Zahl. Zahlen nur als Platzhalter, sonst umformulieren.`,
        );
      const share = wrongShare(plain, lang, sharesOf(topic));
      if (share) issues.push(`${at(i)} (${lang}): „${share}“ passt zu keiner Zahl des Themas.`);
      if (silent(raw).length > MAX_LINE[l.speaker])
        issues.push(`${at(i)} (${lang}): Zu lang, höchstens ${MAX_LINE[l.speaker]} Zeichen.`);
      if (l.speaker === 'narrator' && direction(raw).length)
        issues.push(`${at(i)} (${lang}): Regieangaben nur bei der Münze.`);
    }
  });
  if (issues.some((x) => x.includes('unbekannte') || x.includes('Ungültiger'))) return issues;
  if (
    lines.some((l) =>
      LANGUAGES.some((lang) => [...l[lang].text.matchAll(TOKEN)].some((m) => !topic.facts.some((f) => f.id === m[1]))),
    )
  )
    return [...issues, 'Es kommen Platzhalter vor, die es im Thema nicht gibt.'];

  for (const lang of LANGUAGES) {
    const all = lines.map((l) => silent(fill(l[lang].text, topic, lang, spoken))).join(' ');
    if (all.length < LENGTH.min || all.length > LENGTH.max)
      issues.push(`${lang}: Zusammen ${all.length} gesprochene Zeichen, erlaubt sind ${LENGTH.min} bis ${LENGTH.max}.`);
    if (lines.reduce((n, l) => n + direction(l[lang].text).length, 0) > 2)
      issues.push(`${lang}: Höchstens zwei Regieangaben.`);
    const narrated = lines
      .filter((l) => l.speaker === 'narrator')
      .map((l) => l[lang].text)
      .join(' ');
    for (const country of new Set(topic.facts.map((f) => f.country)))
      if (country !== 'WW' && !(lang === 'de' && country === 'DE') && !namesCountry(narrated, country, lang))
        issues.push(`${lang}: Der Erzähler muss sagen, dass die Zahlen aus ${country} stammen.`);
    const p = draft[lang];
    for (const text of [p.title, p.caption, p.stamp, ...p.headline]) {
      if (/[{}[\]]/.test(text)) issues.push(`${lang}: Keine Platzhalter in Titel, Überschrift und Caption.`);
      const loose = looseNumber(text, lang) ?? wrongShare(text, lang, sharesOf(topic));
      if (loose) issues.push(`${lang}: „${loose}“ in Titel, Überschrift oder Caption: dort ohne Zahlen.`);
    }
  }
  if (!issues.length && sequenceOf(buildDirection(draft, topic, receipt)) === sequenceOf(lastDirection))
    issues.push(
      'Die Abfolge der Szenen ist dieselbe wie in der letzten Folge. Nimm andere Stationen oder eine andere Reihenfolge.',
    );
  return issues;
}

/** Anteile am Preis, mit denen „Hälfte“ oder „Drittel“ belegt sein können */
function sharesOf(topic: Topic): number[] {
  const total = totalOf(topic);
  return topic.facts.flatMap((f) =>
    f.unit === 'percent' ? [f.amount / 100] : f.unit === total.unit ? [f.amount / total.amount] : [],
  );
}

type Picture = { typ: string; werte: Record<string, unknown> };
const pad = (n: number) => String(n).padStart(3, '0');
const withClosing = (draft: Draft) => {
  const closing = { speaker: 'narrator' as const, scene: 'bon' as const, facts: [] };
  const line = {
    ...closing,
    de: { text: CLOSING.de, highlight: 'Nächstes' },
    en: { text: CLOSING.en, highlight: 'next?' },
  };
  return draft.lines.toSpliced(-1, 0, line);
};

function buildDirection(draft: Draft, topic: Topic, receipt: Receipt) {
  const total = totalOf(topic);
  const units = (f: Fact) => Math.abs(toUnits(f.amount, receipt.divider));
  const small = receipt.result / receipt.total < 0.15;
  const pictures = (l: Draft['lines'][number]): Picture[] => {
    const facts = l.facts.map((id) => topic.facts.find((f) => f.id === id)!).filter((f) => f.role !== 'extra');
    const one = facts[0]!;
    const p = (typ: string, werte: Record<string, unknown> = {}): Picture => ({ typ, werte });
    switch (l.scene) {
      case 'frage':
        return [p('riese')];
      case 'treffer':
        return [p('treffer')];
      case 'preisschild':
        return [p('schrumpfen', { name: total.id, preis: 'preis' })];
      case 'kasse':
        return [p('einwurf', { anzeige: 'preis', anzahl: 11 })];
      case 'teilung': {
        // Zweitgrößter Posten in der Mitte, alles Übrige rechts; zusammen ergibt es genau den Preis
        const second = receipt.lines.find((x) => x.fact && x.fact.id !== one.id)!;
        return [
          p('gabelung', {
            links: one.id,
            mitte: second.fact!.id,
            rechts: 'uebrig',
            wertLinks: units(one),
            wertMitte: second.amount,
            wertRechts: receipt.total - units(one) - second.amount,
          }),
          p('tor', { name: one.id, wert: units(one) }),
        ];
      }
      case 'tor':
        return [p('tor', { name: one.id, wert: units(one) })];
      case 'abschied':
        return [p('abschied')];
      case 'steuer':
        return [p('amt', { name: one.id, wert: units(one) })];
      case 'stempel':
        return [p('stempel', { text: 'stempel' })];
      case 'kosten':
      case 'band':
        return [
          p(l.scene === 'band' ? 'band' : 'rechnungen', { zettel: facts.map((f) => `${f.id}_schild`) }),
          ...(small ? [p('stapel', { von: receipt.total, bis: receipt.result })] : []),
        ];
      case 'waage': {
        const [a, b] = facts.toSorted((x, y) => units(y) - units(x));
        return [p('waage', { links: a!.id, rechts: b!.id, wertLinks: units(a!), wertRechts: units(b!) })];
      }
      case 'lupe':
        return [p('lupe', { name: one.id, wert: units(one) })];
      case 'sturz':
        return [p('sturz')];
      case 'gesicht':
        return [p('gesicht', { von: 'neugierig', miene: 'empoert' })];
      case 'wende':
        return [p('regen', { stille: 0.5 })];
      case 'jubel':
        return [p('surfen')];
      case 'bon':
        return [p('bon')];
    }
  };
  const lines = withClosing(draft);
  const first = lines.findIndex((l) => l.scene === 'bon');
  const turn = lines.findIndex((l) => l.scene === 'wende');
  return {
    motiv: topic.brief.motif,
    // Vor der Wendung wird es kurz still, davon lebt sie
    pausen: { [turn]: 0.7 },
    bilder: lines.map((l, i) => (i > first ? [] : pictures(l))),
    sprachen: Object.fromEntries(
      LANGUAGES.map((lang) => {
        const { before, after } = affixes(receipt.unit, lang);
        return [
          lang,
          {
            titel: draft[lang].headline,
            betont: lines.map((l) => highlightOf(l[lang], topic, lang)),
            untertitel: {},
            texte: {
              ...Object.fromEntries(
                topic.facts.flatMap((f) => [
                  [f.id, f.label[lang]],
                  [`${f.id}_schild`, f.label[lang].toUpperCase()],
                ]),
              ),
              uebrig: lang === 'de' ? 'Rest' : 'The rest',
              preis: written(total.amount, total.unit, lang),
              stempel: draft[lang].stamp.toUpperCase(),
            },
            davor: before,
            einheit: after,
          },
        ];
      }),
    ),
  };
}

/** Gelb hinterlegt ist die Zahl, sonst das vorgeschlagene Wort, sonst das längste */
function highlightOf({ text, highlight }: { text: string; highlight: string }, topic: Topic, lang: Language): string {
  const shown = silent(fill(text, topic, lang, written));
  const token = [...text.matchAll(TOKEN)][0];
  const number = token ? topic.facts.find((f) => f.id === token[1]) : undefined;
  if (number) {
    const value = [number.amount, Math.round(number.amount)]
      .map((n) => written(n, number.unit, lang))
      .find((v) => shown.includes(v));
    // Die Engine darf den Untertitel an Leerzeichen teilen, deshalb genügt die Zahl selbst
    if (value) return value.split(' ')[0]!;
  }
  const words = shown.split(' ');
  return (
    words.find(
      (w) => w.toLowerCase().includes(highlight.trim().split(' ')[0]!.toLowerCase()) && highlight.trim().length > 1,
    ) ?? words.toSorted((a, b) => b.length - a.length)[0]!
  );
}

const BON: Record<Language, { title: string; number: string; source: string; units: Record<Receipt['unit'], string> }> =
  {
    de: {
      title: 'DER KASSENBON',
      number: 'NR.',
      source: 'Quelle',
      units: { percent: 'ALLES IN PROZENT', eur: 'ALLES IN EURO', usd: 'ALLES IN DOLLAR', gbp: 'ALLES IN PFUND' },
    },
    en: {
      title: 'THE RECEIPT',
      number: 'NO.',
      source: 'Source',
      units: { percent: 'ALL IN PERCENT', eur: 'ALL IN EUROS', usd: 'ALL IN DOLLARS', gbp: 'ALL IN POUNDS' },
    },
  };

/** Ein Eintrag je Seite, so wie die App die Quellen einer Folge anzeigt */
function sourcesByPage(facts: Fact[]) {
  const pages = new Map<string, Fact[]>();
  for (const f of facts) pages.set(f.url, [...(pages.get(f.url) ?? []), f]);
  return Object.fromEntries(
    [...pages.values()].map((list) => {
      const [first] = list as [Fact];
      return [
        first.id,
        {
          titel: `${first.source} (${first.year})`,
          url: first.url,
          land: first.country,
          hinweis: list
            .map((f) => f.claim)
            .join('. ')
            .replace(/\.\./g, '.'),
          abgerufen: first.checkedOn ?? undefined,
        },
      ];
    }),
  );
}

export type BuiltEpisode = { title: string; script: Record<string, unknown>; direction: Record<string, unknown> };

/** Macht aus einem geprüften Entwurf Skript und Regie für die Engine */
export function buildEpisode(draft: Draft, topic: Topic, number: number): BuiltEpisode {
  const receipt = buildReceipt(topic);
  const lines = withClosing(draft);
  const result = resultOf(topic);
  const version = (lang: Language) => {
    const text = BON[lang];
    const main = result.role === 'result' ? result : totalOf(topic);
    const place =
      main.country === 'WW' ? '' : `, ${new Intl.DisplayNames([lang], { type: 'region' }).of(main.country)}`;
    const sources = [...new Set(topic.facts.map((f) => `${f.source} (${f.year})`))].join(', ');
    return {
      zeilen: lines.map((l) => ({
        sprecher: l.speaker === 'coin' ? 'muenze' : 'erzaehler',
        text: fill(l[lang].text, topic, lang, spoken),
        untertitel: silent(fill(l[lang].text, topic, lang, written)),
        szene: l.scene,
        ...(l.facts.length ? { fakten: l.facts } : {}),
      })),
      bon: {
        titel: text.title,
        untertitel: `${text.number} ${pad(number)} / ${text.units[receipt.unit]}`,
        teiler: receipt.divider,
        start: { text: totalOf(topic).label[lang].toUpperCase(), wert: receipt.total },
        zeilen: receipt.lines.map((l) => ({
          text: (l.fact?.label ?? topic.brief.restLabel)[lang].toUpperCase(),
          wert: -l.amount,
        })),
        ergebnis: { text: result.label[lang].toUpperCase(), wert: receipt.result },
        quelle_im_bild: `${text.source}: ${main.source} (${main.year})${place}`,
      },
      caption: `${draft[lang].caption}\n\n${CLOSING[lang]}\n\n${lang === 'de' ? 'Quellen' : 'Sources'}: ${sources}`,
    };
  };
  return {
    title: draft.de.title,
    script: {
      schema: 1,
      nummer: number,
      thema: topic.title,
      quellen: sourcesByPage(topic.facts),
      fassungen: { de: version('de'), en: version('en') },
    },
    direction: buildDirection(draft, topic, receipt),
  };
}

export function buildPrompt(topic: Topic, lastDirection: unknown): string {
  const receipt = buildReceipt(topic);
  const fact = (f: Fact) =>
    `- {${f.id}} = ${written(f.amount, f.unit, 'de')} | ${f.role} | ${f.label.de} / ${f.label.en} | ${f.claim} (${f.country}, ${f.year})`;
  const last = sequenceOf(lastDirection);
  // Ohne Preis in Geld gibt es diese Szenen nicht; stehen sie in der Liste, nimmt die KI sie trotzdem
  const money = topic.facts.find((f) => f.role === 'total')?.unit !== 'percent';
  const scenes = SCENE_NAMES.filter((s) => money || (s !== 'preisschild' && s !== 'kasse'));
  return `Du schreibst eine Folge der gezeichneten Reel-Serie „Follow the Money“. Eine kleine Münze läuft durch eine gezeichnete Welt und findet heraus, wohin das Geld verschwindet. Jede Folge zerlegt einen Preis und endet mit einem Kassenbon.

THEMA: ${topic.title}
Preisfrage: ${topic.brief.question.de} / ${topic.brief.question.en}

GEPRÜFTE ZAHLEN (nur diese gibt es):
${topic.facts.map(fact).join('\n')}
Auf dem Bon stehen: ${receipt.lines.map((l) => l.fact?.label.de ?? `${topic.brief.restLabel.de} (Rest)`).join(', ')}. Übrig bleibt: ${resultOf(topic).label.de}.

FIGUREN
- narrator: Nur zu hören. Ruhig, trocken, freundlich, wie jemand, der einem Freund etwas Verblüffendes erzählt.
- coin: Die Münze. Neugierig, vorlaut, ein bisschen empört, nie zynisch. Sie ist selbst Geld und nimmt alles persönlich. Sie widerspricht, staunt oder zieht den falschen Schluss. Sie wiederholt nie nur, was der Erzähler gesagt hat.
Beide sprechen miteinander, kurze Sätze, gesprochene Sprache. Der Witz kommt aus der Münze.

ABLAUF
1. Zeile 1 (narrator, frage): die Preisfrage, höchstens 60 Zeichen.
2. Zeile 2 (coin): kurzer Einwurf. Dann eine überraschende Antwort, die eine neue Frage öffnet.
3. Drei Stationen: Jede zeigt, wohin ein Teil des Geldes geht, und endet offen.
4. wende: der eine Satz, den man weiterschickt.
5. bon: die letzten zwei bis vier Zeilen, zuletzt die Münze mit einer frechen Antwort auf die Frage „Was sollen wir als Nächstes zerlegen?“. Diese Frage fügen wir direkt vor der letzten Zeile selbst ein, schreib sie nicht.

SZENEN (scene, wer spricht, was man sieht)
${scenes.map((s) => `- ${s} (${SCENES[s].by}): ${SCENES[s].text}`).join('\n')}
Jede Szene höchstens einmal, nur gesicht und bon öfter. facts nennt die Kennungen der Zahlen, um die es in der Zeile geht, ohne Klammern.${last ? `\nDie letzte Folge hatte diese Abfolge, nimm eine andere: ${last}` : ''}

ZAHLEN
- Schreib jede Zahl als Platzhalter, zum Beispiel {${topic.facts[0]!.id}}. Wir setzen sie mit Einheit ein („${written(topic.facts[0]!.amount, topic.facts[0]!.unit, 'de')}“), also kein „Prozent“ oder „Euro“ dahinter. {${topic.facts[0]!.id}~} rundet und setzt „rund“ davor; schreib dann selbst kein „rund“ oder „etwa“.
- Keine anderen Zahlen, weder als Ziffer noch als Wort, auch nicht „zwei“, „hundert“ oder „Prozent“. „Hälfte“, „Drittel“ oder „Viertel“ nur, wenn es zu einer Zahl oben passt.
- Sag nichts, was die Zahlen nicht hergeben. Keine Vermutungen über Gründe oder Absichten.
- Der Erzähler sagt, aus welchem Land die Zahlen stammen (auf Deutsch nur, wenn es nicht Deutschland ist; WW heißt weltweit). Schätzungen, Beispielrechnungen und einzelne Betriebe nennt er auch so.

REGELN
- 12 bis 15 Zeilen, die Münze 6 bis 8 davon und nie zweimal hintereinander. Je Sprache zusammen 580 bis 700 Zeichen.
- narrator höchstens 110 Zeichen je Zeile, coin höchstens 65 und meist unter zehn Wörtern.
- Deutsch in Du-Form. Englisch wird neu formuliert, nicht übersetzt, damit die Witze funktionieren; dieselben Platzhalter in derselben Zeile.
- Höchstens zwei Regieangaben wie [gasps], nur bei der Münze.
- Kein Rat zu Geldanlage, Gesundheit, Recht oder Politik. Keine Firmen und Marken, keine echten Personen, niemandem etwas vorwerfen.
- highlight: das wichtigste Wort der Zeile, genau wie im Text.
- title: kurzer Name der Folge, höchstens 60 Zeichen. headline: die Preisfrage in ein oder zwei kurzen Zeilen fürs erste Bild, je höchstens 30 Zeichen. caption: ein bis zwei Sätze mit der Wendung und einem Emoji, höchstens 300 Zeichen. stamp: ein Wort für den Stempel mit höchstens 14 Zeichen, zum Beispiel BESTEUERT / TAXED. Überall dort keine Zahlen.`;
}

const reviewSchema = z.object({ problems: z.array(z.string().max(400)).max(12) });

type Ask = Pick<GeminiOptions<unknown>, 'fetchImpl' | 'sleep' | 'fallbacks' | 'hedgeMs'> & {
  apiKey: string;
  model?: string;
  now?: () => number;
};

/** Zweite Durchsicht: Behauptet das Skript etwas, das die Zahlen nicht hergeben? */
async function factCheck(episode: BuiltEpisode, topic: Topic, ask: Ask, budgetMs: number): Promise<string[]> {
  const versions = episode.script.fassungen as Record<
    Language,
    { zeilen: { sprecher: string; untertitel: string }[]; caption: string }
  >;
  const text = LANGUAGES.map(
    (l) =>
      `${l.toUpperCase()}\n${versions[l].zeilen.map((z) => `${z.sprecher}: ${z.untertitel}`).join('\n')}\nCaption: ${versions[l].caption}`,
  ).join('\n\n');
  const { value } = await askGemini({
    ...ask,
    model: ask.model ?? GEMINI_MODEL,
    budgetMs,
    request: {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Du prüfst das Skript eines kurzen Erklärvideos gegen seine Belege. Melde in problems nur echte Fehler:
- eine Sachbehauptung des Erzählers, die von den Belegen nicht gedeckt ist oder ihnen widerspricht
- eine Zahl, die etwas anderem zugeordnet wird als im Beleg
- ein Vorwurf gegen eine Firma oder Person, oder ein Rat zu Geldanlage, Gesundheit, Recht oder Politik
- ein Satz, der auf Deutsch oder Englisch grammatisch falsch oder unverständlich ist
Übertreibungen und Witze der Münze sind erlaubt, solange sie keine falsche Tatsache als wahr stehen lassen. Rundungen sind erlaubt. Ist alles in Ordnung, ist problems leer.

BELEGE
${topic.facts.map((f) => `- ${f.label.de}: ${written(f.amount, f.unit, 'de')}. ${f.claim} (${f.source}, ${f.country}, ${f.year})`).join('\n')}

SKRIPT
${text}`,
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: object({ problems: list(str) }),
        thinkingConfig: QUICK,
      },
    },
    parse: (json) => reviewSchema.parse(json),
  });
  return value.problems;
}

/** Ein Skript, das alle Regeln erfüllt, oder ein Fehler. Einen Ersatztext gibt es bewusst nicht. */
export interface ScriptWriter {
  write(input: { topic: Topic; number: number; lastDirection?: unknown }): Promise<BuiltEpisode>;
}

const ROUNDS = 4;
export class GeminiScriptWriter implements ScriptWriter {
  constructor(
    private readonly ask: Ask,
    private readonly budgetMs = 125_000,
  ) {}

  async write({ topic, number, lastDirection = null }: Parameters<ScriptWriter['write']>[0]): Promise<BuiltEpisode> {
    const now = this.ask.now ?? Date.now;
    const deadline = now() + this.budgetMs;
    const turns: { role: 'user' | 'model'; parts: { text: string }[] }[] = [
      { role: 'user', parts: [{ text: buildPrompt(topic, lastDirection) }] },
    ];
    let issues: string[] = [];
    // Ein Skript braucht mehrere Aufrufe: früh die Ersatzmodelle mitfragen und bei dem bleiben, das geantwortet hat.
    // Sonst wartet jede Runde neu auf ein überlastetes Hauptmodell (29.12.2026, Zeitlimit).
    const ask: typeof this.ask = { ...this.ask, hedgeMs: this.ask.hedgeMs ?? 8000 };
    for (let round = 0; round < ROUNDS && deadline - now() > 15_000; round++) {
      const { value: draft, model } = await askGemini({
        ...ask,
        budgetMs: deadline - now(),
        request: {
          contents: turns,
          generationConfig: {
            temperature: round ? 0.6 : 0.9,
            responseMimeType: 'application/json',
            responseJsonSchema: draftJsonSchema,
            thinkingConfig: QUICK,
          },
        },
        // Die Form prüfen wir erst danach, damit die KI zu lange Texte selbst kürzen kann
        parse: (json) => json,
      });
      ask.model = model;
      const shape = draftSchema.safeParse(draft);
      issues = shape.success
        ? reviewDraft(shape.data, topic, lastDirection)
        : shape.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      if (shape.success && !issues.length) {
        const episode = buildEpisode(shape.data, topic, number);
        issues = await factCheck(episode, topic, ask, Math.max(8000, deadline - now()));
        if (!issues.length) return episode;
      }
      turns.splice(
        1,
        turns.length,
        { role: 'model', parts: [{ text: JSON.stringify(draft) }] },
        {
          role: 'user',
          parts: [
            {
              text: `Überarbeite das Skript. Behalte, was gut ist, und behebe diese Punkte:\n${issues.map((x) => `- ${x}`).join('\n')}`,
            },
          ],
        },
      );
    }
    throw new Error(`Das Skript hat die Prüfung nicht bestanden: ${issues.slice(0, 3).join(' ')}`);
  }
}
