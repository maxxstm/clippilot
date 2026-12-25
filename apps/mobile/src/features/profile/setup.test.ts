import { describe, expect, it } from 'vitest';

import { emptyProfileForm, splitList, validateProfile } from './schema';
import { fromImported, parseSetupText } from './setupImport';
import { selectedAges, toggleAge, toggleInList, topicOf } from './setupOptions';

/** Echter Setup-Text (10 Blöcke), wie er in einem Rutsch eingefügt wird. */
const SETUP_TEXT = `1. Nische
AI für Developer und Student-Founder. Ich zeige meine Journey als Student, der eigene Apps und Software mit AI baut.

2. Content-Säulen
1. Value: AI-Hacks, Tools, konkrete Use Cases und Workflows
2. Founder Journey: Building in Public, Zahlen, Fehlschläge

3. Zielgruppe
Developer, Studenten und junge Founder, 15 bis 30 Jahre, überwiegend männlich, international (englischsprachig), zusätzlich DACH.

4. Probleme / Pain Points
- Angst, von Leuten abgehängt zu werden, die AI schon beherrschen
- Tutorial-Hell: viel lernen, nie etwas fertig shippen

5. Ziel
Follower-Wachstum vor Monetarisierung. Ziel 10.000 so schnell wie möglich. Danach über eigene Apps verkaufen.

6. Plattformen
Instagram Reels (Hauptkanal), TikTok (150), Snapchat Spotlight, YouTube Shorts (nur Shorts).

7. Sprache
Videos, Skripte und Captions auf Englisch. Ich wechsle gerade von Deutsch zu Englisch.

8. Posting-Frequenz
Täglich 1 Video als feste Daily Routine.

9. Formate & Stil
Hochkant 9:16, 20 bis 60 Sekunden, ehrlich, direkt.
Mix aus Formaten mit Gesicht (Talking Head) und Faceless-Formaten (Screen-Recording).

10. Call to Action
Hauptziel Follows: "Follow for more AI hacks".`;

describe('parseSetupText', () => {
  it('verteilt einen gegliederten Text ohne KI auf alle Felder', () => {
    const r = parseSetupText(SETUP_TEXT);
    expect(r).toMatchObject({
      niche:
        'AI für Developer und Student-Founder. Ich zeige meine Journey als Student, der eigene Apps und Software mit AI baut.',
      ageMin: '15',
      ageMax: '30',
      audienceRegion: 'both',
      goal: 'followers',
      platforms: ['instagram', 'tiktok', 'youtube', 'snapchat'],
      language: 'en',
      frequency: '7',
      cameraStyle: 'both',
    });
    expect(splitList(r?.contentPillars ?? '')).toEqual([
      'Value: AI-Hacks, Tools, konkrete Use Cases und Workflows',
      'Founder Journey: Building in Public, Zahlen, Fehlschläge',
    ]);
    expect(splitList(r?.painPoints ?? '')).toHaveLength(2);
    expect(r?.extraNotes).toContain('Follow for more AI hacks');
    expect(r?.extraNotes).toContain('20 bis 60 Sekunden');
    expect(validateProfile({ ...emptyProfileForm, ...r }).ok).toBe(true);
  });

  it('erkennt Überschriften mit Doppelpunkt, Markdown und Zahlen pro Woche', () => {
    const r = parseSetupText(
      '**Nische:** Yoga für Eltern\n**Zielgruppe:** Eltern in Österreich\nFrequenz: 3x pro Woche',
    );
    expect(r).toMatchObject({ niche: 'Yoga für Eltern', audienceRegion: 'dach', frequency: '3' });
  });

  it('gibt bei Fließtext ohne Überschriften null zurück', () => {
    expect(parseSetupText('Ich mache Videos über Kochen, meistens für Studenten.')).toBeNull();
  });
});

describe('fromImported', () => {
  it('lässt fehlende Angaben weg, damit bestehende Werte bleiben', () => {
    expect(
      fromImported({
        goal: null,
        niche: 'Kochen',
        audienceDescription: '',
        audienceGroups: ['Studenten'],
        audienceRegion: null,
        ageMin: 18,
        ageMax: null,
        painPoints: [],
        contentPillars: [],
        cameraStyle: null,
        tone: '',
        platforms: [],
        frequency: null,
        language: null,
        notes: '',
      }),
    ).toEqual({ niche: 'Kochen', audienceGroups: 'Studenten', ageMin: '18' });
  });
});

describe('Setup-Auswahl', () => {
  it('ordnet eigene Texte einem Thema zu', () => {
    expect(topicOf('AI für Developer')).toBe('ai');
    expect(topicOf('KI im Alltag')).toBe('ai');
    expect(topicOf('Fitness für Berufstätige')).toBe('fitness');
    expect(topicOf('Email-Tricks')).toBeNull();
  });

  it('Altersgruppen bilden immer einen lückenlosen Bereich', () => {
    let a = toggleAge({ ageMin: '', ageMax: '' }, '18–24');
    expect(a).toEqual({ ageMin: '18', ageMax: '24' });
    a = toggleAge(a, '35–44');
    expect(selectedAges(a)).toEqual(['18–24', '25–34', '35–44']);
    a = toggleAge(a, '18–24');
    expect(a).toEqual({ ageMin: '25', ageMax: '44' });
    expect(toggleAge(toggleAge(a, '25–34'), '35–44')).toEqual({ ageMin: '', ageMax: '' });
    expect(selectedAges({ ageMin: '15', ageMax: '30' })).toEqual(['13–17', '18–24', '25–34']);
  });

  it('schaltet Einträge mit Komma an und ab', () => {
    const one = toggleInList('', 'Zu viele Tools, unklar, was sich lohnt');
    const two = toggleInList(one, 'Wenig Zeit');
    expect(splitList(two)).toEqual(['Zu viele Tools, unklar, was sich lohnt', 'Wenig Zeit']);
    expect(splitList(toggleInList(two, 'Wenig Zeit'))).toEqual(['Zu viele Tools, unklar, was sich lohnt']);
  });

  it('Zielgruppe: angetippte Gruppen reichen ohne Freitext', () => {
    const base = { ...emptyProfileForm, niche: 'Kochen', platforms: ['tiktok' as const] };
    expect(validateProfile(base)).toEqual({ ok: false, errors: { audienceDescription: 'audienceRequired' } });
    expect(validateProfile({ ...base, audienceGroups: 'Studenten' }).ok).toBe(true);
  });
});
