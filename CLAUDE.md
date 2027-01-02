# CLAUDE.md – ClipPilot

> Einzige Quelle der Wahrheit für dieses Repo. Bei jeder Architekturänderung aktualisieren.
> Entscheidungen mit Begründung: `docs/DECISIONS.md`. Aufbau: `docs/ARCHITECTURE.md`. Design-System: `docs/DESIGN.md`.

## 1. Vision

App, die Creatoren und Unternehmern täglich das Content-Leben abnimmt:

- **Tägliche Ideen:** pro Tag und Nutzer 3 individuelle Video-Vorschläge passend zur Zielgruppe – mit Hook, vollständigem Skript, Drehumgebung, Shot-Liste, Caption, Hashtags, Plattformen, Posting-Zeit und 1–3 viralen Beispielvideos (Deep Link in Instagram/TikTok/YouTube).
- **Editor:** Clips hochladen, serverseitig automatisch schneiden (Schnitt, Untertitel, 9:16), direkt auf mehreren Plattformen veröffentlichen.
- **Tracking:** jedes veröffentlichte Video mit Plattform, Zeitpunkt, Status und Quelle (Mensch oder Agent).
- **Hermes-Agent-Schnittstelle:** sichere API (REST, später MCP) für Footage, Renders, Post-Planung und Post-Log.

Zielmarkt D-A-CH, UI Deutsch (i18n-fähig).

## 2. Rahmenbedingungen (verbindlich)

- **Kostenlos starten:** nur Free-Tiers und Open Source. Keine kostenpflichtigen Dienste ohne Rückfrage.
- **24/7 ohne Store:** zuerst PWA (Web-Build), automatisch aus GitHub deployt. Store-Launch erst in Phase 6.
- **Austauschbare Anbieter:** alles Externe (Posting-API, Beispielvideo-Quelle, LLM, Render-Backend, Storage) hinter eigenem Interface/Adapter.
- **Keine Secrets im Repo:** `.env.example` pflegen; echte Werte nur lokal (`apps/mobile/.env`) und in GitHub/Cloudflare/Supabase-Secrets.
- **Sicherheit zuerst:** RLS auf jeder Tabelle, Agent-API-Keys nur gehasht, Scopes pro Key, Rate-Limits.

## 3. Tech-Stack

| Bereich         | Wahl                                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App             | Expo SDK 58 (React Native 0.88) + TypeScript strict, Expo Router (`apps/mobile/src/app`), ein Codebase für iOS/Android/Web                                                                             |
| State/Data      | TanStack Query, Zod                                                                                                                                                                                    |
| i18n            | i18next + react-i18next + expo-localization; Texte in `apps/mobile/src/i18n/de.ts`                                                                                                                     |
| Backend         | Supabase (Auth, Postgres 17, Storage, Edge Functions, Cron) – lokal per Supabase CLI                                                                                                                   |
| Web-Hosting     | Cloudflare Pages (Deploy per GitHub Actions + Wrangler)                                                                                                                                                |
| Video-Rendering | `RenderEngine`-Adapter; heute `BrowserRenderEngine` (WebCodecs via mediabunny, kostenlos, D-034), später Server-Worker                                                                                 |
| Ideen           | `IdeaGenerator`-Adapter (Gemini Free Tier oder Claude mit Mini-Budget) per Edge Function + Cron (ab Phase 2)                                                                                           |
| Beispielvideos  | `ViralSource`-Adapter: YouTube Shorts per Data API (automatisch, kostenlos) + Tabelle `viral_references` (D-031), Instagram-Reels per Apify (`research-trends`, D-061, nur bewiesene Reichweite D-068) |
| Veröffentlichen | eigene Anbindungen (Edge Functions): Instagram + YouTube direkt, TikTok als Entwurf, Snapchat per Teilen-Menü (D-055, D-057)                                                                           |
| Tests           | Vitest (Logik), pgTAP (RLS), Playwright (Web-Smoke)                                                                                                                                                    |
| CI              | GitHub Actions: Typecheck, Lint, Format, Tests, DB-Tests, Web-Build, Deploy                                                                                                                            |

## 4. Datenmodell (Überblick)

Migrationen: `supabase/migrations/`. Alle Tabellen haben `user_id` und RLS (Nutzer sehen nur eigene Daten). Generierte Typen: `apps/mobile/src/lib/database.types.ts`.

| Tabelle                        | Zweck                                                                                                                                                                                                                                     |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`                     | Nische, Zielgruppe (Beschreibung, Alter, Interessen, Schmerzpunkte), Tonalität, Plattformen, Frequenz, Sprache, `example_platform` (D-105), `onboarding_completed_at`, Main-Account (D-104). Wird per Trigger bei Registrierung angelegt. |
| `brands`                       | Nischen des Nutzers: Zielgruppe, Ziel, Content-Säulen, Kamera-Stil, Region, Zusatzwünsche, Plattformen, Frequenz, Bild (D-039, D-054, D-103)                                                                                              |
| `daily_ideas`                  | 3 pro Nutzer und Tag (`position` 1–3, unique pro Tag), Status new/accepted/dismissed/produced                                                                                                                                             |
| `idea_references`              | 1–3 Beispiel-Links pro Idee                                                                                                                                                                                                               |
| `viral_references`             | kuratierte Links pro Nische; `user_id = null` = global (nur service_role schreibt)                                                                                                                                                        |
| `trend_reels`                  | virale Reels der täglichen Trend-Suche (D-061), ohne Videokopien (D-097), nur zur Nische passende (D-115), 14 Tage; nur service_role                                                                                                      |
| `trend_topics`                 | gebündelte Trends je Nische mit Videos (D-109); schreibt nur service_role                                                                                                                                                                 |
| `trend_runs`                   | ein Suchlauf pro Nische und Tag, zugleich Kostenbuch für Apify (`claim_trend_run`)                                                                                                                                                        |
| `trend_costs_deleted`          | Suchkosten gelöschter Nischen je Monat, zählen weiter zum Budget (D-100); nur service_role                                                                                                                                                |
| `content_plan`                 | Gemerkte Ideen, Reels und Notizen; mit `planned_on` im Kalender (D-064)                                                                                                                                                                   |
| `campaigns`                    | Übernommene bezahlte Kampagnen mit Vorgaben und Sätzen (D-150); `projects` und `daily_ideas` verweisen darauf                                                                                                                             |
| `campaign_entries`             | Je Beitrag: eingereicht und ausgezahlt (D-150)                                                                                                                                                                                            |
| `media_assets`                 | Rohclips (storage_path, Dauer, Größe, Art)                                                                                                                                                                                                |
| `projects`                     | Video-Projekt (Idee, `asset_ids`, Status, `timeline_json`)                                                                                                                                                                                |
| `render_jobs`                  | Queue; `engine = server` holt der Render-Dienst (D-077), Clients dürfen nur `queued` einreihen                                                                                                                                            |
| `social_accounts`              | verbundene Plattformen mit der Sprache, in der sie posten (`set_account_language`, D-072)                                                                                                                                                 |
| `posts`                        | Tracking (Plattform, Zeitpunkt, Status, Quelle human/agent), festes Zielkonto und KI-Kennzeichnung (D-072), Testreel und Einstieg (D-148); Agent-Posts nur per service_role                                                               |
| `social_videos`                | Videos der verbundenen Konten mit Zahlen; `group_id` hält dasselbe Video auf mehreren Plattformen zusammen (D-078), Testreels mit Wegwisch-Quote (D-148); nur service_role schreibt                                                       |
| `social_video_days`            | Aufrufe je Video und Tag für den Verlauf; nur service_role schreibt                                                                                                                                                                       |
| `ai_usage`                     | Tageszähler für KI-Aufrufe pro Nutzer (Limit über `consume_ai_quota`); nur service_role                                                                                                                                                   |
| `plan_waitlist`                | Vormerkung für ein Abo (Plan, Zeitraum) pro Nutzer (D-079)                                                                                                                                                                                |
| `billing_settings`             | Schalter für Limits, Verkauf und echtes Geld, Testbudget, Münzpreise (D-084); nur service_role                                                                                                                                            |
| `contracts`                    | Jeder Kauf (Abo oder Münzen), id = Vertragsnummer; schreibt nur die Function `billing`                                                                                                                                                    |
| `contract_notices`             | Eingegangene Kündigungen und Widerrufe, auch ohne Anmeldung                                                                                                                                                                               |
| `coin_ledger`                  | Münzbuchungen, Stand = Summe; nur service_role schreibt                                                                                                                                                                                   |
| `usage_events`                 | Verbrauch je Nutzer (`consume_usage`, `refund_usage`); nur service_role                                                                                                                                                                   |
| `api_keys`                     | Agent-Keys: nur SHA-256-Hash, Scopes; `key_hash` für Clients nicht lesbar                                                                                                                                                                 |
| `notification_settings`        | Welche Erinnerungen und wann (D-070)                                                                                                                                                                                                      |
| `push_subscriptions`           | Geräte für Web Push; anlegen nur über `save_push_subscription`                                                                                                                                                                            |
| `notification_log`             | Verschickte Erinnerungen, jede genau einmal; nur service_role                                                                                                                                                                             |
| `series`, `series_*`           | Autopilot einer Vorlage (D-082): Tage, Uhrzeit, Freigabe, Sprachen, Zielkonten, Themen mit geprüften Quellen (D-086, `decide_topic`); ändern nur über `save_series`, `set_series_active`                                                  |
| `episodes`, `episode_variants` | Folgen und ihre Sprachfassungen; Ablauf in `advance_series()`, Freigabe über `decide_episode`                                                                                                                                             |
| `content_reports`              | Gemeldete KI-Inhalte (D-087), Bearbeitung von Hand                                                                                                                                                                                        |
| `agent_runs`                   | Audit-Log aller Agent-Aktionen; nur service_role schreibt                                                                                                                                                                                 |

Integrität über Nutzergrenzen: zusammengesetzte Fremdschlüssel `(id, user_id)`.

## 5. Hermes-Agent-API (Design, Umsetzung Phase 5)

Supabase Edge Functions unter `/agent/v1`, `Authorization: Bearer <api_key>`, jede Aktion → `agent_runs`.
`GET /footage`, `POST /projects`, `POST /renders`, `GET /renders/:id`, `POST /posts`, `GET /posts`, `GET /ideas/today`.
Scopes: `footage:read`, `projects:write`, `renders:write`, `posts:write`, `posts:read`, `ideas:read`. Idempotency-Keys für POST. Danach OpenAPI + optional MCP-Server.

## 6. Phasenplan

Seit 2026-12-15 (Max): nicht mehr pro Phase auf „weiter" warten, sondern durchbauen bis zum echten Posten. Ziel: erstes Video diese Woche über die App veröffentlichen.

1. **Fundament** ✅ – Monorepo, Expo-App, Supabase-Schema + RLS, Auth (Magic Link + Code), Onboarding, Profil, Tabs-Platzhalter, PWA, CI/Deploy, Doku.
2. **Tägliche Ideen** ✅ – IdeaGenerator (Gemini + Demo-Fallback) + Edge Function `generate-daily-ideas` + Cron 04:00 UTC (≤ 06:00 dt. Zeit), ViralSource (YouTube Shorts automatisch + kuratierte Tabelle), dunkles Design, gehostet in Supabase `mzivmfnscntoktlbmkpu` (Frankfurt), Deep Links, Ideen-Screen mit Detail, Kopieren, Annehmen/Verwerfen.
3. **Editor** ✅ – Studio wie CapCut (D-069): Livebild, Zeitleiste, Teilen, Tempo, Ausschnitt, Filter, Text, Untertitel (manuell + automatisch per Gemini), Musik, Sprachaufnahme, Pausen entfernen. Autocut (D-141): Pausen, Untertitel, B-Roll, Musik in einem Tipp. Soundeffekte aus Code (D-142). Eigene Fassung je Plattform (D-146): ein Schnitt, je Plattform eigener Einstieg, Länge und Caption. Hook-Test (D-148): zwei Einstiege als Instagram-Testreels, Ergebnis in den Insights. Clips bleiben auf dem Gerät, Rendern im Browser (1080×1920, H.264/AAC), Upload nur des fertigen Videos.
4. **Veröffentlichen & Tracking** ✅ – geführtes Verbinden, Posten auf Instagram und YouTube, TikTok als Entwurf im Posteingang (D-055), Insights mit Zahlen je Video und Plattform (D-078); App-Schlüssel in den Einstellungen (D-035). Planen mit Kalender und automatischem Posten (D-064, D-065). Offen: TikTok-Audit, Freigaben für Kundenkonten.
5. **Hermes-API** – Endpunkte, Key-Verwaltung, Audit-Log, OpenAPI, optional MCP.
6. **Store-Launch** – EAS, TestFlight/Play Internal, Rechtstexte-Gerüst, Abo (RevenueCat prüfen), Store-Assets.

## 7. Arbeitsregeln

- Vor jeder Phase kurzer Plan (≤ 10 Zeilen), dann umsetzen. Keine Rückfragen, wenn die Antwort hier steht. Lücken: sinnvoll entscheiden, in `docs/DECISIONS.md` festhalten.
- Kleine Commits (Conventional Commits), ein Branch pro Phase (`phase/1-foundation`, …), am Ende PR-Beschreibung.
- Nach jeder Änderung `npm run check` (Typecheck, Lint, Format, Tests) – Fehler selbst beheben, bevor „fertig" gemeldet wird. Bei Schema-Änderungen zusätzlich `npm run db:test`.
- Keine Platzhalter-Logik ohne `TODO(phase-x)` + Eintrag in `docs/DECISIONS.md`.
- Keine unnötigen Abhängigkeiten; jede neue Library mit einem Satz Begründung in `docs/DECISIONS.md`. Expo-Pakete mit `npx expo install` hinzufügen.
- Mobile-first, saubere Lade-/Fehler-/Leer-Zustände, Barrierefreiheit (Kontrast ≥ 4.5:1 – Test in `src/theme/contrast.test.ts`, Labels/Rollen an allen Bedienelementen).
- Oberfläche nur aus den Bausteinen und Tokens des Design-Systems bauen (`docs/DESIGN.md`), eine Hauptaktion pro Bildschirm.
- Alle UI-Texte in `apps/mobile/src/i18n/de.ts` (locker-professionell, Du-Form), nie hartcodiert. `en.ts` muss dieselben Schlüssel haben (Test erzwingt das).
- Benötigt Max etwas (Konto, Key, Domain): am Phasenende als nummerierte To-do-Liste mit exakten Klickpfaden.
- Max will keine Start-/Öffnen-Anleitungen: nach jeder Änderung die aktuelle Version selbst für ihn in Microsoft Edge öffnen.
- Zustände an Bedienelementen mit `aria-checked`/`aria-expanded`/… setzen, nicht mit `accessibilityState` (wird im Web ignoriert, D-054).
- Expo ändert APIs pro SDK: vor Expo-/RN-Code die versionierte Doku prüfen (siehe `apps/mobile/AGENTS.md`).

## 8. Definition of Done pro Phase

- Läuft lokal und als deployte Web-App
- CI grün
- README und `docs/` aktuell
- Kurze Testanleitung („So prüfst du es in 2 Minuten")
- Offene Punkte und Einschränkungen ehrlich benannt

## 9. Befehle (aus dem Repo-Root)

| Zweck                                | Befehl                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Abhängigkeiten                       | `npm install`                                                                                   |
| Supabase lokal starten/stoppen       | `npm run db:start` / `npm run db:stop` (Docker nötig)                                           |
| DB neu aufsetzen (alle Migrationen)  | `npm run db:reset`                                                                              |
| Neue Migration                       | `npm run db:new -- <name>`                                                                      |
| RLS-/DB-Tests (pgTAP)                | `npm run db:test`                                                                               |
| DB-Typen generieren                  | `npm run db:types`                                                                              |
| App starten (Expo, alle Plattformen) | `npm run dev`                                                                                   |
| Nur Web                              | `npm run web`                                                                                   |
| Typecheck / Lint / Format            | `npm run typecheck` / `npm run lint` / `npm run format`                                         |
| Unit-Tests                           | `npm run test`                                                                                  |
| Alles prüfen                         | `npm run check`                                                                                 |
| Web-Build (`apps/mobile/dist`)       | `npm run build:web`                                                                             |
| Web-Smoke-Tests (nach Build)         | `npm run test:e2e -w apps/mobile` (voller Login-Flow: `E2E_MAILPIT_URL=http://127.0.0.1:54324`) |

## 10. Struktur

```
apps/mobile/            Expo-App
  src/app/              Routen (Expo Router): welcome (Auswahl der Vorlage), (auth)/login, auth/callback, onboarding, (app)/(tabs)/…, (app)/profile, contract (Kündigen und Widerrufen, ohne Anmeldung), delete-account (Konto löschen, ohne Anmeldung)
  src/components/       UI-Bausteine (Screen, Button, List, TextField, Notice, StateViews …), Regeln in docs/DESIGN.md
  src/features/         auth/, formats/ (Vorlagen, D-073), profile/, ideas/, editor/ (Timeline, Player, RenderEngine, studio/), reminders/ (Web Push), series/ (Autopilot, D-082), connect/ (geführtes Verbinden), demo/ (Beispieldaten statt Server, D-083), publish/, insights/ (Zahlen je Video, D-078; woraus die Ideen lernen, D-096; Wochenrückblick, beste Uhrzeit, D-119), plan/ (Kalender, Gemerktes, freie Tage füllen, D-118), earn/ (Geld verdienen: Programme, Kampagnen, D-150), plans/ (Abo-Seite, Preise, D-079; Kauf, Limits, D-084), settings/, trends/
  src/i18n/             de.ts (Quelle), en.ts, Setup
  src/lib/              supabase-Client, env-Validierung, generierte DB-Typen
  src/theme/            Design-Tokens: Farben (WCAG-geprüft), Schrift, Maße, Bewegung
  e2e/                  Playwright-Tests
  public/               PWA-Manifest, Icons, loops/ (eigene 3D-Loops der Anmeldeseite, D-062), demo/ (Titelbilder für den Demo-Modus), Cloudflare _headers, Datenschutz und Nutzungsbedingungen (statisch), sw.js (nur Erinnerungen)
stores/android/         Android-App für Google Play (Trusted Web Activity, D-087), Workflow android.yml
services/render-worker/ Platzhalter (Server-Rendering später, D-034)
supabase/               config.jsonc, migrations/, tests/ (pgTAP), templates/ (E-Mails), seed.sql (lokal)
  functions/            generate-daily-ideas/, research-trends/ (Apify, D-061), create-custom-idea/, setup-assistant/ (KI-Hilfe im Setup), post-assistant/ (Caption je Plattform, Hooks, D-085; Fassungen, D-146),
                        transcribe/, broll/ (Stockvideos für Autocut, D-141), analyze-video/ (Vorbild Shot für Shot, D-143), dialogue-voice/ (Dialogstimmen, D-074), series/ (Autopilot, D-082, Themen und Skripte D-086), agent/ (Schnittstelle für den Render-Dienst, D-077), social-connect/ (Verbinden), publish-post/ (Posten), sync-insights/ (Zahlen, D-078), notify/ (Erinnerungen, D-070), billing/ (Stripe, D-084),
                        _shared/ideas, _shared/billing, _shared/setup, _shared/media (Transcriber), _shared/push (Web Push), _shared/series (Themen, Quellenprüfung, Skripte; hack/ = Vorlage AI-Hack mit Probe, D-098), _shared/social (Instagram, TikTok, YouTube, OAuth-State), secrets.ts, delete-account/ (Konto löschen, D-087)
docs/                   ARCHITECTURE.md, DECISIONS.md, DESIGN.md
.github/workflows/      ci.yml, deploy.yml
```
