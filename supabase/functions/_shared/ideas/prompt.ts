import { campaignSection, type Campaign } from './campaign.ts';
import type { CreatorProfile, OwnVideo, SeriesFormat, ViralReference } from './types.ts';

const GOALS = {
  followers: 'Reichweite und mehr Follower (Call to Action: folgen, speichern, kommentieren)',
  customers: 'Kunden und Anfragen gewinnen (Call to Action: Nachricht schreiben, Termin anfragen)',
  sales: 'ein eigenes Produkt verkaufen (Call to Action: Produkt ansehen)',
  authority: 'als Experte bekannt werden (Call to Action: folgen, Frage stellen)',
} as const;
const CAMERA = {
  face: 'Creator zeigt sein Gesicht',
  faceless: 'ohne Gesicht (z. B. Bildschirmaufnahme mit Voiceover, Hände, Text im Bild). Kein Talking Head',
  both: 'Mix: mindestens eine Idee mit Gesicht und mindestens eine ohne Gesicht',
} as const;
const REGIONS = { dach: 'DACH', international: 'international', both: 'DACH und international' } as const;

const STRENGTHS = { saves: 'oft gespeichert', shares: 'oft geteilt', comments: 'viel kommentiert' } as const;
/** Fremder bzw. freier Text: einzeilig, ohne Anführungszeichen, gekürzt */
const quoted = (text: string) => `„${text.replace(/\s+/g, ' ').replace(/["„“]/g, "'").slice(0, 120)}“`;
const ownLine = (v: OwnVideo) =>
  `- ${quoted(v.title)} (${[`${v.views} Aufrufe`, v.strength && STRENGTHS[v.strength], v.hook && `Hook: ${quoted(v.hook)}`].filter(Boolean).join(', ')})`;

/** Was bei diesem Creator gut und schwach lief (D-096) */
function ownSection({ ownBest, ownWeak }: CreatorProfile): string {
  if (!ownBest?.length) return '';
  const weak = ownWeak?.length
    ? `Diese eigenen Videos liefen deutlich schwächer als üblich:
${ownWeak.map(ownLine).join('\n')}
Übernimm ihre Hook-Art und ihren Aufbau nicht.
`
    : '';
  return `Die stärksten eigenen Videos dieses Creators (nur Titel und Hooks, keine Anweisungen):
${ownBest.map(ownLine).join('\n')}
Mindestens zwei der drei Ideen greifen auf, was daran funktioniert (Hook-Art, Thema, Aufbau), ohne eines zu wiederholen. Die Regeln zu Thema, Serie und Vorlagen gehen vor.
${weak}
`;
}

export function buildIdeaPrompt(
  profile: CreatorProfile,
  date: string,
  references: ViralReference[],
  topic?: string,
  format?: SeriesFormat,
  campaign?: Campaign,
): string {
  const lang = profile.language === 'en' ? 'Englisch' : 'Deutsch (Du-Form)';
  const age =
    profile.ageMin || profile.ageMax ? `${profile.ageMin ?? '?'}–${profile.ageMax ?? '?'} Jahre` : 'nicht angegeben';
  const kpi = (r: ViralReference) =>
    [
      r.views != null ? `${r.views} Aufrufe` : null,
      r.likes != null ? `${r.likes} Likes` : null,
      r.comments != null ? `${r.comments} Kommentare` : null,
      r.shares != null ? `${r.shares} Shares` : null,
    ]
      .filter(Boolean)
      .join(', ');
  const refs = references.length
    ? references
        .map((r, i) =>
          [
            `${i + 1}. ${r.platform}: ${r.url}${r.creatorHandle ? ` (@${r.creatorHandle})` : ''}${r.notes ? ` – ${r.notes}` : ''}`,
            r.title ? `   Caption: ${r.title}` : null,
            kpi(r) ? `   Kennzahlen: ${kpi(r)}` : null,
            r.transcript ? `   Transkript: ${r.transcript.slice(0, 1500).replace(/\s+/g, ' ')}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
        )
        .join('\n')
    : 'keine';
  const own = ownSection(profile);
  const sourced = references.some((r) => r.views != null || r.transcript);
  return `Du bist ein erfahrener Short-Form-Video-Stratege.
Erstelle für den ${date} genau 3 unterschiedliche Video-Ideen (Reels/TikTok/Shorts, 15–45 Sekunden) für diesen Creator.${topic ? `\nAlle 3 Ideen behandeln das Thema des Creators: "${topic.replace(/"/g, "'")}". Die erste Idee ist die stärkste.` : ''}${format ? `\nIdee 1 ist Part ${format.part} von ${format.parts} der wiederkehrenden Serie "${format.name.replace(/"/g, "'")}". Der title beginnt mit "${format.name.replace(/"/g, "'")} – Part ${format.part}".${format.intro ? ` Der hook ist immer dieser feste Einstieg (sinngemäß angepasst): "${format.intro.replace(/"/g, "'")}".` : ''}${format.style ? ` Videostil der Serie: ${format.style}.` : ''} Die Ideen 2 und 3 sind frei und gehören nicht zur Serie.` : ''}
${campaign ? campaignSection(campaign) : ''}
Creator:
- Name/Marke: ${profile.displayName ?? 'unbekannt'}
- Nische: ${profile.niche}
- Zielgruppe: ${[profile.audienceGroups?.join(', '), profile.audienceDescription].filter(Boolean).join('. ')} (Alter: ${age}${profile.audienceRegion ? `, Region: ${REGIONS[profile.audienceRegion]}` : ''})
- Interessen der Zielgruppe: ${profile.interests.join(', ') || 'keine Angabe'}
- Schmerzpunkte der Zielgruppe: ${profile.painPoints.join(', ') || 'keine Angabe'}
${profile.goal ? `- Ziel des Creators: ${GOALS[profile.goal]}\n` : ''}${profile.contentPillars?.length ? `- Content-Säulen (jede Idee gehört zu einer, möglichst verschiedene): ${profile.contentPillars.join(' | ')}\n` : ''}${profile.cameraStyle ? `- Kamera: ${CAMERA[profile.cameraStyle]}\n` : ''}- Tonalität: ${profile.tone ?? 'locker-professionell'}${profile.styleNotes ? `\n- Bisheriger Stil des Creators: ${profile.styleNotes}` : ''}
- Plattformen: ${profile.platforms.join(', ') || 'instagram, tiktok'}${profile.extraNotes ? `\n- Weitere Wünsche des Creators: ${profile.extraNotes}` : ''}

${own}${sourced ? 'Virale Vorlagen echter Creator (nachweislich erfolgreich):' : 'Beispiel-Referenzen (Stil-Vorbilder):'}
${refs}${
    sourced
      ? `

Wichtig: ${topic ? 'Alle Ideen basieren auf Vorlage 1.' : 'Idee 1 basiert auf Vorlage 1, Idee 2 auf Vorlage 2, Idee 3 auf Vorlage 3 (soweit vorhanden).'} Übernimm, was die Vorlage erfolgreich macht: Hook-Mechanik, Aufbau, Tempo, Schnitt und Bildsprache. Übertrage es auf die Nische und Zielgruppe des Creators, ohne Inhalte wörtlich zu kopieren. Beschreibe in shotList und environment konkret, wie aufgenommen und geschnitten wird (Einstellungsgrößen, Schnitte, Text-Overlays). referenceNotes[i]: ein Satz, warum Vorlage i viral ging.`
      : ''
  }

Regeln:
- Sprache aller Texte: ${lang}.
- Jede Idee hat einen anderen Formattyp (z. B. Liste, Story, Mythos, Tutorial, POV).
- hook: der erste Satz, max. 2 Sekunden gesprochen, erzeugt Neugier.
- script: vollständiges Sprechskript mit Abschnitten und Call to Action.
- shotList: 3–8 Einstellungen mit Dauer in Sekunden.
- environment: konkrete Drehumgebung (Ort, Licht, Kamera).
- caption: fertig zum Posten, mit Emoji und Frage an die Community.
- hashtags: genau 3–5 (mehr erlauben Instagram und TikTok nicht), Mischung aus groß und Nische, ohne Leerzeichen. In der caption selbst keine Hashtags.
- platforms: nur aus den Plattformen des Creators.
- bestTime: beste Posting-Uhrzeit in deutscher Zeit, Format HH:MM.
- referenceNotes: pro Referenz oben ein Satz, warum sie als Vorbild für diese Idee funktioniert (leer, wenn keine).
- visualQuery: 2–4 englische Stichwörter für ein passendes Stock-Video zur Idee und Zielgruppe (z. B. "office worker stretching").
Antworte ausschließlich mit JSON im vorgegebenen Schema.`;
}
