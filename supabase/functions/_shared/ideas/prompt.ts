import type { CreatorProfile, SeriesFormat, ViralReference } from './types.ts';

export function buildIdeaPrompt(
  profile: CreatorProfile,
  date: string,
  references: ViralReference[],
  topic?: string,
  format?: SeriesFormat,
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
  const sourced = references.some((r) => r.views != null || r.transcript);
  return `Du bist ein erfahrener Short-Form-Video-Stratege für den DACH-Markt.
Erstelle für den ${date} genau 3 unterschiedliche Video-Ideen (Reels/TikTok/Shorts, 15–45 Sekunden) für diesen Creator.${topic ? `\nAlle 3 Ideen behandeln das Thema des Creators: "${topic.replace(/"/g, "'")}". Die erste Idee ist die stärkste.` : ''}${format ? `\nIdee 1 ist Part ${format.part} von ${format.parts} der wiederkehrenden Serie "${format.name.replace(/"/g, "'")}". Der title beginnt mit "${format.name.replace(/"/g, "'")} – Part ${format.part}".${format.intro ? ` Der hook ist immer dieser feste Einstieg (sinngemäß angepasst): "${format.intro.replace(/"/g, "'")}".` : ''}${format.style ? ` Videostil der Serie: ${format.style}.` : ''} Die Ideen 2 und 3 sind frei und gehören nicht zur Serie.` : ''}

Creator:
- Name/Marke: ${profile.displayName ?? 'unbekannt'}
- Nische: ${profile.niche}
- Zielgruppe: ${profile.audienceDescription} (Alter: ${age})
- Interessen der Zielgruppe: ${profile.interests.join(', ') || 'keine Angabe'}
- Schmerzpunkte der Zielgruppe: ${profile.painPoints.join(', ') || 'keine Angabe'}
- Tonalität: ${profile.tone ?? 'locker-professionell'}${profile.styleNotes ? `\n- Bisheriger Stil des Creators: ${profile.styleNotes}` : ''}
- Plattformen: ${profile.platforms.join(', ') || 'instagram, tiktok'}

${sourced ? 'Virale Vorlagen echter Creator (nachweislich erfolgreich):' : 'Beispiel-Referenzen (Stil-Vorbilder):'}
${refs}${
    sourced
      ? `

Wichtig: Idee 1 basiert auf Vorlage 1, Idee 2 auf Vorlage 2, Idee 3 auf Vorlage 3 (soweit vorhanden). Übernimm, was die Vorlage erfolgreich macht: Hook-Mechanik, Aufbau, Tempo, Schnitt und Bildsprache. Übertrage es auf die Nische und Zielgruppe des Creators, ohne Inhalte wörtlich zu kopieren. Beschreibe in shotList und environment konkret, wie aufgenommen und geschnitten wird (Einstellungsgrößen, Schnitte, Text-Overlays). referenceNotes[i]: ein Satz, warum Vorlage i viral ging.`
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
- hashtags: 5–10, Mischung aus groß und Nische, ohne Leerzeichen.
- platforms: nur aus den Plattformen des Creators.
- bestTime: beste Posting-Uhrzeit in deutscher Zeit, Format HH:MM.
- referenceNotes: pro Referenz oben ein Satz, warum sie als Vorbild für diese Idee funktioniert (leer, wenn keine).
- visualQuery: 2–4 englische Stichwörter für ein passendes Stock-Video zur Idee und Zielgruppe (z. B. "office worker stretching").
Antworte ausschließlich mit JSON im vorgegebenen Schema.`;
}
