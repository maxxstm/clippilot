import type { Draft } from './script.ts';
import type { Fact, Topic } from './topic.ts';

const fact = (
  id: string,
  role: Fact['role'],
  amount: number,
  de: string,
  en: string,
  extra: Partial<Fact> = {},
): Fact => ({
  id,
  role,
  amount,
  unit: 'eur',
  label: { de, en },
  claim: `${de} laut Testquelle`,
  value: `${amount.toFixed(2).replace('.', ',')} Euro`,
  country: 'DE',
  year: 2025,
  source: 'Testquelle',
  url: 'https://example.org/paket',
  checkedOn: '2026-12-27',
  check: 'found',
  ...extra,
});

/** Erfundenes Thema nur für Tests */
export const topic: Topic = {
  title: 'Was kostet ein Testpaket?',
  brief: {
    motif: 'paket',
    question: { de: 'Was steckt im Testpaket?', en: 'What is in the test parcel?' },
    restLabel: { de: 'Alles andere', en: 'Everything else' },
  },
  facts: [
    fact('paket', 'total', 20, 'Ein Testpaket', 'One test parcel'),
    fact('lager', 'part', 9, 'Lager', 'Warehouse'),
    fact('fahrt', 'part', 5, 'Fahrt', 'Transport'),
    fact('karton', 'part', 2.5, 'Karton', 'Cardboard'),
    fact('bote', 'result', 0.8, 'Der Bote', 'The courier'),
  ],
};

const line = (
  speaker: 'narrator' | 'coin',
  scene: Draft['lines'][number]['scene'],
  facts: string[],
  de: string,
  en: string,
) => ({
  speaker,
  scene,
  facts,
  de: { text: de, highlight: '' },
  en: { text: en, highlight: '' },
});

/** Entwurf, der alle Regeln erfüllt. Jeder Test verändert ihn an einer Stelle. */
export const goodDraft = (): Draft => ({
  lines: [
    line(
      'narrator',
      'frage',
      [],
      'Wohin geht das Geld für dieses Testpaket?',
      'Where does the money for this parcel go?',
    ),
    line(
      'coin',
      'treffer',
      [],
      'Autsch! Pass doch auf, wohin du lieferst!',
      'Ouch! Watch where you deliver that thing!',
    ),
    line(
      'narrator',
      'preisschild',
      ['paket'],
      'Es kostet {paket}, das ist eine Beispielrechnung.',
      'It costs {paket}, a sample calculation from Germany.',
    ),
    line(
      'coin',
      'kasse',
      [],
      'Und das bekommt alles der nette Bote, oder?',
      'And the friendly courier gets all of us, right?',
    ),
    line(
      'narrator',
      'teilung',
      ['lager'],
      'Leider nein. Der größte Posten ist das Lager mit {lager}.',
      'Sadly no. The biggest slice is the warehouse: {lager}.',
    ),
    line(
      'coin',
      'abschied',
      [],
      'Macht es gut, ihr Lieben! Schreibt mir mal!',
      'Farewell, my dears! Do write to me sometime!',
    ),
    line(
      'narrator',
      'kosten',
      ['fahrt', 'karton'],
      'Danach wollen auch die Fahrt und der Karton bezahlt werden.',
      'After that, the transport and the cardboard want paying too.',
    ),
    line('coin', 'gesicht', [], 'Seit wann schickt ein Karton Rechnungen?', 'Since when does cardboard send invoices?'),
    line(
      'narrator',
      'lupe',
      ['bote'],
      'Und für den Boten bleiben am Ende {bote}.',
      'And the courier is left with {bote} in the end.',
    ),
    line(
      'coin',
      'sturz',
      [],
      '[gasps] Dafür trägt er mich die Treppe hoch?',
      '[gasps] He carries me upstairs for that?',
    ),
    line(
      'narrator',
      'wende',
      ['karton', 'bote'],
      'Die Pappe kostet also mehr als der Mensch, der sie dir bringt.',
      'So the box costs more than the person who brings it to you.',
    ),
    line('coin', 'jubel', [], 'Dann werde ich ab heute eben ein Karton!', 'Then from today on I am a box!'),
    line('narrator', 'bon', [], 'Du bist rund. Das wird schwierig.', 'You are round. That will be tricky.'),
    line('coin', 'bon', [], 'Deinen Kühlschrank! Der brummt so verdächtig.', 'Your fridge! It hums so suspiciously.'),
  ],
  de: {
    title: 'Das Testpaket',
    headline: ['Wohin geht', 'das Geld?'],
    caption: 'Die Pappe kostet mehr als der Bote. 📦',
    stamp: 'VERPACKT',
  },
  en: {
    title: 'The test parcel',
    headline: ['Where does', 'the money go?'],
    caption: 'The box costs more than the courier. 📦',
    stamp: 'BOXED',
  },
});
