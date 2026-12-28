import type { Language, Unit } from './topic.ts';

const DE = [
  ...['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'],
  ...['dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'],
];
const DE_TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
const EN = [
  ...['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'],
  ...['thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'],
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** Ganze Zahl von 0 bis 9999 in Worten, wie man sie vor einem Hauptwort spricht („ein“, nicht „eins“) */
export function integerWords(n: number, lang: Language): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) throw new Error(`Zahl außerhalb des Bereichs: ${n}`);
  const [small, tens] = lang === 'de' ? [DE, DE_TENS] : [EN, EN_TENS];
  if (n < 20) return small[n]!;
  if (n < 100) {
    const one = n % 10;
    if (lang === 'de') return `${one ? `${small[one]}und` : ''}${tens[Math.floor(n / 10)]}`;
    return `${tens[Math.floor(n / 10)]}${one ? `-${small[one]}` : ''}`;
  }
  const [size, word] =
    n < 1000 ? [100, lang === 'de' ? 'hundert' : ' hundred'] : [1000, lang === 'de' ? 'tausend' : ' thousand'];
  const rest = n % size;
  const head = `${integerWords(Math.floor(n / size), lang)}${word}`;
  if (!rest) return head;
  return lang === 'de'
    ? head + integerWords(rest, lang)
    : `${head}${rest < 100 ? ' and ' : ' '}${integerWords(rest, lang)}`;
}

/** Zahl mit höchstens zwei Nachkommastellen, die Stellen einzeln gesprochen */
export function decimalWords(n: number, lang: Language): string {
  const [whole, digits] = Math.abs(n)
    .toFixed(2)
    .replace(/\.?0+$/, '')
    .split('.');
  const minus = n < 0 ? 'minus ' : '';
  const one = lang === 'de' && whole === '1' ? 'eins' : integerWords(Number(whole), lang);
  if (!digits) return minus + (lang === 'de' && whole === '1' ? 'ein' : one);
  const spoken = [...digits]
    .map((d) => (lang === 'de' && d === '1' ? 'eins' : integerWords(Number(d), lang)))
    .join(' ');
  return `${minus}${one} ${lang === 'de' ? 'Komma' : 'point'} ${spoken}`;
}

const MONEY = {
  eur: { sign: '€', de: ['Euro', 'Euro', 'Cent', 'Cent'], en: ['euro', 'euros', 'cent', 'cents'] },
  usd: { sign: '$', de: ['Dollar', 'Dollar', 'Cent', 'Cent'], en: ['dollar', 'dollars', 'cent', 'cents'] },
  gbp: { sign: '£', de: ['Pfund', 'Pfund', 'Penny', 'Pence'], en: ['pound', 'pounds', 'penny', 'pence'] },
} as const;

/** Vor- und Nachsilbe einer Zahl im Bild */
export function affixes(unit: Unit, lang: Language): { before: string; after: string } {
  if (unit === 'percent') return { before: '', after: lang === 'de' ? ' %' : '%' };
  const { sign } = MONEY[unit];
  return lang === 'de' ? { before: '', after: ` ${sign}` } : { before: sign, after: '' };
}

/** Betrag in Ziffern, zum Beispiel „1,81 €“ oder „18 Cent“ */
export function written(amount: number, unit: Unit, lang: Language): string {
  if (unit !== 'percent' && Math.abs(amount) < 1) {
    const cents = Math.round(Math.abs(amount) * 100);
    return `${amount < 0 ? '−' : ''}${cents} ${MONEY[unit][lang][cents === 1 ? 2 : 3]}`;
  }
  const digits = unit === 'percent' || Number.isInteger(amount) ? `${Math.abs(amount)}` : Math.abs(amount).toFixed(2);
  const { before, after } = affixes(unit, lang);
  return `${amount < 0 ? '−' : ''}${before}${lang === 'de' ? digits.replace('.', ',') : digits}${after}`;
}

/** Derselbe Betrag, so wie ihn die Stimme spricht */
export function spoken(amount: number, unit: Unit, lang: Language): string {
  if (unit === 'percent') return `${decimalWords(amount, lang)} ${lang === 'de' ? 'Prozent' : 'percent'}`;
  const cents = Math.round(Math.abs(amount) * 100);
  const [big, small] = [Math.floor(cents / 100), cents % 100];
  const names = MONEY[unit][lang];
  const minus = amount < 0 ? 'minus ' : '';
  if (!big) return `${minus}${integerWords(small, lang)} ${names[small === 1 ? 2 : 3]}`;
  const head = `${minus}${integerWords(big, lang)} ${names[big === 1 ? 0 : 1]}`;
  if (!small) return head;
  return lang === 'de'
    ? `${head} ${small === 1 ? 'eins' : integerWords(small, lang)}`
    : `${head} ${integerWords(small, lang)}`;
}

const WORDS: Record<Language, RegExp> = {
  // „ein“ ist fast immer ein Artikel; „acht“ steckt in „Achtung“, deshalb nur als ganzes Wort
  de: /(?<!\p{L})(?:null|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|\p{L}*(?:zehn|zwanzig|(?:drei|vier|fünf|sech|sieb|acht|neun)(?:zig|ßig)|hundert|tausend)|million(?:en)?|milliarden?|prozent|dutzend)(?!\p{L})/iu,
  en: /\b(?:zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty(?:-\w+)?|hundreds?|thousands?|millions?|billions?|percent|dozens?)\b/iu,
};
/** Findet Zahlen, die jemand von Hand geschrieben hat, statt sie aus den Quellen einzusetzen */
export const looseNumber = (text: string, lang: Language): string | null =>
  text.match(/\d+/)?.[0] ?? text.match(WORDS[lang])?.[0] ?? null;

const SHARES: { words: Record<Language, RegExp>; from: number; to: number }[] = [
  { words: { de: /hälfte|zur hälfte/i, en: /\bhalf\b/i }, from: 0.44, to: 0.56 },
  { words: { de: /drittel/i, en: /\bthirds?\b/i }, from: 0.3, to: 0.37 },
  { words: { de: /viertel/i, en: /\bquarters?\b/i }, from: 0.22, to: 0.28 },
  {
    words: { de: /doppelt|dreifach|halb so|\bfünftel|zehntel/i, en: /\b(?:double|twice|triple|fifths?|tenths?)\b/i },
    from: 2,
    to: 2,
  },
];
/** Anteile in Worten müssen zu einer Zahl des Themas passen; `shares` sind Anteile am Preis von 0 bis 1 */
export function wrongShare(text: string, lang: Language, shares: number[]): string | null {
  for (const s of SHARES) {
    const word = text.match(s.words[lang])?.[0];
    if (word && !shares.some((x) => x >= s.from && x <= s.to)) return word;
  }
  return null;
}
