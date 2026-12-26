import { expect, test } from '@playwright/test';

import { loginWithCode, MAILPIT } from './helpers';

test.skip(!MAILPIT, 'Benötigt E2E_MAILPIT_URL (lokales Supabase)');

const NICHE =
  'AI für Developer und Student-Founder. Ich zeige meine Journey als Student, der eigene Apps und Software mit AI baut und monetarisiert, und bringe meiner Community bei, AI wirklich produktiv zu nutzen.';
const AUDIENCE = 'Developer, Studenten und junge Founder, 15 bis 30 Jahre, international. '.repeat(40).trim();
const PAIN = [
  'Tool-Overload: jede Woche neue AI-Tools, unklar, was sich lohnt',
  'Wunsch nach Einkommen neben dem Studium, aber keine Ahnung, wie man Software monetarisiert',
];

test('lange Setup-Texte bleiben beim Einrichten und Bearbeiten vollständig (D-053)', async ({ page, request }) => {
  await loginWithCode(page, request, `lang-${Date.now()}@example.com`);

  const next = () => page.getByRole('button', { name: 'Weiter' }).click();
  await next();
  // Zu lang: nichts wird abgeschnitten, stattdessen Zähler und Fehlermeldung
  const own = page.getByLabel('In deinen Worten');
  await own.fill('x'.repeat(501));
  await expect(page.getByText('501 / 500')).toBeVisible();
  await next();
  await expect(page.getByText('Dieser Text ist zu lang.')).toBeVisible();

  await own.fill(NICHE);
  await next();
  await page.getByLabel(/^Noch etwas zur Zielgruppe/).fill(AUDIENCE);
  await next();
  await next();
  await next();
  await page.getByRole('radio', { name: 'Täglich' }).click();
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();

  const niche = page.getByLabel('Nische', { exact: true });
  await page.getByRole('tab', { name: 'Profil' }).click();
  await expect(page.getByText('Nische · AI für Developer und Student-Founder', { exact: true })).toBeVisible();
  await page.getByTestId('menu-edit').click();
  await expect(niche).toHaveValue(NICHE);
  await page.getByRole('tab', { name: 'Zielgruppe' }).click();
  await expect(page.getByLabel('Wer ist deine Zielgruppe?')).toHaveValue(AUDIENCE);
  await page.getByLabel(/^Schmerzpunkte/).fill(PAIN.map((p) => `- ${p}`).join('\n'));
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Profil gespeichert.')).toBeVisible();

  await page.reload();
  await page.getByRole('tab', { name: 'Zielgruppe' }).click();
  await expect(page.getByLabel(/^Schmerzpunkte/)).toHaveValue(PAIN.map((p) => `- ${p}`).join('\n'));
});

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

test('fertiger Text füllt alle Schritte aus, auch beim erneuten Durchgehen (D-054)', async ({ page, request }) => {
  await loginWithCode(page, request, `import-${Date.now()}@example.com`);
  const next = () => page.getByRole('button', { name: 'Weiter' }).click();

  await page.getByRole('button', { name: 'Ich habe schon einen Text' }).click();
  // Ohne Überschriften und ohne KI: verständlicher Hinweis statt leerer Felder
  await page.getByLabel('Dein Text').fill('Ich mache Videos über Kochen für Studenten.');
  await page.getByRole('button', { name: 'Ausfüllen lassen' }).click();
  await expect(page.getByText(/Der Text ließ sich nicht aufteilen/)).toBeVisible();
  await page.getByLabel('Dein Text').fill(SETUP_TEXT);
  await page.getByRole('button', { name: 'Ausfüllen lassen' }).click();

  await expect(page.getByText(/Dein Text ist verteilt/)).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Mehr Follower' })).toBeChecked();
  await next();
  await expect(page.getByLabel('In deinen Worten')).toHaveValue(/^AI für Developer/);
  await next();
  await expect(page.getByRole('checkbox', { name: '18–24' })).toBeChecked();
  await next();
  await expect(page.getByRole('checkbox', { name: /^Tutorial-Hell/ })).toBeChecked();
  await next();
  await expect(page.getByRole('checkbox', { name: /^Founder Journey/ })).toBeChecked();
  await next();
  await expect(page.getByRole('checkbox', { name: 'Snapchat' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Englisch' })).toBeChecked();
  await page.getByRole('button', { name: 'Meine erste Idee erstellen' }).click();

  // Noch einmal durchgehen: vorausgefüllt, Änderung wird gespeichert
  await page.getByRole('tab', { name: 'Profil' }).click();
  await page.getByTestId('menu-setup').click();
  await page.getByRole('radio', { name: 'Produkt verkaufen' }).click();
  for (let i = 0; i < 5; i++) await next();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await page.getByTestId('menu-edit').click();
  await expect(page.getByRole('radio', { name: 'Produkt verkaufen' })).toBeChecked();
  await page.getByRole('tab', { name: 'Stil' }).click();
  await expect(page.getByLabel(/^Weitere Wünsche/)).toHaveValue(/Follow for more AI hacks/);
});
