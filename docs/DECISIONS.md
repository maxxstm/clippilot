# Entscheidungen (ADR-Light)

Format: ID – Entscheidung – Begründung. Neue Einträge unten anhängen.

## Phase 1 – Fundament

- **D-001 – npm-Workspaces statt pnpm/Turborepo.** Expo unterstützt npm-Monorepos ohne Zusatzkonfiguration; ein Tool weniger, Node bringt npm mit. Workspaces: `apps/*`. `services/render-worker` kommt in Phase 3 dazu.
- **D-002 – Expo SDK 58, Expo Router, Routen in `apps/mobile/src/app`.** Aktuelles SDK; `src/` trennt Routen von Logik. Typed Routes sind aus, damit `tsc` in CI ohne vorherigen `expo start` deterministisch läuft.
- **D-003 – Web-Output `single` (SPA).** Auth läuft auf dem Web ohnehin clientseitig; statisches Vorrendern bringt für eine eingeloggte App nichts. Cloudflare Pages liefert ohne `404.html` automatisch `index.html` für alle Pfade (SPA-Fallback).
- **D-004 – Deploy per GitHub Actions + Wrangler (Direct Upload) statt Cloudflare-Git-Integration.** Deploy nur nach grüner CI, Build-Variablen an einer Stelle (GitHub), kein zweites Build-System. `deploy.yml` überspringt Schritte mit Warnung, solange Secrets fehlen.
- **D-005 – i18next + react-i18next + expo-localization.** Verbreiteter Standard, Interpolation/Plural, Typisierung der Schlüssel. Deutsch ist Standard; Englisch nur bei englischer Gerätesprache. `en.ts` ist gegen `de.ts` typisiert.
- **D-006 – Supabase CLI 3 (`config.jsonc`), Postgres 17, CLI als devDependency.** Gleiche Version lokal und in CI; kein globales Install nötig.
- **D-007 – Status-Felder als `text` + `CHECK` statt Postgres-Enums.** Werte lassen sich per Migration ändern, ohne `ALTER TYPE`-Einschränkungen.
- **D-008 – Login per Magic Link UND 6-stelligem Code (gleiche E-Mail).** Installierte PWAs (v. a. iOS) öffnen Links im Browser statt in der App, die Session landet dann im falschen Kontext. Mit dem Code bleibt man in der App. Die E-Mail-Vorlage (`supabase/templates/magic_link.html`) enthält beides und muss im gehosteten Projekt ins Dashboard übernommen werden.
- **D-009 – PKCE-Flow, `detectSessionInUrl: false`, eigene Route `auth/callback`.** Expliziter Code-Tausch funktioniert gleich auf Web und Native (`clippilot://auth/callback`) und vermeidet doppelte Verarbeitung.
- **D-010 – Platzhalter-Screens Heute/Editor/Veröffentlichen** mit `TODO(phase-2|3|4)` und leerem Zustand. Echte Logik folgt in den jeweiligen Phasen.
- **D-011 – `viral_references.user_id` ist nullable.** `null` = globaler, kuratierter Eintrag (lesbar für alle eingeloggten Nutzer, schreibbar nur per service_role); eigene Einträge möglich.
- **D-012 – Zusammengesetzte Fremdschlüssel `(id, user_id)`.** Verhindert, dass Zeilen auf Daten anderer Nutzer zeigen (z. B. Referenz an fremde Idee), zusätzlich zu RLS.
- **D-013 – Schreibrechte nach Rolle.** Agent-Posts (`source = 'agent'`), `agent_runs` und Status-Updates von `render_jobs` nur per service_role (Edge Functions/Worker). `api_keys.key_hash` per Spalten-Grant für Clients nicht lesbar.
- **D-014 – Explizite GRANTs, `anon` hat keinen Tabellenzugriff.** Unabhängig von Supabase-Defaults für neue Tabellen.
- **D-015 – `projects.asset_ids uuid[]` statt Join-Tabelle.** Reicht für die Clip-Zuordnung; Reihenfolge/Trim steckt in `timeline_json`. In Phase 3 neu bewerten.
- **D-016 – Kein Service Worker in Phase 1.** Manifest + Icons machen die App installierbar (Android/Chrome, iOS „Zum Home-Bildschirm"). Offline-Caching erst, wenn es echten Nutzen bringt.
- **D-017 – Playwright gegen den statischen Build (`serve -s dist`).** Smoke-Tests laufen in CI ohne Backend; der volle Login-/Onboarding-Flow läuft lokal gegen Supabase + Mailpit (`E2E_MAILPIT_URL`).
- **D-018 – Migrationen werden nach grüner CI auf `main` automatisch per `supabase db push` angewendet.** Ein Weg in die Produktion, keine manuellen SQL-Änderungen im Dashboard.
- **D-019 – Storage-Bucket, Rate-Limits, Idempotency-Keys noch nicht angelegt.** Gehören zu Phase 3 (Upload) bzw. Phase 5 (Agent-API).
- **D-020 – Farbpalette mit automatischem Kontrasttest** (`src/theme/contrast.test.ts`, WCAG AA ≥ 4.5:1) für hell und dunkel.

## Phase 3–4 – Editor, Posten, Einstellungen

- **D-034 – Rendern im Browser statt auf einem Server** (Max: kostenlos, erstes Video diese Woche). `BrowserRenderEngine` nutzt WebCodecs über mediabunny: H.264 + AAC, 1080×1920, 30 fps, 4 Mbit/s, Untertitel werden auf ein Canvas gezeichnet, Querformat wird mittig auf 9:16 zugeschnitten. Rohclips verlassen das Gerät nicht (schnell, datensparsam, keine 50-MB-Upload-Grenze für 4K-Clips); hochgeladen wird nur das fertige Video in den privaten Bucket `renders`. Max. 90 s, damit die Datei unter dem 50-MB-Limit des Free-Plans bleibt. Nach einem Neuladen der Seite müssen Clips neu gewählt werden (Zuordnung über Name + Größe). Server-Rendering (FFmpeg-Worker) kann später dieselbe `RenderEngine`-Schnittstelle erfüllen, z. B. für Hermes-Agents.
- **D-035 – App-Schlüssel in der App pflegbar** (Max). Werte liegen verschlüsselt im Supabase Vault (`app:<name>`), Clients sehen nur Name + letzte 4 Zeichen (`app_secrets`). Setzen/Löschen über `set_app_secret`/`delete_app_secret` nur für Admins (`app_admins`), Lesen im Klartext nur `service_role` (`get_app_secret`). Edge Functions nehmen zuerst Function-Secrets (Env), dann den Vault. Erster registrierter Nutzer wird automatisch Admin (Bootstrap); weitere Admins per SQL.
- **D-036 – Posten:** Instagram über die „Instagram API mit Instagram-Login" (kein Facebook-Seiten-Zwang, Creator- oder Business-Konto nötig; im Entwicklungsmodus für Konten mit App-Rolle ohne App-Review). OAuth-State ist HMAC-signiert, Rücksprung nur auf `APP_ORIGINS` oder localhost. Tokens liegen getrennt in `social_tokens` (nur service_role), werden 7 Tage vor Ablauf erneuert. Reels werden per signierter Storage-URL übergeben, der Status wird vom Client alle 5 s abgefragt (keine langen Function-Laufzeiten). TikTok und YouTube stellen API-Uploads nicht geprüfter Apps nur privat ein, daher bis zum Audit: Teilen-Menü (Web Share API mit Datei, sonst Download) + Caption in die Zwischenablage + „Als gepostet markieren" fürs Log.
- **D-037 – Automatische Untertitel per Gemini** (`Transcriber`-Adapter, Edge Function `transcribe`). Der Browser schickt nur eine 16-kHz-Mono-WAV-Spur des Schnitts (≈ 32 KB/s); Zeiten beziehen sich direkt aufs fertige Video. Ohne Key: manuelle Untertitel.
- **D-038 – Alle Edge Functions mit `verify_jwt = false` und eigener Prüfung** (Nutzer-JWT per `auth.getUser`, Cron-Secret bzw. signierter OAuth-State), wie D-023.

## Abhängigkeiten (je ein Satz Begründung)

| Paket                                                                                                            | Warum                                                                             |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| expo, react, react-native, react-dom, react-native-web                                                           | Basis für iOS/Android/Web aus einem Codebase.                                     |
| expo-router, expo-linking, expo-constants, react-native-screens, react-native-safe-area-context, expo-status-bar | Dateibasiertes Routing inkl. Deep Links; von Expo Router vorausgesetzt.           |
| @supabase/supabase-js                                                                                            | Offizieller Client für Auth und Datenbank.                                        |
| @react-native-async-storage/async-storage                                                                        | Session-Speicher auf iOS/Android (Web nutzt localStorage).                        |
| react-native-url-polyfill                                                                                        | Von supabase-js auf React Native benötigte URL-API.                               |
| @tanstack/react-query                                                                                            | Server-State mit Caching, Lade- und Fehlerzuständen.                              |
| zod                                                                                                              | Validierung von Formularen und Umgebungsvariablen (später LLM-JSON).              |
| i18next, react-i18next, expo-localization                                                                        | Zentrale Übersetzungen und Gerätesprache (D-005).                                 |
| @expo/vector-icons                                                                                               | Tab- und Status-Icons ohne eigene Assets.                                         |
| eslint, eslint-config-expo, eslint-config-prettier, prettier                                                     | Lint/Format nach Expo-Standard ohne Regelkonflikte.                               |
| vitest                                                                                                           | Schnelle Unit-Tests für reine Logik.                                              |
| @playwright/test, serve                                                                                          | Web-Smoke-Tests gegen den Produktions-Build (D-017).                              |
| supabase (CLI)                                                                                                   | Lokaler Stack, Migrationen, pgTAP-Tests, Typgenerierung (D-006).                  |
| mediabunny                                                                                                       | Videoschnitt im Browser über WebCodecs, ohne Server und ohne FFmpeg-WASM (D-034). |
| @mediabunny/aac-encoder                                                                                          | AAC-Ton auch in Browsern ohne eingebauten AAC-Encoder (Firefox, Linux).           |
| @types/node (dev)                                                                                                | Typen für den E2E-Test, der das gerenderte Video mit ffprobe prüft.               |
| expo-linear-gradient                                                                                             | Neon-Verläufe für Buttons und Karten im Video-Look (D-041).                       |

## Phase 2 – Tägliche Ideen

- **D-021 – Geteilte Ideen-Logik in `supabase/functions/_shared/ideas`.** Reines TypeScript mit `.ts`-Imports, läuft in Deno (Edge Function) und unter Vitest (Node). Zod kommt über `deno.json`-Import-Map bzw. `node_modules`.
- **D-022 – `IdeaGenerator`: Gemini als erste LLM-Implementierung, Demo-Generator als kostenloser Fallback.** Ohne `GEMINI_API_KEY` oder bei ungültiger LLM-Antwort liefert ein vorlagenbasierter Generator 3 gültige Ideen (`generator = 'demo'`/`'demo-fallback'`), damit die App nie leer bleibt. Modell per `GEMINI_MODEL` änderbar. Claude-Implementierung folgt, sobald ein Budget freigegeben ist.
- **D-023 – Auth der Edge Function `generate-daily-ideas`: Cron-Secret oder Nutzer-JWT** (`verify_jwt = false`, eigene Prüfung). Cron erzeugt für alle Nutzer mit abgeschlossenem Onboarding, ein Nutzer nur für sich. Idempotent pro Tag (Unique-Constraint), daher max. ein LLM-Aufruf pro Nutzer und Tag – das ist zugleich das Rate-Limit.
- **D-024 – Start-Referenzen sind Hashtag-/Explore-Seiten, keine erfundenen Video-Links.** Konkrete virale Videos müssen kuratiert werden (Admin-Pflege bzw. eigene Links der Nutzer); `TODO(phase-2)` in der Migration. Eigene Referenzen eines Nutzers haben Vorrang.
- **D-025 – Cron-Secret wird per Migration zufällig im Supabase Vault erzeugt.** Kein manuelles Secret-Handling; die Edge Function prüft es über `verify_cron_secret()` (nur service_role). Einzige manuelle Einstellung: Vault-Secret `clippilot_functions_url`.
- **D-026 – Cron täglich 04:00 UTC**, damit die Ideen ganzjährig spätestens um 06:00 deutscher Zeit da sind (Winter 05:00, Sommer 06:00; von Max so gewünscht); Ideen-Datum in `Europe/Berlin`. Neue Nutzer bekommen ihre ersten Ideen sofort nach dem Onboarding (App ruft die Function einmal auf).
- **D-027 – Deep Links:** Instagram (`instagram://media|tag|user`), YouTube (`vnd.youtube://<id>`), TikTok nur per https-App-Link. Native: erst App-Schema, sonst https; Web: neuer Tab (Universal Links öffnen auf dem Handy die App).
- **D-028 – `expo-clipboard`** für „Skript/Caption kopieren" – offizielles Expo-Modul für alle Plattformen.
- **D-029 – Lokaler Test der Edge Function auch per Deno direkt** (`deno run -A supabase/functions/generate-daily-ideas/index.ts`), falls die lokale Edge Runtime keinen Internetzugang hat.
- **D-030 – Dunkles, kreatives Design als einziges Theme** (Max, 2026-12-15). Hintergrund #0B0B12, Akzent Violett #A78BFA; `useTheme` liefert immer Dark, die helle Palette bleibt für später erhalten. Kontraste per Test (WCAG AA) abgesichert.
- **D-031 – Beispielvideos automatisch und kostenlos über die YouTube Data API v3** (Max: „automatisch kostenlos, erstmal nur für mich"). `YouTubeShortsViralSource` sucht die meistgesehenen Shorts der letzten 30 Tage zur Nische (Free-Kontingent 10.000 Einheiten/Tag, 1 Suche = 100 → ca. 100 Nutzer/Tag). Instagram und TikTok haben keine kostenlose Such-API, dort bleiben kuratierte Hashtag-Seiten. `CombinedViralSource`: bis zu 2 YouTube-Treffer, Rest aus der Tabelle; fällt YouTube aus, greift nur die Tabelle. Aktiv, sobald `YOUTUBE_API_KEY` als Function-Secret gesetzt ist. Vor dem Launch auf Skalierbarkeit prüfen (Kontingent, ggf. Caching pro Nische).
- **D-032 – Gehostetes Projekt `mcpaiopgxzddlwluyyzi` (Frankfurt) wurde per Supabase-MCP eingerichtet.** Die Migrationsdateien tragen deshalb exakt die Versionsnummern der gehosteten Migrationstabelle, damit `supabase db push` im Deploy nichts doppelt ausführt.
- **D-033 – `handle_new_user()` nicht per RPC aufrufbar** (`revoke execute … from public, anon, authenticated`), Befund des Supabase Security Advisors. Trigger feuern trotzdem, weil die Rechte nur beim Anlegen des Triggers geprüft werden.

## Neuer Plan (2026-12-16, von Max freigegeben)

- **D-039 Mehrere Marken pro Nutzer.** Nische, Zielgruppe, Plattformen und Posting-Häufigkeit liegen in `brands`, nicht mehr in `profiles`. `profiles.active_brand_id` bestimmt, welche Ideen, Videos und Posts die App zeigt. Tagesideen entstehen pro Marke. Bestehende Profile wurden in der Migration zu einer ersten Marke.
- **D-040 Tarif-Grundgerüst ohne Bezahlung.** `plans` (free, pro, studio) mit Limits als JSON, `profiles.plan` ist für Nutzer nicht änderbar. Limits prüft die Datenbank (`plan_limit`, Trigger `enforce_brand_limit`); Admins sind unbegrenzt. Bezahlung kommt erst nach Max' Freigabe.
- **D-041 Dunkler, bildstarker Video-Look.** Basis bleibt #0B0B12 und Violett #A78BFA, dazu Neon-Pink und -Cyan als Akzente und ein Violett-Pink-Verlauf für Haupt-Buttons. Alle Textfarben erfüllen WCAG AA (contrast.test.ts).
- **D-042 Onboarding in 4 Fragen.** Nische, Zielgruppe, Plattformen, Häufigkeit; Details (Alter, Tonalität, Interessen) später im Profil. Der gleiche Assistent legt weitere Marken an.
- **D-043 Nische statt Marke in der Oberfläche, Konten pro Nische** (Max, 2026-12-16). Technisch bleibt es die Tabelle `brands`. Neu ist `brand_accounts`: ein Handle je Plattform (Instagram, TikTok, YouTube, Snapchat) pro Nische, ohne Tokens; API-Verbindungen bleiben in `social_accounts`. Snapchat wird nur hinterlegt und nicht vorausgewählt, Posten erst nach Freigabe der Snap Public Profile API (Max: „Nur Konto hinterlegen").
- **D-044 Instagram-Reel auf der Ideen-Kachel über den offiziellen Embed-Player** (Max wählte „Instagram-Reel eingebettet"). Instagram erlaubt kein stummes Autoplay, das Reel startet per Tipp. Quelle sind eigene Vorbild-Reels pro Nische (`viral_references.brand_id`), später zusätzlich Gemini-Websuche. Nur im Web; die native App bekommt dafür eine WebView (TODO(phase-9)).
- **D-045 Formate: 1 von 3 Tagesideen ist der nächste Part** (Max). `brand_formats` (Name, fester Einstieg, Stil, Anzahl Parts, nächster Part, aktiv). Das älteste aktive Format einer Nische liefert Idee 1; danach wird `next_part` weitergezählt und beginnt nach dem letzten Part wieder bei 1. Ideen merken sich `format_id` und `format_part`.
