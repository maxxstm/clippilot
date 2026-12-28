/** Skript aus einem geprüften Thema. Keine zweite KI: Gesprochen wird genau das, was der Nutzer freigegeben hat. */
import type { BuiltEpisode } from '../script.ts';
import { LANGUAGES, type Language } from '../topic.ts';
import type { HackProof, HackTopic } from './topic.ts';

const FIXED: Record<
  Language,
  Record<'say' | 'trick' | 'save' | 'share' | 'saveCard' | 'shareChip' | 'note' | 'copy' | 'tags', string>
> = {
  de: {
    say: 'Schreib deiner KI genau das.',
    trick: 'Darauf kommt es an',
    save: 'Speicher dir den Prompt.',
    share: 'Und schick ihn an jemanden, der das braucht.',
    saveCard: 'Zum Speichern',
    shareChip: 'Schick das weiter',
    note: 'Beispiel.',
    copy: 'Prompt zum Kopieren:',
    tags: '#ki #aihack #alltagstipps',
  },
  en: {
    say: 'Tell your AI exactly this.',
    trick: 'This is the trick',
    save: 'Save this prompt.',
    share: 'And send it to someone who needs it.',
    saveCard: 'Save this one',
    shareChip: 'Send it to a friend',
    note: 'Example.',
    copy: 'Copy this prompt:',
    tags: '#ai #aihack #lifehacks',
  },
};

/** Die beiden Rollen heißen im Skript wie in den Stimmen der Vorlage */
type Role = 'frage' | 'erklaerer';
type Scene = 'hook' | 'prompt' | 'zweifel' | 'antwort' | 'trick' | 'speichern';
const line = (sprecher: Role, szene: Scene, text: string, untertitel = text) => ({ sprecher, szene, text, untertitel });
const sentence = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?…]$/.test(t) ? '' : '.'}`;

export function buildHackEpisode(topic: HackTopic, proof: HackProof, number: number): BuiltEpisode {
  if (proof.check !== 'found' || !proof.answer) throw new Error('Der Prompt ist nicht geprüft');
  const answers = proof.answer;
  const version = (lang: Language) => {
    const t = topic.brief[lang];
    const fixed = FIXED[lang];
    return {
      zeilen: [
        line('frage', 'hook', t.problem),
        line('erklaerer', 'prompt', fixed.say),
        // Steht währenddessen groß im Bild, deshalb ohne Untertitel
        line('erklaerer', 'prompt', sentence(t.marked), ''),
        line('frage', 'zweifel', t.doubt),
        line('erklaerer', 'antwort', answers[lang].spoken),
        line('erklaerer', 'trick', t.why),
        line('erklaerer', 'speichern', fixed.save),
        line('frage', 'speichern', fixed.share),
      ],
      bild: {
        serie: 'AI-HACK',
        headline: t.headline,
        prompt: t.prompt,
        markiert: t.marked,
        eingabe: t.attachment,
        antwort: answers[lang].lines,
        hinweis: `${fixed.note} ${t.note}`,
        trick: fixed.trick,
        speichern: fixed.saveCard,
        teilen: fixed.shareChip,
      },
      caption: `${sentence(t.headline)}\n\n${fixed.copy}\n${t.prompt}\n\n${t.note}\n\n${fixed.tags}`,
    };
  };
  return {
    title: topic.title,
    script: {
      schema: 1,
      format: 'ai_hack',
      nummer: number,
      thema: topic.title,
      fassungen: Object.fromEntries(LANGUAGES.map((l) => [l, version(l)])),
    },
    direction: { format: 'ai_hack' },
  };
}
