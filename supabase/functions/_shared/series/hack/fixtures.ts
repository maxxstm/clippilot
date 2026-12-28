import type { HackProof, HackTopic } from './topic.ts';

export const hackTopic: HackTopic = {
  title: 'Behördenbrief verstehen',
  brief: {
    de: {
      headline: 'Du verstehst diesen Brief nicht?',
      problem: 'Dieser Brief macht mich fertig. Was wollen die von mir?',
      prompt:
        'Erklär mir diesen Brief in einfachen Worten. Was muss ich tun, bis wann, und was passiert, wenn ich nichts tue?',
      marked: 'was passiert, wenn ich nichts tue',
      example:
        'Stadt Musterhausen, Bürgeramt. Sehr geehrte Frau Beispiel, ausweislich unserer Unterlagen ist Ihr Bewohnerparkausweis mit Ablauf des 31.03. ungültig. Sofern eine Verlängerung begehrt wird, ist der Antrag bis spätestens 15.03. unter Vorlage der Fahrzeugpapiere einzureichen. Die Gebühr beträgt 30,70 Euro. Bei verspätetem Eingang kann eine nahtlose Ausstellung nicht gewährleistet werden.',
      attachment: 'Foto vom Brief',
      doubt: 'Und das reicht wirklich?',
      why: 'Die letzte Frage bringt die Folgen ans Licht, die im Amtsdeutsch ganz hinten stehen.',
      note: 'Fristen immer im Original prüfen.',
    },
    en: {
      headline: 'Can’t make sense of this letter?',
      problem: 'This letter is killing me. What do they even want from me?',
      prompt: 'Explain this letter in plain words. What do I have to do, by when, and what happens if I do nothing?',
      marked: 'what happens if I do nothing',
      example:
        'City of Sampleton, Residents Office. Dear Ms Example, our records indicate that your resident parking permit will cease to be valid upon expiry of 31 March. Should a renewal be sought, the application must be submitted no later than 15 March together with the vehicle documents. A fee of 36 dollars applies. Uninterrupted issue cannot be guaranteed for late submissions.',
      attachment: 'Photo of the letter',
      doubt: 'And that’s really enough?',
      why: 'That last question digs out the consequences, which officials like to hide at the end.',
      note: 'Always check deadlines in the original.',
    },
  },
};

export const hackProof: HackProof = {
  id: 'probe',
  check: 'found',
  checkedOn: '2026-12-28',
  answer: {
    de: {
      lines: [
        'Dein Parkausweis läuft am 31.03. ab',
        'Antrag mit Fahrzeugpapieren bis 15.03.',
        'Kostet 30,70 Euro',
        'Zu spät: Du stehst evtl. ohne Ausweis da',
      ],
      spoken: 'Antrag bis fünfzehnten März, sonst stehst du vielleicht ohne Parkausweis da.',
    },
    en: {
      lines: [
        'Your parking permit ends on 31 March',
        'Apply with car documents by 15 March',
        'It costs 36 dollars',
        'Too late: you may be left without one',
      ],
      spoken: 'Apply by March fifteenth, or you might end up without a permit.',
    },
  },
};
