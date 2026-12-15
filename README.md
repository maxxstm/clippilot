# ClipPilot

Mobile App (iOS, Android, PWA) für Creator: täglich 3 Video-Ideen für die eigene Zielgruppe, automatischer Schnitt,
Posting auf mehreren Plattformen, Tracking und eine API für Hermes-Agents. Details: [CLAUDE.md](CLAUDE.md).

**Stand:** Phase 2 – tägliche Ideen (KI oder Demo), Beispiel-Links, Ideen-Screen; dazu Login, Onboarding, Profil, RLS, PWA, CI/CD.

## Setup in 5 Schritten

Voraussetzungen: Node 22 (`.nvmrc`), Docker Desktop (für Supabase lokal), Git.

1. **Klonen und installieren**
   ```bash
   git clone <repo-url> clippilot && cd clippilot
   npm install
   ```
2. **Supabase lokal starten** (erster Start lädt Docker-Images, dauert ein paar Minuten)
   ```bash
   npm run db:start
   ```
   Am Ende stehen `API_URL`, `PUBLISHABLE_KEY` und `MAILPIT_URL` in der Ausgabe.
3. **Umgebung anlegen**
   ```bash
   cp .env.example apps/mobile/.env
   ```
   In `apps/mobile/.env` `EXPO_PUBLIC_SUPABASE_ANON_KEY` auf den `PUBLISHABLE_KEY` aus Schritt 2 setzen.
4. **App starten**
   ```bash
   npm run web        # Browser: http://localhost:8081
   npm run dev        # Expo-Menü: QR-Code für Expo Go, i/a für Simulatoren
   ```
5. **Einloggen:** E-Mail eingeben → Mail im lokalen Postfach öffnen (Mailpit: http://127.0.0.1:54324) →
   Link anklicken oder 6-stelligen Code eingeben → Onboarding durchlaufen.

## Prüfen

```bash
npm run check                     # Typecheck, Lint, Format, Unit-Tests
npm run db:test                   # RLS-Tests gegen die lokale Datenbank
npm run build:web                 # Web-Build nach apps/mobile/dist
npm run test:e2e -w apps/mobile   # Playwright-Smoke-Tests (nach build:web)
E2E_MAILPIT_URL=http://127.0.0.1:54324 npm run test:e2e -w apps/mobile   # inkl. Login + Onboarding
```

## Deployment (Cloudflare Pages + Supabase)

Läuft automatisch über `.github/workflows/deploy.yml`, sobald CI auf `main` grün ist. Benötigte Einträge unter
GitHub → Repo → Settings → Secrets and variables → Actions:

| Typ      | Name                            | Woher                                                                                                                    |
| -------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Secret   | `SUPABASE_ACCESS_TOKEN`         | supabase.com → Account → Access Tokens                                                                                   |
| Secret   | `SUPABASE_DB_PASSWORD`          | beim Anlegen des Supabase-Projekts gewählt                                                                               |
| Variable | `SUPABASE_PROJECT_REF`          | Supabase → Project Settings → General → Project ID                                                                       |
| Variable | `EXPO_PUBLIC_SUPABASE_URL`      | Supabase → Project Settings → Data API → Project URL                                                                     |
| Variable | `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys → Publishable key                                                                 |
| Secret   | `CLOUDFLARE_API_TOKEN`          | Cloudflare → My Profile → API Tokens → Vorlage „Edit Cloudflare Workers" oder eigenes Token mit „Cloudflare Pages: Edit" |
| Secret   | `CLOUDFLARE_ACCOUNT_ID`         | Cloudflare → Workers & Pages → rechte Spalte „Account ID"                                                                |
| Secret   | `GEMINI_API_KEY` (optional)     | Google AI Studio → Get API key                                                                                           |
| Secret   | `YOUTUBE_API_KEY` (optional)    | Google Cloud Console → YouTube Data API v3 aktivieren → Anmeldedaten → API-Schlüssel                                     |

Fehlt etwas, überspringt der Workflow den Schritt mit einer Warnung.

Einmalig für den täglichen Cron (Supabase → SQL Editor):
`select vault.create_secret('https://<project-ref>.supabase.co/functions/v1', 'clippilot_functions_url');`

## Struktur

Siehe [CLAUDE.md §10](CLAUDE.md#10-struktur), Architektur in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
Entscheidungen in [docs/DECISIONS.md](docs/DECISIONS.md).

## Instagram verbinden (einmalig)

1. developers.facebook.com → „Meine Apps“ → „App erstellen“ → Anwendungsfall „Instagram-Nachrichten und -Inhalte verwalten“.
2. In der App: Instagram → „API-Einrichtung mit Instagram-Login“ → dein Instagram-Konto (Creator oder Business) als Tester hinzufügen und die Einladung in Instagram annehmen (Einstellungen → App und Websites → Tester-Einladungen).
3. Unter „Business-Login einrichten“ als Weiterleitungs-URL eintragen: `https://<project-ref>.supabase.co/functions/v1/instagram-oauth`.
4. Instagram-App-ID und App-Geheimcode in ClipPilot unter Einstellungen → App-Schlüssel eintragen, dann „Instagram verbinden“.
5. Function-Secret `APP_ORIGINS` auf die App-Adresse setzen (z. B. `https://clippilot.pages.dev`), damit der Rücksprung erlaubt ist.
