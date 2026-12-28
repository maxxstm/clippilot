import { ideaBatchSchema, type CreatorProfile, type GeneratedIdea, type IdeaGenerator } from './types.ts';

/** Deterministische Zahl aus einem String (gleicher Tag + Nutzer → gleiche Auswahl). */
export function seededIndex(seed: string, modulo: number): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % modulo;
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 30);
}

/** Kürzt lange Profil-Texte (seit D-053 bis 4000 Zeichen) auf einen Satzteil, der in Titel und Skript passt. */
export function short(text: string, max: number): string {
  const first =
    text
      .trim()
      .split(/[.!?](?:\s|$)|\n/)[0]
      ?.trim() ?? '';
  if (first.length <= max) return first;
  const cut = first.slice(0, max + 1);
  const space = cut.lastIndexOf(' ');
  return cut.slice(0, space > 0 ? space : max).replace(/[\s,;:–-]+$/, '');
}

type Template = (
  p: Ctx,
) => Omit<GeneratedIdea, 'platforms' | 'referenceNotes' | 'hashtags' | 'visualQuery'> & { tags: string[] };
type Ctx = { niche: string; audience: string; pain: string; interest: string };

const TEMPLATES: Template[] = [
  ({ niche, pain, audience }) => ({
    title: `3 Fehler, die bei ${niche} fast jeder macht`,
    hook: `Fehler Nummer 2 kostet dich am meisten – und ${pain} ist kein Zufall.`,
    script: `Hook: „Fehler Nummer 2 kostet dich am meisten.“\n\nFehler 1: Kurz zeigen, was viele falsch machen, und warum es nicht funktioniert.\nFehler 2: Den größten Fehler erklären – direkter Bezug zu „${pain}“.\nFehler 3: Schnell zeigen und die bessere Alternative nennen.\n\nAbschluss: „Speicher dir das Video, damit du es beim nächsten Mal parat hast.“ Zielgruppe: ${audience}.`,
    shotList: [
      { shot: 'Hook', description: 'Nahaufnahme, direkt in die Kamera, drei Finger zeigen.', durationSeconds: 3 },
      { shot: 'Fehler 1', description: 'Kurze Demo des Fehlers, Text-Overlay „Fehler 1“.', durationSeconds: 6 },
      {
        shot: 'Fehler 2',
        description: 'Erklärung mit B-Roll, Text-Overlay „Der teuerste Fehler“.',
        durationSeconds: 8,
      },
      { shot: 'Fehler 3 + Lösung', description: 'Split: falsch vs. richtig.', durationSeconds: 7 },
      { shot: 'Call to Action', description: 'Zeigefinger auf Speichern-Symbol.', durationSeconds: 3 },
    ],
    environment: 'Helle Umgebung mit Tageslicht von vorne, ruhiger Hintergrund, Handy auf Augenhöhe im Hochformat.',
    caption: `Welchen dieser Fehler hast du auch schon gemacht? 👇 Schreib die Nummer in die Kommentare.`,
    bestTime: '18:30',
    tags: ['fehler', 'tipps'],
  }),
  ({ niche, interest, audience }) => ({
    title: `So würde ich heute mit ${niche} starten`,
    hook: `Wenn ich nochmal bei null anfangen müsste, würde ich genau das tun.`,
    script: `Hook: „Wenn ich nochmal bei null anfangen müsste …“\n\nSchritt 1: Der einfachste erste Schritt, den jeder heute machen kann.\nSchritt 2: Was du in Woche 1 bewusst ignorieren solltest.\nSchritt 3: Wie ${interest} dir den Einstieg leichter macht.\n\nAbschluss: „Folge mir für Teil 2.“ Für: ${audience}.`,
    shotList: [
      { shot: 'Hook', description: 'Walk-and-talk, Kamera in der Hand.', durationSeconds: 3 },
      { shot: 'Schritt 1', description: 'Zeigen statt erzählen, Overlay „Schritt 1“.', durationSeconds: 7 },
      { shot: 'Schritt 2', description: 'Kopfschütteln + Overlay „Ignorieren“.', durationSeconds: 6 },
      { shot: 'Schritt 3', description: 'B-Roll passend zu ' + interest + '.', durationSeconds: 7 },
      { shot: 'Teaser Teil 2', description: 'Cliffhanger-Satz, abrupter Schnitt.', durationSeconds: 3 },
    ],
    environment: 'Draußen oder im Flur in Bewegung, Mikrofon am Kragen, Gegenlicht vermeiden.',
    caption: `Teil 1 von meinem Neustart-Plan. Soll Teil 2 kommen? Dann schreib „JA“ 🚀`,
    bestTime: '07:30',
    tags: ['anfaenger', 'start'],
  }),
  ({ niche, pain }) => ({
    title: `Mythos oder Wahrheit? ${niche}-Edition`,
    hook: `Das hast du garantiert schon gehört – aber stimmt es wirklich?`,
    script: `Hook: „Das hast du garantiert schon gehört …“\n\nMythos 1 nennen, Daumen hoch oder runter, kurze Begründung.\nMythos 2: Bezug auf „${pain}“ – hier liegt das echte Problem.\nMythos 3: Überraschende Auflösung.\n\nAbschluss: „Welchen Mythos soll ich als Nächstes checken?“`,
    shotList: [
      { shot: 'Hook', description: 'Skeptischer Blick, Text-Overlay „Mythos?“.', durationSeconds: 3 },
      { shot: 'Mythos 1', description: 'Green-Screen oder Text-Overlay mit Aussage.', durationSeconds: 6 },
      { shot: 'Mythos 2', description: 'Erklärung, Schnitt im Takt.', durationSeconds: 8 },
      { shot: 'Mythos 3', description: 'Auflösung mit Überraschungsmoment.', durationSeconds: 6 },
    ],
    environment: 'Sitzend am Schreibtisch, Ringlicht oder Fenster seitlich, aufgeräumter Hintergrund.',
    caption: `Hättest du das gedacht? 🤔 Schick das an jemanden, der Mythos 2 noch glaubt.`,
    bestTime: '12:15',
    tags: ['mythos', 'fakten'],
  }),
  ({ niche, audience, pain }) => ({
    title: `Ein Tag, ${niche} und ${pain}: so löse ich es`,
    hook: `POV: Du hast keine Zeit – so bekommst du es trotzdem hin.`,
    script: `Hook: „POV: Du hast keine Zeit …“\n\nMorgens: Die 2-Minuten-Routine zeigen.\nMittags: Der Trick, der am meisten Zeit spart.\nAbends: Ergebnis und ehrliches Fazit.\n\nAbschluss: „Speichern, wenn du es morgen ausprobierst.“ Für: ${audience}.`,
    shotList: [
      { shot: 'Hook', description: 'POV-Perspektive, Text-Overlay.', durationSeconds: 3 },
      { shot: 'Morgens', description: 'Zeitraffer + Uhr im Bild.', durationSeconds: 6 },
      { shot: 'Mittags', description: 'Nahaufnahme des Tricks.', durationSeconds: 7 },
      { shot: 'Abends', description: 'Ruhiger Shot, Fazit in die Kamera.', durationSeconds: 6 },
    ],
    environment: 'Mehrere echte Orte im Alltag (Küche, Büro, Couch), natürliches Licht, authentisch statt perfekt.',
    caption: `Realistisch statt perfekt. Wie sieht dein Alltag aus? 💬`,
    bestTime: '19:00',
    tags: ['alltag', 'routine'],
  }),
  ({ niche, interest }) => ({
    title: `Das beste Tool für ${niche}, das kaum jemand kennt`,
    hook: `Ich kann nicht glauben, dass mir das niemand früher gezeigt hat.`,
    script: `Hook: „Warum hat mir das niemand früher gezeigt?“\n\nProblem kurz zeigen.\nTool oder Methode vorstellen und in 10 Sekunden demonstrieren.\nBonus: Verbindung zu ${interest}.\n\nAbschluss: „Folgen für mehr solcher Abkürzungen.“`,
    shotList: [
      { shot: 'Hook', description: 'Überraschte Reaktion, Jump-Cut.', durationSeconds: 2 },
      { shot: 'Problem', description: 'Frustrierender Weg im Zeitraffer.', durationSeconds: 5 },
      { shot: 'Demo', description: 'Bildschirm- oder Nahaufnahme des Tools.', durationSeconds: 10 },
      { shot: 'Bonus', description: 'Schnelle B-Roll.', durationSeconds: 5 },
    ],
    environment: 'Schreibtisch mit Draufsicht-Stativ oder Bildschirmaufnahme, Gesicht klein im Eck.',
    caption: `Kanntest du das schon? Speicher es dir 📌`,
    bestTime: '17:00',
    tags: ['tool', 'hack'],
  }),
];

/**
 * Kostenloser Fallback ohne LLM: wählt pro Tag 3 Vorlagen und füllt sie mit dem Profil.
 * Wird genutzt, solange kein LLM-Key gesetzt ist oder wenn das LLM ungültige Daten liefert.
 */
export class DemoIdeaGenerator implements IdeaGenerator {
  readonly id = 'demo';

  generate({ profile, date, topic, format }: Parameters<IdeaGenerator['generate']>[0]): Promise<GeneratedIdea[]> {
    const ctx: Ctx = {
      // Eigenes Thema ersetzt die Nische in den Vorlagen
      niche: short(topic?.trim() || profile.niche, 60),
      audience: short(
        profile.audienceGroups?.length ? profile.audienceGroups.join(', ') : profile.audienceDescription,
        160,
      ),
      pain: short(profile.painPoints[0] ?? '', 80) || 'wenig Zeit',
      interest: short(profile.interests[0] ?? profile.niche, 60),
    };
    const start = seededIndex(`${date}:${topic ?? profile.niche}`, TEMPLATES.length);
    const platforms = (profile.platforms.length ? profile.platforms : ['instagram', 'tiktok']).slice(0, 3);
    const nicheTag = slug(short(profile.niche, 60)) || 'content';
    const ideas = [0, 1, 2].map((i) => {
      const t = (TEMPLATES[(start + i) % TEMPLATES.length] as Template)(ctx);
      const { tags, ...rest } = t;
      return {
        ...rest,
        hashtags: [nicheTag, ...tags, 'reels', 'tipps'].slice(0, 5),
        platforms,
        referenceNotes: [],
        // leer → die Pipeline sucht ein Bild zur Nische (D-050)
        visualQuery: '',
      };
    });
    const first = ideas[0];
    if (format && first) {
      // Idee 1 = nächster Part des Formats: fester Titel und Einstieg
      first.title = `${format.name} – Part ${format.part}`.slice(0, 200);
      if (format.intro.trim().length >= 3) first.hook = format.intro.trim().slice(0, 300);
      if (format.style.trim())
        first.environment = `${first.environment} Stil der Serie: ${format.style.trim()}`.slice(0, 600);
    }
    return Promise.resolve(ideaBatchSchema.parse({ ideas }).ideas);
  }
}
