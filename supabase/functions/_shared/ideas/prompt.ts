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
  const refs = references.length
    ? references.map((r, i) => `${i + 1}. ${r.platform}: ${r.url}${r.notes ? ` – ${r.notes}` : ''}`).join('\n')
    : 'keine';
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

Beispiel-Referenzen (Stil-Vorbilder):
${refs}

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
Antworte ausschließlich mit JSON im vorgegebenen Schema.`;
}
