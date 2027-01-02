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
- **D-017 – Playwright gegen den statischen Build (`serve -s dist`).** Seit D-095 laufen in der CI alle Browser-Tests gegen ein lokales Supabase.
- **D-018 – Migrationen werden nach grüner CI auf `main` automatisch per `supabase db push` angewendet.** Ein Weg in die Produktion, keine manuellen SQL-Änderungen im Dashboard.
- **D-019 – Storage-Bucket, Rate-Limits, Idempotency-Keys noch nicht angelegt.** Gehören zu Phase 3 (Upload) bzw. Phase 5 (Agent-API).
- **D-020 – Farbpalette mit automatischem Kontrasttest** (`src/theme/contrast.test.ts`, WCAG AA ≥ 4.5:1) für hell und dunkel.

## Phase 3–4 – Editor, Posten, Einstellungen

- **D-034 – Rendern im Browser statt auf einem Server** (Max: kostenlos, erstes Video diese Woche). `BrowserRenderEngine` nutzt WebCodecs über mediabunny: H.264 + AAC, 1080×1920, 30 fps, 4 Mbit/s, Untertitel werden auf ein Canvas gezeichnet, Querformat wird mittig auf 9:16 zugeschnitten. Rohclips verlassen das Gerät nicht (schnell, datensparsam, keine 50-MB-Upload-Grenze für 4K-Clips); hochgeladen wird nur das fertige Video in den privaten Bucket `renders`. Max. 90 s, damit die Datei unter dem 50-MB-Limit des Free-Plans bleibt. Nach einem Neuladen der Seite müssen Clips neu gewählt werden (Zuordnung über Name + Größe). Server-Rendering (FFmpeg-Worker) kann später dieselbe `RenderEngine`-Schnittstelle erfüllen, z. B. für Hermes-Agents.
- **D-035 – App-Schlüssel in der App pflegbar** (Max). Werte liegen verschlüsselt im Supabase Vault (`app:<name>`), Clients sehen nur Name + letzte 4 Zeichen (`app_secrets`). Setzen/Löschen über `set_app_secret`/`delete_app_secret` nur für Admins (`app_admins`), Lesen im Klartext nur `service_role` (`get_app_secret`). Edge Functions nehmen zuerst Function-Secrets (Env), dann den Vault. Erster registrierter Nutzer wird automatisch Admin (Bootstrap); weitere Admins per SQL.
- **D-036 – Posten** (TikTok/YouTube ersetzt durch D-055, Instagram durch D-057)**:** Instagram über die „Instagram API mit Instagram-Login" (kein Facebook-Seiten-Zwang, Creator- oder Business-Konto nötig; im Entwicklungsmodus für Konten mit App-Rolle ohne App-Review). OAuth-State ist HMAC-signiert, Rücksprung nur auf `APP_ORIGINS` oder localhost. Tokens liegen getrennt in `social_tokens` (nur service_role), werden 7 Tage vor Ablauf erneuert. Reels werden per signierter Storage-URL übergeben, der Status wird vom Client alle 5 s abgefragt (keine langen Function-Laufzeiten). TikTok und YouTube stellen API-Uploads nicht geprüfter Apps nur privat ein, daher bis zum Audit: Teilen-Menü (Web Share API mit Datei, sonst Download) + Caption in die Zwischenablage + „Als gepostet markieren" fürs Log.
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
- **D-046 (ersetzt durch D-066) DEMO-Schalter im Heute-Tab** (Max, nur für Entwicklung). `enable_demo()` legt eine eigene Demo-Nische mit Konten, Format, Ideen, Vorlagen und Posts an und merkt sich die vorherige Nische in `profiles.demo_return_brand_id`; `disable_demo()` stellt sie wieder her und löscht alle Demo-Daten. Demo-Nischen (`brands.is_demo`) zählen nicht zum Tarif-Limit, können von Nutzern nicht selbst angelegt werden und bekommen keine täglichen Ideen. Die App startet ohne Nische.
- **D-047 Jede Idee hat ein virales Vorlagen-Video** (`idea_references.is_source`, höchstens eins pro Idee) mit Kennzahlen (Aufrufe, Likes, Kommentare, Shares). Der Prompt verlangt: Idee i basiert auf Vorlage i (Hook, Aufbau, Schnitt). Die Kachel zeigt das Vorlagen-Video und die Kennzahlen statt beliebiger Standard-Reels.
- **D-048 Instagram-Vorlagen über Apify** (Max wählte „Scraping-Dienst (Apify)", 2026-12-16). Offizieller Actor `apify/instagram-reel-scraper` hinter dem Adapter `ApifyReelSource`; Ziele sind die Vorbild-Creator bzw. -Reels der Nische, höchstens 6 Konten × 5 Reels pro Nische und Tag (Gratis-Guthaben ca. 5 $/Monat). Ranking: Aufrufe im Verhältnis zum Median des Creators × log10(Aufrufe), Shares als Bonus, ein Reel pro Creator. Token als App-Schlüssel `apify_token` im Vault. Risiko: Scraping verstößt gegen Metas Nutzungsbedingungen und kostet nach dem Gratis-Kontingent Geld; vor dem Launch neu bewerten (offizielle Business Discovery API liefert Aufrufe/Likes/Kommentare ohne Shares). Feldzuordnung ist tolerant und wird beim ersten echten Lauf geprüft (TODO(phase-7)).
- **D-049 Vorlagen-Video läuft als Kachel-Hintergrund** (Max, 2026-12-16: „statt einfarbiger Kacheln die Videos sehen"). Apify liefert `videoUrl` und `displayUrl`; Instagram-CDN-Links laufen ab und blockieren fremde Seiten, deshalb kopiert die Tages-Function Video (bis 20 MB) und Vorschaubild in den öffentlichen Bucket `reel-media` (nur service_role schreibt, 14 Tage aufbewahrt, danach gelöscht). `idea_references.video_url`/`thumbnail_url`; die Kachel spielt das Video stumm in Schleife mit dunklem Verlauf für die Lesbarkeit, bei „Bewegung reduzieren" nur das Vorschaubild. Ohne Kopie bleibt der Embed-Player bzw. Verlauf. Native App: Vorschaubild, Video per expo-video TODO(phase-9).
- **D-050 Ersatz-Bild/-Video zur Nische statt Farbfläche** (Max, 2026-12-16). Gibt es kein Vorlagen-Video, sucht die Tages-Function pro Idee ein Stock-Motiv: zuerst Pexels-Videos im Hochformat (kostenlose API, optionaler Schlüssel `pexels_api_key`), sonst CC-Fotos von Openverse (ohne Schlüssel, kommerziell nutzbar, Namensnennung auf der Kachel). Suchbegriff ist das neue Ideen-Feld `visualQuery` (englische Stichwörter vom Generator), ersatzweise die Nische. Gespiegelt in `reel-media` wie D-049, gespeichert in `daily_ideas.cover_*`. Ruft die App die Function auf (z. B. nach dem DEMO-Schalter), rüstet sie fehlende Bilder der aktiven Nische nach.

- **D-051 Eigene Nutzung ohne Store: PWA auf GitHub Pages** (Max, 2026-12-17). Die Web-App läuft unter `https://maxxstm.github.io/clippilot/` (Deploy per GitHub Actions mit `upload-pages-artifact` + `deploy-pages`) und wird auf dem Pixel über „Zum Startbildschirm hinzufügen“ wie eine App genutzt; kostenlos, kein Store nötig. Basis-Pfad über `EXPO_PUBLIC_BASE_PATH` (`app.config.js` → `experiments.baseUrl`), Manifest mit relativen Pfaden, `404.html` als SPA-Fallback. Kein `SUPABASE_ACCESS_TOKEN` in GitHub (Max' Wunsch): Migrationen und Edge Functions kommen über den Supabase-MCP-Connector (Functions als esbuild-Bundle), der `migrate`-Job überspringt sich ohne Token. `safeReturnUrl` akzeptiert erlaubte Einträge mit Pfad. Manuell im Dashboard: Site URL `https://maxxstm.github.io/clippilot` und Redirect URL `https://maxxstm.github.io/clippilot/**`.
- **D-052 Umzug auf Max' eigenes Supabase-Projekt `mzivmfnscntoktlbmkpu`** (Max, 2026-12-19). Das bisherige Projekt `mcpaiopgxzddlwluyyzi` lag in einem fremden Supabase-Konto, auf das Max im Dashboard keinen Zugriff hat. Neu aufgebaut per Supabase-MCP in seiner Organisation (Frankfurt, Free): alle Migrationen (Dateien auf die neuen Remote-Versionen umbenannt, vgl. D-032), Vault-Eintrag `clippilot_functions_url`, alle 5 Edge Functions als esbuild-Bundle (`verify_jwt` aus, D-023). Keine Daten übernommen (nur Testdaten). App-Schlüssel (Gemini, YouTube, Apify, Pexels, Instagram) müssen in der App neu eingetragen werden; Secret `APP_ORIGINS` (für Instagram-Login) fehlt noch.
- **D-053 Längere Setup-Texte** (Max, 2026-12-25). Nische 120 → 500, Zielgruppe 1000 → 4000, Tonalität 120 → 500 Zeichen; Interessen/Schmerzpunkte bis 30 Einträge à 300 Zeichen statt stillem Abschneiden bei 60. Lange Felder nutzen `limit` (Zähler + Fehlermeldung) statt `maxLength`, damit eingefügter Text nicht unbemerkt gekürzt wird. Bei Aufzählungen („- …“, „1. …“) ist jede Zeile ein Eintrag, Kommas bleiben erhalten. Anzeigename und YouTube-Suche verwenden nur den ersten Satz der Nische (max. 60 Zeichen).
- **D-054 Geführtes Setup in 6 Schritten statt 4 Textfragen** (Max, 2026-12-25; ersetzt D-042). Ziel, Nische, Zielgruppe, Probleme, Stil, Plattformen/Rhythmus/Sprache, fast alles per Tipp mit Vorauswahl; Pflicht sind nur Nische, Zielgruppe (Gruppe oder Text) und eine Plattform. Danach zeigt der Heute-Tab sofort die erste fertige Idee. Abkürzung „Ich habe schon einen Text“: Überschriften wie „1. Nische“ erkennt die App selbst (`parseSetupText`), die Edge Function `setup-assistant` (Gemini) ergänzt den Rest und schlägt Probleme der Zielgruppe vor. Ohne Gemini-Key gibt es feste Vorschläge pro Thema. Neue Angaben (`goal`, `content_pillars`, `camera_style`, `audience_groups`, `audience_region`, `extra_notes`) liegen in `brands` und fließen in den Ideen-Prompt. Kostenbremse: 20 KI-Setup-Aufrufe pro Nutzer und Tag (`ai_usage`, `consume_ai_quota`, nur service_role). Beispiel-Ideen lassen sich per „Neu erstellen“ durch KI-Ideen ersetzen, solange sie unberührt sind. Der Demo-Generator kürzt lange Profil-Texte, sonst scheiterte er seit D-053 an den Längengrenzen. Bedienelemente nutzen `aria-*` statt `accessibilityState`, weil react-native-web Letzteres ignoriert.
- **D-055 Geführtes Verbinden und eigene Anbindungen für Instagram, TikTok und YouTube** (Max, 2026-12-26). Ein Schritt pro Bildschirm, Direktlinks, Schlüssel werden vor dem Speichern beim Anbieter geprüft, jeder Fehler hat eine konkrete Hilfe. Einen fremden Posting-Dienst (geprüft: Zernio) hat Max abgelehnt, weil die App monetarisiert werden soll: Die Anbindungen sind eigener Code gegen die offiziellen APIs.
  - **Zwei Rollen:** Der Betreiber (Admin) legt den Entwickler-Zugang je Plattform einmal an; alle anderen Nutzer sehen nur die Anmeldung.
  - **Instagram:** Anmeldung seit D-057 über Metas Unified Login. Eigene Konten gehen ohne App Review, Konten von Kunden brauchen App Review und Business-Verifizierung.
  - **TikTok:** Content Posting API mit `video.upload`. Das Video landet als Entwurf im TikTok-Posteingang (`posts.status = 'draft'`), gepostet wird dort mit einem Tipp; die Caption liegt in der Zwischenablage. Das geht schon in der Sandbox (bis zu 10 eigene Konten). Direktes öffentliches Posten braucht das TikTok-Audit.
  - **YouTube:** Data API, resumierbarer Upload in 8-MB-Stücken. Seit 2. November 2026 sind Uploads aus nicht verifizierten Projekten nicht mehr auf „privat“ beschränkt. Der OAuth-Client läuft im „Personal mode“ (nur das eigene Google-Konto, kein Ablauf nach 7 Tagen). Für Kunden braucht es einen neuen externen Client mit Google-Verifizierung, der Modus lässt sich nicht umstellen.
  - **Snapchat:** nur Teilen-Menü, es gibt keine offene Posting-API.
  - **Technik:** eine Weiterleitungs-Adresse für alle (`social-connect`), die Plattform steckt im signierten State. `publish-post` ersetzt `publish-instagram`. Refresh-Tokens liegen in `social_tokens`. Trennen läuft über den Server, damit das Konto auch beim Anbieter abgemeldet wird. `APP_ORIGINS` ist optional, Standard ist die GitHub-Pages-Adresse.
  - **Offen:** Geprüft nur mit simulierten Plattformen; der erste Lauf mit echten Konten steht aus.
- **D-056 Eigenes Design-System „Licht“ für die ganze App** (Max, 2026-12-26; ersetzt D-030 und D-041 bei Farben und Stil, dunkel und bildstark bleibt). Warmes Fast-Schwarz, Apricot als einzige Aktionsfarbe, drei Tageslichter für die drei Ideen, Sucher-Ecken als Erkennungszeichen. Regeln, Bausteine und Audit: `docs/DESIGN.md`.
  - **Aufbau:** Hauptaktion fest am unteren Rand, Gruppen als Listen, Anleitungen Schritt für Schritt, „Nische bearbeiten“ in drei Bereichen, ab 900 px Seitenleiste und drei Ideen nebeneinander.
  - **Unverändert:** Datenmodell, Schnittstellen, Login, Rendern und Posten.
  - **Neue Pakete:** `expo-font` lädt eigene Schriften auf allen Plattformen; `@expo-google-fonts/funnel-display` und `@expo-google-fonts/funnel-sans` liefern sie lokal mit (OFL, kostenlos, kein Aufruf bei Google).
- **D-057 Instagram über Metas „Unified Login“, Einrichtung neu geführt** (Max, 2026-12-27: „Einrichtung & Verbindung einwandfrei“). Anlass: Der Meta-Link führte auf eine Fehlerseite. Dahinter lag mehr: Seit Ende Oktober 2026 lassen sich neue Meta-Apps nicht mehr mit der „Instagram API mit Instagram-Login“ einrichten, die alte Anleitung und Anbindung konnten für neue Apps also nicht funktionieren.
  - **Anbindung:** Facebook Login for Business mit gespeicherter Konfiguration (`config_id`), Token und Posten über `graph.facebook.com` v26.0. Man kann sich weiter mit dem Instagram-Konto anmelden, eine Facebook-Seite ist nicht nötig, ein Business-Portfolio schon. Der Zugriff läuft standardmäßig nicht ab, das Erneuern entfällt. Neuer App-Schlüssel `instagram_config_id`. Konten der alten Anmeldung gab es noch keine.
  - **Einrichtung:** Statt drei Werten kopiert man die „Login URL“ und den Geheimcode; App-ID, Konfiguration und Weiterleitung liest und prüft die App selbst.
  - **Links:** Start auf der öffentlichen Meta-Seite, weil die Registrierung ohne Anmeldung nur eine Fehlerseite zeigt. Jeder externe Link lässt sich kopieren, falls eine installierte App ihn abfängt. Der Assistent merkt sich die Stelle in `localStorage` (keine Schlüssel).
  - **Öffentliche Seiten:** `public/datenschutz.html` und `public/nutzung.html`, weil TikTok beide Adressen verlangt. Sachliche Entwürfe, vor dem Verkauf der App rechtlich prüfen und um ein Impressum ergänzen (TODO(phase-6)).
  - **Offen:** Der Ablauf ist mit simuliertem Meta gegen echte Functions und Datenbank geprüft, noch nicht mit einem echten Konto.
- **D-058 Farbwelt Schwarz, Weiß und Magenta** (Max, 2026-12-27; ändert die Farben aus D-056, Aufbau bleibt). Apricot gefiel nicht mehr, reines Königsblau wirkte langweilig. Aus acht Entwürfen an echten Bildschirmen (sieben nach Sanzo Wada, „A Dictionary of Color Combinations“) hat Max diesen gewählt.
  - Magenta `#E5007D` mit weißer Schrift für Knöpfe, Rahmen, Schalter und Fortschritt. Als Schrift auf Schwarz erreicht der Ton keine 4,5:1, dafür gibt es `highlight` `#FF5CB3`.
  - Ausgewähltes liegt auf Grau mit Magenta an Rahmen oder Symbol, Hinweise sind neutral grau. Grün und Rot bleiben für Erfolg und Fehler.
  - Die drei Ideen unterscheiden sich durch Magenta, Graphit und Silber. App-Symbol und öffentliche Seiten sind angepasst.
- **D-059 Weiß heißt „hier ausfüllen“** (Max, 2026-12-27). Zwischenstand mit weißen Karten, Listen und weißer Navigation war zu unruhig. Weiß sind nur noch Eingabefelder, alles andere bleibt dunkel. Auswahl per Tippen (Chips, Zeilen, Schalter) ist kein Ausfüllen und bleibt dunkel mit Magenta.
  - Alle Textknöpfe sind magenta: gefüllt für die Hauptaktion, dunkles Magenta für zweitrangige, helles Magenta als Schrift. Ausnahmen: Löschen (rot) und runde Symbolknöpfe (grau).
- **D-060 Echte Motive auf jeder Heute-Karte** (Max, 2026-12-27; ergänzt D-050). Die Karten blieben einfarbig, weil die Bildsuche den ganzen deutschen Nischen-Text verwendete.
  - `visualQueries` übersetzt die Nische in kurze englische Szenen je Thema, verschieden pro Karte und Tag; das Motiv der KI (`visualQuery`) hat Vorrang. Kein Motiv erscheint am selben Tag doppelt, nicht ladbare Treffer werden übersprungen.
  - Reihenfolge: Pexels-Loop (kostenloser Schlüssel), sonst gemeinfreies Foto (CC0/PDM) von Openverse. Lizenzen mit Bearbeitungsverbot oder Weitergabepflicht sind raus, weil die Karte zuschneidet und die App verkauft werden soll.
  - Fehlen Motive, lädt „Heute“ sie im Hintergrund nach. Pexels wird auf der Karte genannt und im Idee-Detail verlinkt.
  - Loops fremder Reels (D-049) brauchen weiterhin einen Apify-Schlüssel. Vor dem Verkauf an Kunden entfernen oder Rechte klären.
- **D-061 Apify fest eingebaut: tägliche Trend-Suche** (Max, 2026-12-27; ersetzt den direkten Aufruf aus D-048). Neue Function `research-trends`, Cron 03:30 UTC, eine halbe Stunde vor den Tagesideen.
  - Quelle: offizielle Actors `apify/instagram-hashtag-scraper` (bis zu 3 Suchbegriffe × 6 Reels) und `apify/instagram-reel-scraper` (bis zu 4 Vorbild-Creator × 3). Vorher brauchte es Vorbild-Creator, jetzt reicht die Nische. Suchbegriffe kommen aus `brands.trend_tags`, sonst aus der Nische (`trendTags`).
  - Kosten: höchstens ein Lauf pro Nische und Tag (`claim_trend_run`), höchstens 0,06 $ pro Aufruf (setzt Apify selbst durch), Stopp bei 4,50 $ im Kalendermonat über alle Nutzer. Rechnerisch rund 2,40 $ im Monat für eine Nische. Bricht ein Lauf unklar ab, bleibt die Reservierung gebucht.
  - `includeSharesCount` gibt es nur im Bezahltarif, das Transkript kostet pro Minute extra. Beides ist aus; den gesprochenen Text der gespiegelten Loops holt unser `GeminiTranscriber`.
  - Verwendung: Vorlage und Loop der drei Tagesideen; Tagesideen ohne Video bekommen nachträglich einen Loop als „Virales Beispiel“ (`is_source = false`, weil die Idee nicht daraus entstand); Seite „Trends“ mit Reels, wiederkehrenden Hashtags, Sounds, „Eigene Idee daraus machen“ und „Creator als Vorbild merken“.
  - Speicher: Vorschaubilder aller 12 Reels, Videos nur der besten 4, nach 14 Tagen gelöscht.
  - Rechte: Kopien fremder Reels sind für den Eigengebrauch gedacht. Vor dem Verkauf klären oder mit dem Function-Secret `REEL_LOOPS=off` abschalten; dann zeigen die Karten wieder lizenzierte Motive (D-060).
  - Bisher nur mit nachgebauten Apify-Antworten getestet, nicht mit einem echten Token.
- **D-062 Eigene 3D-Loops auf der Anmeldeseite** (Max, 2026-12-27: Loops zeigen, „so dass ich keine rechtlichen Probleme bekomme“). Die Seite ist öffentlich, deshalb dort nie fremde Reels. Die drei Loops (`apps/mobile/public/loops`: schneiden, aufnehmen, posten) sind selbst in Blender modelliert und gerendert, ohne Personen, Marken, Musik oder Stockmaterial. Stumm, mit Standbild bei „Bewegung reduzieren“.
- **D-063 Reels in der App ansehen** (Max, 2026-12-27: Kacheln blieben einfarbig, Videos nur über Instagram). Erster echter Suchlauf: Die Hashtag-Suche von Apify lieferte 18 Treffer, gespeichert waren nur Link, Likes und Text, ohne Video, Bild und Aufrufe.
  - Zweiter Schritt: Der Reel-Actor holt Video, Bild und Aufrufe pro Link nach (höchstens 12 Ergebnisse am Tag, zusammen rund 0,08 $ pro Nische und Tag, Monatsgrenze 4,50 $ bleibt).
  - Nur echte Reichweite: mindestens 10.000 Aufrufe oder 300 Likes. Gibt es aus 60 Tagen weniger als 6 solche Reels, dürfen sie bis zu 180, dann 365 Tage alt sein. Reels ohne Aufrufzahl werden aus den Likes geschätzt und stehen nicht mehr automatisch oben.
  - Player (`ReelPlayer`, `ReelViewer`): eigene Kopie mit Ton, für die besten 6 Reels pro Tag; sonst Instagrams offizieller eingebetteter Player. Link zum Profil und zum Original bleibt überall.
  - Fehler beim Kopieren stehen jetzt im Log. WebP-Vorschaubilder sind im Bucket erlaubt.
  - Nicht prüfbar aus der Entwicklungsumgebung: echte Apify-Antworten und das Aussehen von Instagrams Player.
- **D-064 Erst das Reel, dann die Idee; Merken und Planer** (Max, 2026-12-27). Ein Tipp auf eine Ideen-Karte öffnet das Vorbild-Reel mit vier Zahlen, Knopf zu Instagram und „Zur Idee“; ohne abspielbares Reel öffnet sich die Idee direkt.
  - Aufrufe, Likes, Kommentare und Shares stehen immer da, unbekannte als „k. A.“. Shares liefert Apify nur im Bezahltarif (`includeSharesCount`); sobald sie kommen, werden sie gespeichert (`trend_reels.share_count`).
  - Eine Tabelle `content_plan` für beides: ohne Tag = gemerkt, mit Tag = im Kalender. Sie nimmt Ideen, Reels und eigene Notizen auf. Neuer Tab „Planer“ (Kalender und Gemerkt).
  - Fehlerbehebung Trend-Suche: Die Spracherkennung lief vor dem Speichern und riss bei überlastetem Gemini das Zeitlimit der Function, alle Treffer waren verloren. Jetzt wird erst gespeichert und angehängt, der Text folgt im Hintergrund und hört beim ersten Fehler auf. Die Kosten eines früheren Versuchs am selben Tag bleiben gebucht.
- **D-065 Beiträge zur geplanten Zeit automatisch posten.** `posts.status = 'planned'` mit `scheduled_at`; `pg_cron` schaut jede Minute in der Datenbank nach und ruft `publish-post` nur, wenn etwas ansteht. `claim_due_posts` übernimmt jeden Beitrag genau einmal. Über sechs Stunden verspätete Beiträge gehen nicht mehr raus. Sofort posten streicht den Termin, damit nichts doppelt erscheint. TikTok landet auch geplant im Posteingang (D-055).
- **D-066 (ersetzt durch D-083) Demo-Modus entfernt** (Max, 2026-12-27, ersetzt D-046). Der Schalter ist weg, die App blendet Demo-Nischen überall aus (`brands.is_demo`). Die Migration löscht bewusst nichts, damit das Update gefahrlos und ohne Rückfrage der Datenbank läuft. Alte Demo-Daten, `enable_demo()`, `disable_demo()` und `profiles.demo_return_brand_id` liegen ungenutzt in der Datenbank, TODO(phase-5): mit Max' Bestätigung entfernen.
- **D-067 Instagram mit einem einzigen Schlüssel verbinden** (Max kam 2026-12-27 im Meta-Dashboard nicht weiter). Der Betreiber erzeugt bei „Generate access tokens“ ein Token für das eigene Konto und fügt nur dieses ein. Weiterleitungs-Adresse, Konfiguration, Login URL und App-Geheimcode entfallen.
  - Der Server prüft das Token bei Meta (Konto und Posting-Erlaubnis über `content_publishing_limit`) und speichert erst dann. Er kennt beide Token-Arten: `graph.facebook.com` (`instagram_unified`) und `graph.instagram.com` (`instagram_token`, 60 Tage, wird beim Posten verlängert; ohne Post in dieser Zeit neu verbinden).
  - Typische Verwechslungen (App-ID, Geheimcode, Link) fallen schon beim Einfügen auf. Jeder Schritt zeigt den gesuchten Knopf und hat bei Bedarf „Ich finde das nicht“.
  - Die Anmeldung per Klick (D-057) bleibt im Server und greift, sobald App-ID, Geheimcode und Konfiguration unter „Weitere Schlüssel“ hinterlegt sind. Sie ist für Kundenkonten nötig.
  - Offen: Meta beschreibt weder Laufzeit noch Rechte des neuen Tokens. Nur mit nachgebauten Antworten getestet, nicht mit einem echten Konto.
- **D-068 Trends zeigen nur bewiesene Reichweite** (Max, 2026-12-27: „Die Zahlen sollen beweisen, dass dieses Format funktioniert“; ersetzt Quelle und Grenzen aus D-061 und D-063). Die Hashtag-Suche sortiert nicht nach Beliebtheit, deshalb kamen Reels mit 100 bis ein paar tausend Likes.
  - Neue Quelle: offizieller Actor `apify/instagram-search-scraper` mit der Suche „popular“ (beliebte Reels zu einem Thema, 2,70 $ pro 1.000 Ergebnisse). Hashtag-Suche entfällt, Vorbild-Creator bleiben.
  - Mindestens 10.000 Likes und, falls bekannt, 100.000 Aufrufe. Versteckte Likes: ab 500.000 Aufrufen. Reels aus 90 Tagen, bei weniger als 6 Treffern aus 365, dann 730 Tagen. Höchstens zwei pro Creator. Lieber wenige Treffer als schwache.
  - Suchbegriffe sind Themen statt Hashtags und wechseln täglich. Schon gezeigte Reels kommen erst wieder, wenn es keine drei neuen gibt. Alte Treffer unter den Grenzen werden beim Lesen ausgeblendet und fallen nach 14 Tagen weg.
  - Kosten: gerechnet 0,10 bis 0,13 $ pro Nische und Tag, die Monatsgrenze von 4,50 $ bleibt. Der neue Actor ist noch nicht mit einem echten Token gelaufen.
- **D-069 Studio wie CapCut oder Edits** (Max, 2026-12-27; ersetzt die Liste mit Clip-Karten aus D-034, Rendern im Browser bleibt).
  - Ein Bildschirm: Livebild, Zeitleiste mit festem Abspielkopf, Werkzeugleiste. Teilen, Kürzen am Griff, Tempo ohne Tonhöhe, Lautstärke, Ausschnitt, Filter, Kopieren, Text, Untertitel (automatisch, auch Wort für Wort), Musik, Sprachaufnahme, Sprechpausen entfernen, Rückgängig.
  - `drawFrame` zeichnet Vorschau und Export, deshalb sieht das fertige Video genauso aus wie die Vorschau. Alles bleibt in `projects.timeline_json`; geteilte Clips teilen sich eine Quelldatei (`src`). Alte Projekte laden weiter.
  - Die Clips liegen in IndexedDB auf dem Gerät und sind nach dem Neuladen noch da. Räumt der Browser sie weg, bittet das Studio um erneute Auswahl, der Schnitt bleibt.
  - Die Idee führt mit „Im Studio umsetzen“ direkt dorthin, mit Szenen und Skript. Den Zwischenschritt „Bin vorbereitet“ gibt es nicht mehr.
  - Eigener Code ohne neue Pakete. Musik bringt der Nutzer selbst mit; eine Bibliothek bräuchte Lizenzen.
- **D-070 Erinnerungen per Web Push** (Max, 2026-12-27). Kein fremder Dienst: Verschlüsselung (RFC 8291) und Absender-Nachweis (RFC 8292) sind eigener Code auf WebCrypto, geprüft mit den Beispielwerten aus dem RFC. Kostenlos.
  - Kennt der Server die Tabelle `notification_settings` noch nicht, blendet die App Hinweis und Menüpunkt aus. So lässt sich die App vor der Migration `studio_push_trends` veröffentlichen.
  - Arten: neue Ideen am Morgen, Einträge aus dem Planer, Ergebnis automatischer Beiträge, abends falls noch nichts gepostet ist. Alles einzeln abschaltbar, zwei Uhrzeiten wählbar, Zeitzone Europe/Berlin.
  - `pg_cron` prüft alle fünf Minuten in der Datenbank und ruft `notify` nur, wenn etwas fällig ist. `notification_log` sorgt dafür, dass jede Erinnerung einmal kommt.
  - Das Schlüsselpaar entsteht beim ersten Gebrauch und liegt im Vault. Adressen sind auf die Push-Dienste von Google, Apple, Mozilla und Microsoft beschränkt.
  - Der Service Worker speichert nichts zwischen, damit neue Versionen sofort ankommen. iPhone: nur vom Startbildschirm aus.
  - Offen: Zustellung über den echten Push-Dienst, aus der Entwicklungsumgebung nicht erreichbar.
- **D-072 Jeder Beitrag hat ein festes Zielkonto; KI-Kennzeichnung** (Max, 2026-12-27). Vorher ging ein Beitrag an das zuletzt aktualisierte Konto der Plattform, bei zwei Instagram-Konten also womöglich an das falsche.
  - `posts.social_account_id` wird beim Anlegen festgelegt. Hochladen, Planen und Statusprüfung nutzen genau dieses Konto. Ist es getrennt oder abgelaufen, scheitert der Beitrag, statt auf ein anderes Konto auszuweichen.
  - Jedes Konto hat eine Sprache (Max, 2026-12-27, statt der Zuordnung zu einer Nische), gewählt im Dropdown unter „Verbindungen“, gespeichert über `set_account_language`. Auswahl (`_shared/social/account.ts`, gleiche Regel in der App unter `features/connect/accounts.ts`): ausdrücklich gewähltes Konto, sonst das einzige in der Sprache der Nische, sonst ein einziges Konto ohne Sprache. Ist es nicht eindeutig, wählt der Nutzer beim Posten; der Server meldet `account_not_assigned`.
  - Geplante Beiträge behalten ihr Konto. `social_accounts.brand_id` bleibt ungenutzt.
  - Mehrere Instagram-Konten an einem Schlüssel: Die App fragt, welches verbunden wird. Bei der Anmeldung per Klick werden alle dort freigegebenen Konten verbunden.
  - `posts.ai_generated` geht als `is_ai_generated` an Instagram und als `containsSyntheticMedia` an YouTube. TikTok-Entwürfe kennen das nicht, die App erinnert daran.
  - Die Logik von `publish-post` liegt in `_shared/social/publishHandler.ts`, damit sie mit einer Datenbank im Speicher testbar ist. Offen: nur mit nachgebauten Antworten von Meta und Google geprüft.
- **D-073 Startanimation und Auswahl der Vorlage** (Max, 2026-12-27). Reihenfolge beim ersten Öffnen: Startanimation, Auswahl, Anmeldung, Setup. „Neue Nische“ öffnet dieselbe Auswahl als Fenster.
  - Aufbau nach Max: zwei Vorlagen oben, „Individuell“ mittig darunter, jede Kachel mit einem Bild der Zielgruppe. Die Bilder sind seit D-147 echte Aufnahmen (`apps/mobile/assets/formats`).
  - Eine Vorlage bringt die Antworten fürs Setup mit (`features/formats/formats.ts`, verkürzt seit D-076). Sie produziert noch keine Videos.
  - Vorlagen (Max, 2026-12-27): „Follow the Money“ und „AI-Hack des Tages“, beide ohne Gesicht und später vollautomatisch gegen Aufpreis. Mit Gesicht nur „Individuell“.
  - Die Auswahl liegt bis zum fertigen Setup auf dem Gerät (AsyncStorage) und übersteht so den Login-Link. Wird der Link in einem anderen Browser geöffnet, fragt das Setup noch einmal.
  - Die Animation läuft bei jedem normalen Öffnen (2,6 s ohne Anmeldung, sonst 1,5 s), während die App darunter lädt. Antippen überspringt sie; bei „Bewegung reduzieren“ steht nur kurz das Logo da. Keine neue Bibliothek.
  - Themen-Erkennung: „Preise“ zählte als „Reisen“, jetzt als Finanzen.
- **D-075 Reels im iPhone-Rahmen auf Heute** (Max, 2026-12-27: „Nur das Reel bewegt sich“; er wählte Vorlage B von vier; ersetzt die wischbaren Karten aus D-049 und D-056). Ein schwarzer iPhone-Rahmen steht still, darin wechselt nur das Reel per Pfeil oder Wischen, im Kreis. Wo beim iPhone die Dynamic Island sitzt, steht „Idee 1/2/3“ in Magenta. Der Rahmen ist eine glatte schwarze Form: keine Tasten und keine Linie außen herum, nur ein weicher Schein (Max, 2026-12-27).
  - Auf dem Reel liegt kein Text mehr. Titel, erster Satz, Zahlen und Quelle stehen darunter. „Text an/aus“ oben rechts blendet sie aus, dann wird das iPhone größer; das Gerät merkt sich die Wahl.
  - Das Bild im iPhone ist genau 9:16 in ganzen Pixeln, Reels sind ganz zu sehen. Zwischen den Reels liegt ein Abstand, sonst schimmerte das Nachbar-Reel bei 175 % Bildschirmskalierung als helle Linie am Rand durch (Max, 2026-12-27).
  - Ton (Max, 2026-12-27: „muss auf jeden Fall gefixt werden“): Das Reel im Bild läuft mit Ton, der Knopf unten rechts schaltet ihn aus, das Gerät merkt sich die Wahl. Browser sperren Ton bis zum ersten Klick; bis dahin läuft es stumm. Auf anderen Tabs und im Vollbild schweigt Heute. Reels aus dem Player von Instagram oder YouTube haben Ton nach einem Tipp.
  - Instagram liefert manche Reels ohne Tonspur (2 von 15 am 27.12.2026). Solche Kopien legt der Server nicht mehr an (`hasAudioTrack`), die App nimmt dann Instagrams Player.
  - Datum, Nische, Uhrzeit und Fortschrittsbalken sind auf Heute weg. Der Schritt (z. B. „Drehen · 1 von 4 Schritten“) erscheint, sobald eine Idee angefangen ist; die beste Zeit steht in der Idee.
  - Ein Tipp auf das Reel öffnet weiter den Player (D-064), „Zur Idee“ führt direkt zur Idee.
  - Reels ohne eigene Kopie: Der Player der Plattform wird auf den Rahmen vergrößert (`embedCover`), damit weder Profilzeile noch weiße Ränder zu sehen sind. Instagram zeigt das Reel ganz in einer Fläche 4:5 unter 54 px Profilzeile (am 27.12.2026 nachgemessen).
  - `e2e/today.spec.ts` stellt Anmeldung und Datenbank nach und läuft deshalb auch in der CI.
- **D-076 Mit Vorlage nur ein Setup-Schritt** (Max, 2026-12-27: „nur das, was man jetzt noch individuell anpassen kann“). Ziel, Thema, Zielgruppe, Probleme und Stil legt die Vorlage fest. Abgefragt werden nur Plattformen, Rhythmus und Sprache. „Individuell“ behält alle sechs Schritte. Im Profil bleibt später alles änderbar.
- **D-074 Dialogstimmen** (2026-12-27). Adapter `DialogueVoice` (`_shared/voice/dialogue.ts`), erste Umsetzung `gemini-3.8-flash-tts`: Dialog mit zwei Stimmen in einem Aufruf, im Gratis-Kontingent enthalten, Schlüssel ist schon hinterlegt.
  - Die Function `dialogue-voice` läuft nur mit Cron-Secret. Ton liegt privat in `voice-takes`, benannt nach Stimmen und Text; derselbe Dialog wird nie zweimal erzeugt.
  - Jede Aufnahme wird mit einer Transkription gegengeprüft. Gemini liefert keine Zeitmarken, die Lippenbewegung braucht später einen eigenen Abgleich.
  - Vor der Veröffentlichung für andere Nutzer in der EU verlangen Googles Bedingungen den bezahlten Zugang. ElevenLabs bleibt als Ausweg, wenn die Stimmen durchfallen.
- **D-077 Render-Dienst auf dem eigenen Rechner** (2026-12-27). Die Serien entstehen ohne offenen Browser und ohne Serverkosten: Ein Hintergrunddienst auf dem Laptop holt Aufträge, rendert, prüft und lädt hoch. Engine und Dienst liegen im privaten Repo `clippilot-engine`, hier nur Datenbank und Schnittstelle. Der Dienst ist austauschbar und kann später auf einem Server laufen.
  - Schnittstelle: Function `agent` unter `/agent/v1/render-jobs/…` (`claim`, `heartbeat`, `upload`, `complete`, `fail`). Anmeldung mit API-Schlüssel und eigenem Scope `renders:work`, höchstens 120 Aufrufe pro Minute, Einträge in `agent_runs`. Der `service_role`-Schlüssel verlässt den Server nie.
  - Der Schlüssel entsteht auf dem Laptop, in die Datenbank kommt nur seine Prüfsumme.
  - Aufträge sind `render_jobs` mit `engine = 'server'` und `input`. Übernahme mit `for update skip locked` und drei Minuten Leihfrist. Jede Übernahme bekommt ein neues Token, ein alter Prozess kann danach nichts mehr melden. Startet derselbe Rechner neu, bekommt er seinen Auftrag sofort zurück. Höchstens drei Versuche.
  - Fertig ist ein Auftrag erst, wenn die Datei in `renders` genau so groß ist wie gemeldet.
- **D-082 Autopilot für Vorlagen** (Entwurf von Max freigegeben, 2026-12-27). Eine Serie macht aus fertigen Skripten Folgen und postet sie. Tabellen: `format_templates`, `series`, `series_channels`, `series_accounts`, `series_topics`, `episodes`, `episode_variants`. `brand_formats` (D-045) bleibt, was es ist.
  - Der Ablauf steckt in `advance_series()`: jeder Übergang prüft den alten Zustand, eine Sperre verhindert zwei Läufe gleichzeitig, ein eindeutiger Index lässt jede Fassung nur einmal auf jede Plattform. `pg_cron` ruft alle fünf Minuten `invoke_series()`. Die Function `series` läuft nur, wenn etwas zu vertonen oder aufzuräumen ist, und vertont pro Aufruf höchstens eine Fassung.
  - Folgen bekommen den nächsten freien Termin mit mindestens drei Tagen Vorlauf. Nicht rechtzeitig freigegeben: Der Termin fällt aus, es gibt nie einen Ersatz. Ein Beitrag entsteht erst nach Freigabe und bestandener Prüfung durch die Engine.
  - „Vollautomatisch“ geht erst nach fünf freigegebenen Folgen, das prüft der Server. Jede Folge erlaubt höchstens fünf Aufnahmen.
  - 14 Tage nach dem Posten werden Video und Ton gelöscht, Skript, Quellen und Prüfbericht bleiben.
  - KI-Kennzeichnung ist bei allen Beiträgen einer Serie an.
  - Vorerst nur für den Betreiber sichtbar (`admin_only`). Skripte, Regeln und Folgen liegen nie in diesem öffentlichen Repo. Die Themen- und Skript-Erzeugung folgt; bis dahin legt der Server Folgen mit `create_episode()` an.
  - Erinnerungen (Folge wartet, Termin fällt aus) liegen in einer eigenen Migration, weil sie die Push-Tabellen aus D-070 voraussetzen.
- **D-078 Insights statt Posten** (Max, 2026-12-27). Der Tab „Posten“ leitete nur weiter. Gepostet wird aus dem Studio, Geplantes steht im Planer, und Insights zeigt, wie die Videos laufen. `/publish` leitet auf `/insights` um, weil die Adresse in verschickten Erinnerungen steht.
  - `sync-insights` lädt die öffentlichen Videos der verbundenen Konten: beim Öffnen (je Konto höchstens alle zehn Minuten) und per Cron rund alle sechs Stunden. Auch außerhalb von ClipPilot gepostete Videos sind dabei. So hat Max es am 27.12.2026 gewählt.
  - Eine Kachel pro Video: ClipPilot-Beiträge erkennt der Server an der ID der Plattform, alles andere an gleichem Text innerhalb von drei Tagen, höchstens ein Video je Plattform. Im Zweifel bleiben es zwei Kacheln, denn falsch addierte Zahlen wären schlimmer (`linkVideos`).
  - Unbekannt ist nie 0: Fehlt eine Zahl, steht der Grund da. Snapchat gibt keine Zahlen heraus, YouTube nennt in der Data API weder Shares noch Wiedergabezeit.
  - Instagram braucht zusätzlich „manage_insights“, sonst kommen nur Likes und Kommentare. TikTok braucht `video.list`; die Einrichtung nennt den Scope. Ob ihn die Sandbox freigibt, sagt TikToks Doku nicht, das zeigt erst der echte Test.
  - Trennt man ein Konto, werden seine geladenen Videos, Zahlen und Vorschaubilder gelöscht.
  - Verlauf: ein Stand pro Tag und Video (`social_video_days`), die Balken zeigen den Zuwachs. Insights gilt über alle Nischen, weil Konten keiner Nische gehören.
  - Zugriffstoken holt jetzt `_shared/social/access.ts` für Posten und Insights gemeinsam.
  - Eigener Code ohne neue Pakete. Mit echten Konten noch nicht geprüft.
- **D-079 Abo-Seite beim Öffnen, vorerst mit Vormerkung** (Max, 2026-12-27: „wenn die App geöffnet wird, dass direkt die möglichen Abos angezeigt werden“). Autopilot und Creator stehen zur Wahl, darunter der Vergleich mit Gratis. Preise und Grenzen liegen nur in `features/plans/model.ts`.
  - Sie kommt beim normalen Öffnen nach der Startanimation, höchstens einmal am Tag und Gerät, immer mit „Weiter mit Gratis“. Nicht für Zahlende, nicht nach einer Vormerkung, nicht direkt nach dem Setup und nicht beim Aufruf einer Unterseite. Jederzeit erreichbar unter Profil, „Abo“.
  - TODO(phase-6): echter Kauf über die Stores. Bis dahin merkt der Knopf das Abo nur vor (`plan_waitlist`), und die Seite sagt, dass nichts bezahlt wird und bis zum Start alles nutzbar bleibt. Die Grenzen aus dem Vergleich werden noch nicht gezählt.
  - Kein künstlicher Zeitdruck und keine erfundenen Bewertungen. Beim Jahresabo steht der volle Betrag groß, der Monatswert klein.
  - Antwortet die Warteliste nicht, startet die App ohne Abo-Seite.
  - Preisanzeige (Max, 2026-12-29): Jahresabo ist vorausgewählt. Groß steht der Monatspreis, darunter deutlich der Jahresbetrag.
- **D-080 Überlastete KI: wiederholen, ausweichen, nachholen** (Max, 2026-12-27: „Alle vier“). Gemini antwortete beim Setup eines neuen Kontos mit 503, dort standen dann nur Beispiel-Ideen.
  - `_shared/gemini.ts`: bis zu 3 Versuche mit wachsenden Pausen, dann `gemini-3.6-flash` und `gemini-3.5-flash-lite` (eigenes Kontingent). Antwortet das Hauptmodell nur langsam, laufen die Ersatzmodelle nach einem Viertel der Zeit parallel mit, die erste brauchbare Antwort zählt (am 27.12. live gemessen: 3.8 brauchte bei Überlastung 82 Sekunden; Zeitrahmen für Ideen daher 110 Sekunden, die Function lebt 150). `gemini-3.7-flash` taugt nicht als Ersatz, Google beantwortet es inzwischen mit 3.8. Genutzt von Ideen und Setup-Assistent; `daily_ideas.generator` nennt das Modell, das wirklich geantwortet hat. Nach einem Totalausfall fragt derselbe Lauf für weitere Nischen nicht erneut.
  - Bleibt alles überlastet, stehen Beispiel-Ideen mit `generator = 'demo-fallback'` da. Der Cron `clippilot-idea-retry` holt sie nach (`idea_retry_due`: erst alle 5, dann alle 15 Minuten, nach 3 Stunden stündlich, bis Tagesende). Ersetzt wird an Ort und Stelle und nur, solange niemand mit den Ideen arbeitet. „Neu erstellen“ nutzt denselben Weg, löscht also nichts mehr vorab.
  - Die App sagt dann „Die KI ist gerade ausgelastet“ und sieht jede Minute nach. Eigene Ideen (Thema eintippen) werden wiederholt und weichen aus, werden aber nicht nachgeholt.
  - Bezahlter Gemini-Tarif vorerst nicht; vor den ersten zahlenden Mitgliedern neu entscheiden.
- **D-081 Dringender Hinweis ohne verbundenes Konto** (Max, 2026-12-27). Solange kein Konto verbunden ist, schwebt auf allen Hauptseiten über der Navigation ein leicht durchscheinender Hinweis in Magenta mit Ausrufezeichen. Antippen führt zu „Konten verbinden“, das X blendet ihn bis zum nächsten Öffnen der App aus.
  - Ein abgelaufenes Konto zählt als verbunden, dafür gibt es eigene Hinweise. Konnte die Liste nicht geladen werden, bleibt der Hinweis weg, statt etwas Falsches zu behaupten.
- **D-083 Demo-Modus im Profil** (Max, 2026-12-27; ersetzt D-066). Der Schalter oben rechts im Profil zeigt die ganze App mit Beispieldaten: Ideen, Planer, Studio, Insights, Trends und Konten.
  - Anders als in D-046 liegt nichts davon in der Datenbank. `features/demo/backend.ts` sitzt als `fetch` unter dem Supabase-Client und antwortet aus dem Speicher. So laufen alle Bildschirme unverändert, echte Daten können nicht vermischt oder gelöscht werden, und eine neue Abfrage braucht in der Regel keinen Extra-Code.
  - Echt bleiben nur Anmeldung und Erinnerungen, denn sie gehören zu Konto und Gerät. Posten, Planen und Untertitel tun nur so; Verbinden, Kündigen und Widerrufen verlangen erst das Ausschalten, gekauft werden kann nichts. Ob der Autopilot (D-082) zu sehen ist, entscheidet weiter die echte Freischaltung des Kontos.
  - Das Gerät merkt sich, ob die Demo an ist. Änderungen darin gelten bis zum Neuladen, Abmelden schaltet sie aus. An jedem Haupttitel steht „Demo“, damit niemand Beispielzahlen für echte hält.
  - Alle Daten sind erfunden und rechnen ab heute. Creator heißen „Demo Creator“, damit niemand Echtem Zahlen angedichtet werden. Die Beispieltexte gibt es nur auf Deutsch und stehen in `features/demo/data.ts`, weil sie Inhalt und keine Oberfläche sind. Titelbilder in `public/demo` sind eigene Grafiken.
- **D-084 Abos, Limits und Münzen über Stripe, vorerst im Testmodus** (Max, 2026-12-27: Verkauf zuerst im Web, mit seinem bestehenden Stripe-Konto). Ausgeliefert ist alles aus: `billing_settings.limits_enforced`, `sales_open` und `live_allowed` stehen auf false. Bis dahin sieht nur ein Admin mit hinterlegtem Testschlüssel den Kauf, alle anderen die Vormerkung.
  - Eine Function `billing` für Kasse, Kundenportal, Kündigung, Widerruf und die Meldungen von Stripe; Logik in `_shared/billing/handler.ts`. Kein Stripe-SDK: Es sind ein Dutzend Aufrufe, und eigener Code läuft gleich in Deno und im Test.
  - Der Server nimmt nie einen Preis vom Client. Produkte und Preise legt er beim ersten Kauf in Stripe an und findet sie über einen festen Schlüssel wieder. Ein Test hält die Preise in App und Server gleich.
  - Aus einer Stripe-Meldung wird nur die Kennung verwendet, der Stand kommt frisch von Stripe. Doppelte oder verdrehte Meldungen schaden so nicht. Abos aus anderen Geschäften im selben Konto werden ignoriert.
  - Echte Schlüssel lehnt die App ab, bis `live_allowed` an ist, sowohl beim Eintragen als auch in der Function.
  - Managed Payments: Stripe verkauft im eigenen Namen und führt die Mehrwertsteuer ab. Ist es im Konto noch nicht freigeschaltet, läuft nur der Testkauf über die normale Kasse, echt nie.
  - Gezählt wird in `consume_usage`, prüfen und buchen in einem Schritt. Monate zählen ab Abschluss des Abos, die Gratis-Woche ab Montag. Dasselbe Projekt darf 24 Stunden lang kostenlos nachgebessert werden. Ein Video zählt beim Posten einmal, egal auf wie vielen Plattformen; ein abgesagter Beitrag zählt nicht.
  - Gratis-Tests teilen sich 20 € im Monat (`trial_budget_cents`). Münzen werden nur nach ausdrücklicher Zustimmung ausgegeben und verfallen nicht. Kaufen kann sie nur, wer ein Abo hat.
  - Abo wechseln, Zahlungsart und Rechnungen laufen über das Kundenportal von Stripe: größer sofort gegen Aufpreis, kleiner zum Ende der bezahlten Zeit.
  - Kündigen und Widerrufen (`/contract`) gehen in zwei Schritten und ohne Anmeldung. Angemeldet passiert es sofort, sonst wird es vermerkt (`contract_notices`). Ein Widerruf zahlt das ganze Abo zurück, bei Münzen die unbenutzten.
  - Annahme: Creator hat 1 Nische, Autopilot 2, beide 3 eigene Ideen am Tag.
  - TODO(phase-6), vor dem ersten echten Kauf: Empfangsbestätigung per E-Mail (gesetzlich nötig, `emailed_at`), Links zu „Kündigen“ und „Widerrufen“ auf jeder Seite ohne Anmeldung, Stripe in Datenschutz und Nutzungsbedingungen, rechtliche Prüfung, Umzug von GitHub Pages.
  - Noch nicht begrenzt: Tagesideen (1 pro Woche) und virale Beispiele bei Gratis sowie die fertigen Videos. Die Datenbank kann sie zählen, die Aufrufe folgen vor dem Verkaufsstart.
  - Die Anfragen sind gegen Stripes offizielle Schnittstellen-Beschreibung geprüft (stripe-mock), ein Kauf im echten Testmodus steht noch aus. In den nativen Apps gibt es keinen Kauf über Stripe.
- **D-085 Drehen, Schneiden und Posten ohne Zusatz-Apps** (Max, 2026-12-28: „ganzheitliche All-in-One-Lösung“; Funktionen nach eigenem Ermessen).
  - Kamera mit Teleprompter im Studio (`CameraRecorder`): Text läuft oben unter der Frontkamera, Countdown, Szene für Szene, jede Aufnahme wird ein Clip. `MediaRecorder` schreibt nicht spulbare Dateien, deshalb wird jede Aufnahme mit mediabunny ohne Neuberechnung umgepackt. Ersetzt auf Geräten mit Kamera-Zugriff im Browser den Umweg über die Handy-Kamera.
  - „Auto-Schnitt“: Pausen raus und Untertitel Wort für Wort in einem Tipp, ein Schritt zum Rückgängigmachen.
  - Sicherheitszonen in der Vorschau, nur wenn ein Text verschoben wird oder verdeckt wäre. Die Maße (oben 220, unten 420, rechts 140 px) sind grobe gemeinsame Werte.
  - Function `post-assistant`: Caption je Plattform und drei andere Hooks, 30 Aufrufe pro Tag (`ai_usage`, Art `post`). Die angepassten Captions werden nicht gespeichert, nur gepostet oder geplant.
  - Neue Ideen bekommen die drei stärksten eigenen Videos aus den Insights mit (ab fünf Videos mit Zahlen, über alle Nischen, weil Konten keiner Nische gehören).

- **D-086 Themenvorrat und Skripte für den Autopiloten** (Max, 2026-12-27: Vorlage „Follow the Money“, Phase 6). Ein Thema geht von „vorgeschlagen“ über „freigegeben“ zum Skript und zur Folge. Nichts wird ohne Freigabe des Nutzers produziert.
  - Jede Zahl trägt Wert, Land, Jahr, Quelle, Adresse und Abrufdatum. Der Server liest die Seite nach und sucht die Zahl dort wörtlich (`_shared/series/sourceCheck.ts`, nur öffentliche https-Adressen). Ergebnis je Zahl: gefunden, nicht lesbar (PDF) oder nicht vorhanden. Eine fehlende Zahl sperrt die Freigabe.
  - Die Themensuche nutzt Google-Suche in Gemini (kostenlos nur mit 2.5-Modellen, nicht zusammen mit festem Format, deshalb zwei Schritte). Ohne echte Suchtreffer wird abgebrochen.
  - Das Skript schreibt ein `ScriptWriter` mit festem Schema. Zahlen stehen nur als Platzhalter darin und werden aus den geprüften Fakten eingesetzt; Regeln und eine zweite Durchsicht prüfen den Entwurf. Kein Ersatztext bei Fehlern.
  - Die Regie (welche Zeichnung wann) baut der Code aus den Szenen, nicht die KI. Die Engine schneidet nach der fertigen Stimme.
  - Bei weniger als sieben geprüften Themen erinnert eine Push-Nachricht, höchstens einmal je Woche.
  - Ungeprüft mit dem echten Dienst, weil der Schlüssel nur im gehosteten Vault liegt: Suche und Skript.

## D-087: Weg in die Stores

- **Google Play zuerst, als Trusted Web Activity** (`stores/android/`): Die Android-App zeigt die Web-App in Chrome. Studio, Rendern, Erinnerungen und Reels funktionieren dadurch wie im Web. Die native Expo-App kann das noch nicht (Studio-Export braucht Browser-APIs) und wäre so nicht einreichbar. Gleiche Paket-ID `app.clippilot`, eine native App kann die Hülle später ersetzen. Neue Bibliothek: `androidbrowserhelper` (Googles Standard für TWAs).
- **App Store später:** Apple lehnt reine Web-Hüllen ab (Richtlinie 4.2). Dafür braucht die native App ein eigenes Studio. TODO(phase-6).
- **Keine Abos und Preise in der Store-Ausgabe** (`lib/storeApp.ts`): Beide Stores verlangen für digitale Käufe ihre eigene Abrechnung. Erst wenn In-App-Käufe gebaut sind, erscheint dort ein Angebot. TODO(phase-6).
- **Konto löschen** (`delete-account`, Seite `/delete-account`, auch ohne Anmeldung): beendet laufende Abos bei Stripe, löscht Dateien und das Konto. Das Betreiberkonto ist ausgenommen.
- **Inhalte melden** (`content_reports`): Ideen und Folgen; bearbeitet wird von Hand.
- **Passwort-Anmeldung nur in der Store-Ausgabe**, für die Prüfkonten der Stores, die keine E-Mail empfangen.
- **Cloudflare Pages** läuft neben GitHub Pages an, sobald die Secrets da sind. Der Umzug muss vor den Prüfungen bei Meta, Google und TikTok passieren, weil dort die Adresse eingetragen wird.

- **D-088 Titelbild und Hashtag-Grenze** (Max, 2026-12-28: Funktionen und Details nach eigenem Ermessen).
  - Instagram (seit Dezember 2025) und TikTok erlauben höchstens 5 Hashtags. Neue Ideen und angepasste Captions halten das ein, beim Kopieren älterer Ideen und Trend-Hashtags werden überzählige weggelassen. Eigener Text wird nie ungefragt geändert: Der Posten-Bildschirm weist darauf hin und kürzt auf Tipp.
  - Titelbild für Instagram: sechs Standbilder aus dem fertigen Video, die Wahl steht als `coverMs` in `timeline_json` (keine Migration) und geht als `thumb_offset` an die Graph-API, auch bei geplanten Beiträgen. YouTube und TikTok nehmen über unsere Wege kein Titelbild an.
  - Captions mit Zeichenketten über 100 Zeichen verwirft der Server und fragt das nächste Modell: `gemini-3.5-flash-lite` geriet im Test am 28.12.2026 in eine Endlosschleife.
  - Ungetestet: Ob Instagram das gewählte Titelbild wirklich übernimmt (dafür muss ein echtes Reel gepostet werden).
- **D-089 Restliche Kontingente werden auf dem Server gezählt** (Max, 2026-12-28: angefangene Aufgaben beenden). Wirkt erst mit `limits_enforced`.
  - Gratis: 1 Idee pro Woche, Tagesidee und eigene Idee teilen sie sich. Gilt das Kontingent nur für eine Nische, ist es die geöffnete.
  - Mit Abo: 3 Ideen am Tag, darüber hinaus 3 weitere für 2 Münzen. Trend-Suche zweimal pro Woche, frühestens alle drei Tage je Nische. Gratis: eine Suche mit 8 Beispielen.
  - Fertige Videos zählen je Sprachfassung beim Anlegen der Folge. Scheitert die Produktion, gibt es sie zurück.
  - Nach einem Fehler der KI wird die Buchung zurückgegeben.
  - Gleich mitgelöst: „Kündigen“ und „Widerrufen“ stehen auf Anmeldung und erster Auswahl, Datenschutz und Nutzungsbedingungen nennen Stripe (rechtlich noch nicht geprüft).
  - TODO(phase-6): Münzen auch für Trend-Suche und fertige Videos ausgeben, sobald die Vorlagen für alle offen sind.

- **D-095 – Die CI prüft die echte Anmeldung vor jedem Update** (2026-12-28). Alle Browser-Tests laufen im Job „Web-Build + Browser-Tests“ gegen ein lokales Supabase (Anmeldung per Code aus Mailpit, Datenbank, Storage, Edge Functions). Vorher wurden die Tests mit Anmeldung in der CI übersprungen, so kam ein Anmeldefehler live. `E2E_REQUIRE_STACK` lässt den Lauf abbrechen, wenn ein Wert des Stacks fehlt. Da der Deploy auf eine grüne CI wartet, geht ein roter Test nicht live.

- **D-096 Ideen lernen aus den eigenen Zahlen** (Max, 2026-12-28: Optimierungsvorschläge erledigen; baut auf D-085 auf, das nur die drei Titel mit den meisten Aufrufen weitergab).
  - Gemessen wird je Plattform am eigenen Median: Aufrufe, durch Reaktionen (Speichern und Teilen dreifach, Kommentare doppelt) zwischen 70 % und 130 % gewichtet. Dasselbe Video auf mehreren Plattformen zählt einmal.
  - Videos jünger als 48 Stunden zählen noch nicht. Ab fünf Videos gehen die drei stärksten in den Prompt, ab acht zusätzlich bis zu zwei mit deutlich weniger Aufrufen (unter 70 % des Üblichen). Bei Videos aus ClipPilot kommt der Hook der Idee dazu.
  - Insights zeigt dieselbe Auswahl. Die Bewertung liegt einmal in `supabase/functions/_shared/ideas/learning.ts`; die App importiert sie (`metro.config.js`).
  - Die Gewichte sind gesetzt, nicht an echten Zahlen geprüft.

- **D-097 – Fremde Reels werden nicht mehr kopiert** (Max, 2026-12-28: alle Optimierungsvorschläge erledigen; ersetzt die Kopien aus D-049 und D-061, für Vorlagen auch die Anzeige aus D-075). Kopien fremder Videos und Vorschaubilder sind vor dem Start in den Stores ein Urheberrechtsrisiko. Die App zeigt stattdessen den offiziellen Player von Instagram bzw. YouTube.
  - Server: `reel-media` bekommt keine Kopien fremder Reels mehr. Beim nächsten Lauf je Nische werden vorhandene Kopien gelöscht und ihre Verweise geleert. Lizenzierte Ersatzbilder (D-050) und die Titelbilder eigener Videos bleiben. Nur `REEL_LOOPS=on` schaltet das Kopieren wieder ein.
  - Spracherkennung: Gemini hört das Video direkt von Instagrams Adresse, gespeichert wird nur der Text (14 Tage, Grundlage für die Ideen, § 44b UrhG). Der Text wird nicht mehr in der App angezeigt.
  - Datenschutz: Die Player laden erst nach einer Zustimmung, widerrufbar im Profil. Bis dahin zeigt Heute das Ersatzbild zur Nische.
  - Sichtbarer Unterschied: kein Autostart, kein Ton ohne Tipp im Player, keine Wiederholung; Instagrams Player bringt eigene Leisten mit.
  - Play direkt auf Heute (Max, 2026-12-29): Die Mitte der Karte gehört dem Player, ein Tipp spielt dort ab. Daneben öffnet ein Tipp wie bisher die große Ansicht, und Wischen blättert.
  - Offen: Die Suche selbst läuft weiter über Apify. Das widerspricht Instagrams Nutzungsbedingungen und ist mit diesem Schritt nicht gelöst.

- **D-098 Zweite Vorlage „AI-Hack des Tages“** (Max, 2026-12-28: „Erledige alle 3 Optimierungsvorschläge“). Look, Stimme und Sprache sind ein Vorschlag, noch nicht von Max bestätigt.
  - Eine Folge ist ein Alltagsproblem, ein Prompt zum Abschreiben und die Antwort darauf, unter 30 Sekunden, ohne Gesicht. Deutsch und Englisch, zwei Stimmen (`frage`, `erklaerer`), dunkler Chat mit einer Akzentfarbe. Am Ende steht der ganze Prompt zum Speichern, er steht auch in der Caption.
  - Statt Quellen gibt es eine **Probe**: Der Prompt läuft mit einem erfundenen Beispiel wirklich durch Gemini, ein zweiter Aufruf prüft die Antwort in beiden Sprachen. Nur dann lässt sich das Thema freigeben. Das Ergebnis steht als einziger Eintrag in `series_topics.facts`, deshalb bleibt `decide_topic` unverändert.
  - Das Skript baut der Code aus dem freigegebenen Thema (`_shared/series/hack/build.ts`), keine zweite KI. Gezeichnet wird in `clippilot-engine` (`src/hack/`), erkannt an `format: "ai_hack"`. Der Render-Dienst muss dafür aktualisiert sein, sonst scheitert der Auftrag.
  - Keine Marken, kein Rat zu Geld, Gesundheit, Recht oder Politik, nichts zum Täuschen anderer.
  - Vorerst nur für den Betreiber (`admin_only`). TODO(phase-6): Aufpreis für Vorlagen.
  - Ungeprüft mit dem echten Dienst: Themenvorschläge und Probe. Die Probefolge benutzt ein von Hand geschriebenes Thema; nur die Stimmen kommen aus Gemini.
- **D-099 Meta-Registrierung Schritt für Schritt** (Max, 2026-12-29: „ich sehe keine erste Schritte“). Der Knopf „Get Started“ fehlt, je nachdem ob man angemeldet oder schon registriert ist. Die Anleitung führt jetzt in fünf Schritten: bei Facebook anmelden, Meta-Registrierung direkt öffnen (`developers.facebook.com/async/registration`), Bedingungen, Codes, Rolle und Kontrolle unter „Meine Apps“. Jeder Schritt hat Hilfe für den Fall, dass es anders aussieht. Die Texte folgen der offiziellen Meta-Doku; die Seiten selbst lassen sich nur angemeldet ansehen und sind nicht nachgeprüft.

- **D-100 Sicherheits-Durchgang vor den Stores** (Max, 2026-12-29: „prüfe die Sicherheit und Risiken … und fixe diese“).
  - Plattform verbinden: Der Rücksprung landet in der App, und erst das angemeldete Konto schließt ab (`social-connect`, Aktion `finish`). Der Server vergleicht es mit dem Konto, das begonnen hat. Der kopierbare Anmelde-Link für einen anderen Browser bleibt nur dem Betreiber, weil er ohne diese Kontrolle auskommen muss.
  - Rechte: Neue Tabellen und Functions sind für Clients zu, bis eine Migration sie freigibt. `anon` hat auf keine Tabelle Zugriff. Tests in `rls.test.sql` prüfen das für alle Tabellen, auch für künftige.
  - Ideen legt und löscht nur der Server. Obergrenzen je Konto und Tag gelten auch vor dem Verkaufsstart: 25 Tagesideen-Läufe, 100 eigene Ideen, 40 Untertitel-Läufe, 12 Trend-Suchen. Suchkosten gelöschter Nischen zählen weiter zum Monatsbudget (`trend_costs_deleted`).
  - Dateien: Projekte und Beiträge dürfen nur auf den eigenen Ordner zeigen (`is_own_file`), höchstens 200 Videos oder 2 GB je Konto.
  - Die Web-App hat eine Content-Security-Policy (`scripts/postexport.mjs`): Skripte nur aus der App, Verbindungen nur zum eigenen Supabase-Projekt. Ein neuer externer Dienst im Browser muss dort eingetragen werden. Der Schutz gegen fremde Rahmen (`frame-ancestors`) wirkt erst bei Cloudflare, GitHub Pages kann keine Header setzen.
  - Bleibt offen: `npm audit` meldet minimatch über Expo. Das läuft nur beim Bauen; die Reparatur würde Expo zurückstufen.
- **D-101 Abo-Seite aufgeräumt, Abo ohne Zwischenschritt** (Max, 2026-12-29: „aktuell ist alles noch sehr durcheinander“, „komische Pop-up von unten“).
  - Eine Karte je Abo mit Preis, darunter nur die Vorteile des gewählten Abos, dann der Vergleich als Tabelle mit Beschriftung links. Bilder und Münz-Karte sind weg.
  - Ein Abo führt direkt zur Kasse von Stripe. Das Häkchen „Sofort loslegen“ entfällt, weil unser Widerruf immer den ganzen Betrag erstattet und wir keinen Wertersatz verlangen. Stattdessen steht „14 Tage Geld zurück“ auf der Seite. Vor dem echten Verkauf rechtlich prüfen lassen.
  - Bei Münzen bleibt die Zustimmung, dort erstatten wir nur unbenutzte. Der Server verlangt sie nur noch dort.
  - Einen kostenlosen Testzeitraum gibt es nicht, das wäre eine eigene Entscheidung.
  - Zahlarten (Max, 2026-12-29: Apple Pay, Google Pay, Karte, PayPal; „professioneller Checkout“): Die Kasse bleibt bei Stripe, trägt aber Name, Symbol und Farben der App (`branding_settings`). Karte, Apple Pay und Google Pay bietet sie je nach Gerät von selbst an.
  - PayPal gibt es bei Managed Payments nicht. Es geht nur mit `billing_settings.managed_payments = false` und eingeschaltetem PayPal in Stripe. Dann ist Max selbst Verkäufer und führt die Mehrwertsteuer ab. Max, 2026-12-29: „Erst ohne PayPal starten“.
- **D-102 Profil übersichtlicher** (Max, 2026-12-29: „ist alles ein bisschen unübersichtlich“, mehr Magenta, Schwarz, Weiß, „nicht zu aufdringlich“).
  - Weiße Abschnittsüberschriften mit Magenta-Strich, die Nischen-Funktionen als zweispaltige Kacheln statt einer langen Liste.
  - Die aktive Nische ist die einzige volle Magenta-Fläche, sonst Symbole auf dunklem Magenta. Rechtliches tritt zurück.
  - Keine weißen Flächen: Weiß bleibt nach D-059 den Eingabefeldern, hier nur Schrift und Anfangsbuchstabe der aktiven Nische.
- **D-103 Bild je Nische** (Max, 2026-12-30: Icon selbst wählen, Bild hochladen oder Profilbild des Kontos).
  - Stift unten rechts auf der Karte der aktiven Nische (Max: nicht im Bild) öffnet die Auswahl: Anfangsbuchstabe, 24 Symbole, eigenes Bild oder Profilbild eines verbundenen Kontos (Instagram, TikTok, YouTube).
  - Gespeichert in `brands.icon` und `brands.avatar` (192 × 192 JPEG als Data-URL). Kein Bucket: das Bild verschwindet mit Nische und Konto.
  - Das Kontobild holt der Server (`social-connect`, Aktion `avatar`) und kopiert es, weil die Adressen der Plattformen ablaufen.
- **D-104 Main-Account** (Max, 2026-12-30: jeder User legt einen fest; bei nur einem Konto automatisch, nach jedem weiteren Häkchen).
  - `profiles.main_account_id` (nur eigene Konten, Fremdschlüssel). Ein Trigger setzt es, solange genau ein Konto verbunden ist.
  - Nach dem Verbinden eines weiteren Kontos steht ein Häkchen auf der Erfolgsseite. Fehlt die Wahl bei mehreren Konten, fragt ein Blatt auf Profil und Verbindungen; „Später“ verschiebt nur bis zum nächsten Öffnen.

- **D-105 Plattform für Beispiele wählbar** (Max, 2026-12-29: „jeder User soll selbst auswählen, von welcher Plattform die Ideen abgespielt und vorgeschlagen werden“).
  - `profiles.example_platform` (`instagram`, `youtube` oder leer = gemischt), gewählt über den kleinen Knopf oben auf Heute. TikTok fehlt, weil es dafür keine Beispiel-Quelle gibt.
  - Server: Die Ideen entstehen aus Beispielen dieser Plattform; findet sich keines, gilt die übliche Mischung. Heutige Ideen ohne passendes Beispiel bekommen eines dazu (nie als Vorlage).
  - YouTube-Vorschläge brauchen den kostenlosen Schlüssel `youtube_api_key`, sonst gibt es nur die wenigen kuratierten Links.
  - Wiedergabe: YouTube lädt erst, wenn das Reel ganz im Rahmen steht, läuft stumm von selbst und pausiert beim Wischen; ein Tipp öffnet es groß mit Ton. Instagram bleibt beim Tipp auf Play, weil der offizielle Player keinen Autostart kennt (D-097).
  - Offen: YouTubes Bedingungen verbieten Überlagerungen auf dem Player; unsere Marke „Idee 1“ liegt oben darüber.
- **D-106 Zeitrechnung vor der Anmeldung** (Max, 2026-12-30, Vorbild BePresent). Direkt nach der Startanimation: Alter, Videos pro Woche, Zeit je Video in vier Schritten, dann die Lebenszeit in ganzen Jahren (Tag und Nacht gerechnet, bis 67) und darunter der Teil, den die App abnimmt. Danach Vorlage, Anmeldung, Setup.
  - Die Ersparnis ist eine ungemessene Schätzung (`features/timecheck/model.ts`: Idee/Skript 80 %, Drehen 0 %, Schnitt 50 %, Posten 75 %) Max wollte am 30.12. nur die Zahlen ohne „rund“ und „geschätzt“; die App nennt die Annahme daher nicht mehr. Nach echtem Betrieb ersetzen, vor dem Verkauf rechtlich prüfen (UWG).
  - Alter und Zeiten bleiben auf dem Gerät; nur die Videos pro Woche füllen das Setup vor. „Ich habe schon ein Konto“ überspringt alles.
- **D-107 Abo direkt nach der Zeitrechnung, nur noch Testzeitraum** (Max, 2026-12-30: „man kann das tool nicht for free nutzen sondern nur einen gratis testzeitraum starten“). Ersetzt den unbegrenzten Gratis-Tarif. Creator: 14 Tage gratis, Autopilot: 30 Tage für 9,99 €, danach wird der gewählte Beitrag abgebucht.
  - Nach der Zeitrechnung wird das Abo gewählt; bezahlt wird nach der Anmeldung in der Stripe-Kasse (`trial_period_days`, beim Autopilot plus einmaliger Posten). Testzeitraum nur beim ersten Abo eines Kontos.
  - Die Sperre ohne Abo gilt erst mit `sales_open` und `limits_enforced`. Bis dahin bleibt alles nutzbar und die Seite sagt das. Admins und die Store-Ausgabe sind ausgenommen.
  - Creator steht vorne und ist mit Jahresabo vorausgewählt, die Leistungen stehen direkt in beiden Karten (Max, 30.12.).
  - TODO(phase-6) vor dem Einschalten: Function `billing` ausliefern, Testkauf beider Testzeiträume, Gratis-Kontingente serverseitig auf 0, Vergleich mit Gratis auf der alten Abo-Seite entfernen, Rechtstexte zum Testzeitraum.

- **D-108 Trends und Vorbild-Creator neu** (Max, 2026-12-30: „nochmal überarbeiten“).
  - Trends: Der Einstieg (Titel) steht auf jeder Kachel, Suchbegriffe stehen oben, Sortierung nach Neueste, Aufrufe, Likes, Hashtags und Sounds auf eigenem Reiter.
  - Vorbilder: Name statt Adresse, gefundene Reels je Creator, Profil öffnen, Vorschläge aus den eigenen Trends mit einem Tipp (ohne zusätzliche Suchkosten).
  - Pro Lauf fragt die Suche höchstens 4 Vorbilder ab. Vorher blieb jedes weitere still liegen, jetzt wechseln sie sich täglich ab (`rotateCreators`).
  - Ohne eigene Suchbegriffe entstanden bei „Why things cost what they cost“ die Begriffe „things, cost, what“. Preis-Nischen zählen jetzt zum Geld-Thema, Füllwörter fallen weg.

- **D-109 Trends nach Themen** (Max, 2026-12-30: „erstmal Kacheln die Trends zusammenfassen“, Flamme, #1 bis #3, Vollbild mit Videos, bis zu 10 Creator-Vorschläge).
  - `research-trends` bündelt nach jeder Suche alle Treffer (auch kleine) plus die gespeicherten starken Reels per Gemini (kostenlos) zu höchstens 8 Themen in `trend_topics`; ohne KI nach gemeinsamen Hashtags. Keine zusätzlichen Apify-Kosten.
  - Videos in einem Thema haben weiter die bewiesene Reichweite (D-068); ohne ein solches Video entfällt das Thema. Kleine Treffer zählen nur für die Beitragszahl.
  - Flamme ab 3 Beiträgen der letzten 30 Tage, Reihenfolge nach aktuellen Beiträgen. Die Zahlen beschreiben nur, was unsere Suche gefunden hat, nicht ganz Instagram.
  - Vorschläge: zuerst Creator mit starken Reels, dann aufgefüllt aus den Treffern der Themen. Weniger als 10 sind möglich, wenn die Suche weniger Creator findet.
  - Kacheln (Max: „todeslangweilig“): Top 3 als Poster mit großem Rang, pulsierender Flamme, Balken und eigenen 3D-Loops (D-062), weitere Themen als Zeile. Die Loops sind Dekoration, nicht die Videos des Trends.

- **D-110 Zeitrechnung mit stärkerem Effekt** (Max, 2026-12-30: Werte vorausgewählt und hervorgehoben, „Der Effekt muss deutlich, deutlich größer werden“). Max hat die Einheit „Jahre Vollzeitjob“ am 31.12. gewählt:
  - In der App heißt es „Jahre Arbeit“ (Max, 31.12.: „Vollzeit“ weglassen).
  - Einheit Jahre Vollzeitjob (40 Stunden pro Woche, 46 Wochen) statt Lebensjahre Tag und Nacht. Gleiche Eingaben, gleiche Stunden, die Zahl ist rund fünfmal so groß und bleibt nachrechenbar.
  - Verlust und Gewinn auf zwei Seiten, Zahl zählt hoch, ein Kästchen je Jahr, gewonnene Kästchen grün.
  - Alter 25, 5 Videos und je Schritt 60/45/60/15 Minuten vorausgewählt, gewählte Werte voll in Magenta. Die 3 Stunden je Video liegen in der Spanne veröffentlichter Schätzungen (2 bis 4 Stunden), die Aufteilung je Schritt ist nicht gemessen, deshalb „typisch“ statt „Durchschnitt“.
  - TODO(phase-6): Der gesparte Anteil (rund die Hälfte) ist weiter eine ungemessene Annahme.

- **D-118 Freie Tage mit einem Tipp füllen** (Vorschlag vom 30.12., gebaut am 2027-01-01 nach Max' Auftrag, über Nacht größere Aufgaben zu erledigen).
  - Nächste 7 Tage ab morgen, bis zur Wunschzahl der Nische pro Woche, gleichmäßig verteilt. Zuerst Gemerktes (am längsten wartend), dann Ideen der letzten 7 Tage (angenommene vor neuen). Kein neuer KI-Aufruf.
  - Uhrzeit: beste Uhrzeit aus den eigenen Zahlen (D-119), sonst die der Idee, sonst 18:00. Es entsteht nur ein Kalendereintrag, gepostet wird dadurch nichts. „Rückgängig“ nimmt alles zurück.
- **D-119 Wochenrückblick und beste Uhrzeit** in Insights, berechnet in der App aus vorhandenen Zahlen.
  - Rückblick: die letzten 7 Tage gegen die 7 davor. Neue Aufrufe = Unterschied zu den Tagesständen; fehlt für ein altes Video der Vergleichsstand, zählt es nicht mit.
  - Beste Uhrzeit: 3-Stunden-Fenster von 6 bis 24 Uhr, Aufrufe im Verhältnis zum Üblichen der Plattform. Erst ab 6 Videos (je 3 innen und außen) und ab dem 1,2-Fachen, sonst erscheint nichts. Bei so wenigen Videos bleibt das ein Hinweis, keine gesicherte Aussage.
- **D-120 Kanalnamen aus den verbundenen Konten.** Wo für eine Nische nichts eingetragen ist, gilt der Name des verbundenen Kontos (Main-Account zuerst). Er wird nur angezeigt, nicht gespeichert; Eingetragenes geht vor. Snapchat bleibt von Hand.

- **D-115 KI prüft, ob Reels zur Nische passen** (Max, 2027-01-01: über Nacht größere Aufgaben erledigen; Vorschlag vom 30.12., nicht einzeln gewählt). Die Suche trifft auch einzelne Wörter, unter den gespeicherten Treffern standen Videos ohne Bezug zum Thema.
  - `research-trends` schickt Beschreibung, Hashtags und Konto aller Treffer mit bewiesener Reichweite in einem Aufruf an Gemini (kostenlos, kleines Modell zuerst, höchstens 15 s) zusammen mit Nische, Zielgruppe und Säulen. Aussortierte Reels werden nicht gespeichert, fehlen in den Themen und kosten keinen Detail-Abruf bei Apify.
  - Im Zweifel bleibt ein Reel: unklare und textlose Beiträge, fremde Sprache, KI nicht erreichbar oder kein Schlüssel.
  - Reels der selbst gewählten Vorbild-Creator werden nicht geprüft.
  - Passt nichts, gibt es an dem Tag keine neuen Trends statt fachfremder. Schon gespeicherte Treffer bleiben, bis sie nach 14 Tagen verfallen.
  - Nicht geprüft werden YouTube Shorts aus der Ideen-Erstellung.

- **D-122 Untertitel bei überlasteter KI** (Durchgang am 01.01.2027). `transcribe` nutzt jetzt dasselbe Wiederholen und Ausweichen wie die Ideen (D-080). Sind alle Modelle belegt, sagt die App das (`ai_busy`). Die Function muss dafür neu ausgeliefert werden.
- **D-123 Holprige Stellen aus dem Durchgang** (01.01.2027).
  - Bildschirme unter 700 px Höhe (z. B. iPhone SE, auch mit dem Konto-Hinweis): Auf Heute ist das iPhone kleiner und der Hook entfällt, damit „Zur Idee“ sichtbar bleibt. Der Hook steht weiter in der Idee.
  - Auto-Schnitt meldet nur, was passiert ist. Warum Untertitel fehlen, steht in derselben Meldung und bleibt stehen.
  - Direkt geöffnete Seiten (z. B. aus einer Erinnerung) führen nach „Verwerfen“, Löschen oder Schließen zur Übersicht, statt stehen zu bleiben.

## D-140: Zugangsdaten weiter abgesichert

- Deploy läuft nur noch nach einem eigenen Push auf `main` oder von Hand auf `main`. Jeder Job prüft das selbst.
- Zugangsdaten hängen nur an den Schritten, die sie brauchen. Fremde Actions sind auf einen Commit festgelegt, CLI-Versionen fest.
- Token und Schlüssel stehen nicht mehr in Fehlermeldungen: YouTube per Kopfzeile bzw. Formular, Instagram (Meta verlangt die Adresse) wird gekürzt.

## D-141: Autocut in vier Schritten

Max, 2027-01-01: „Cut the dead space, add captions, add B-roll, and add music“, im Studio dunkelgrün hervorgehoben.

- **Ein Tipp:** Pausen raus (jeder zweite Schnitt rückt 12 % näher), Untertitel Wort für Wort, B-Roll, Musik. Alles landet in einem Bearbeitungsschritt, „Rückgängig“ nimmt es zurück. Fällt ein Schritt aus, laufen die anderen, und die Meldung sagt warum.
- **B-Roll** ist eine eigene Spur (`timeline.broll`): stumm und bildfüllend über dem Schnitt. Nicht in den ersten 3 und letzten 1,5 Sekunden, je 2,5 Sekunden, höchstens 6. Max' Wahl: zuerst eigene Zusatzclips, Lücken füllt Pexels.
- **Stockvideos:** neue Function `broll` (Suchbegriff je Stelle per Gemini, Treffer von Pexels, 30 Aufrufe je Nutzer und Tag). Braucht den Schlüssel `pexels_api_key`. Die Datei lädt der Browser selbst, dafür steht `videos.pexels.com` in der Content-Security-Policy. Die API verlangt einen sichtbaren Verweis auf Pexels, er steht im B-Roll-Feld.
- **Musik:** vier Stücke von HoliznaCC0 (CC0, `public/music/CREDITS.txt`), leiser, solange gesprochen wird. CC0 erlaubt Weitergabe in der App und monetarisierte Videos. Dass ein Dritter ein CC0-Stück bei Content ID anmeldet, lässt sich nicht ausschließen. Pixabay hat keine Musik-API, Mixkit und Meta/YouTube-Bibliotheken dürfen nicht in einer App weitergegeben bzw. nur auf der eigenen Plattform genutzt werden; bezahlte Bibliotheken (Epidemic Sound u. a.) erst mit Max' Okay.
- **Virale Sounds** dürfen nicht mitgeliefert werden. Instagram bietet dafür eine Audio-API beim Posten (nur Facebook-Login). TODO(phase-4): Sound-Auswahl beim Posten, sobald ein Instagram-Konto zum Testen verbunden ist. Bei TikTok kommt der Sound im Entwurf in der TikTok-App dazu.
- **Farbe:** `autocut` (#0F5B3A) ist die einzige Ausnahme von „Magenta zeigt, was man tun kann“ (D-058).
- Der native iPhone-Schnitt (PR 49) kennt B-Roll und Ducking noch nicht.

## D-142: Soundeffekte aus Code

Max, 2027-01-02: nützliche GitHub-Tools aus einem Reel für die App nachbauen, ohne von fremden Repos abzuhängen.

- Vorbild Earshot (MIT). Übernommen ist nur die Idee: `features/editor/sfx.ts` berechnet fünf Effekte selbst (keine Aufnahmen, keine Abhängigkeit, keine Lizenzfrage).
- Neue Tonspur-Art `sfx` in der Timeline, beliebig oft, an der Stelle unter dem Abspielkopf.
- Nicht übernommen: Lemo-Opuscar (Stil-Texte CC BY-NC), Video Shotcraft (Werbefilme für Webseiten, kein Creator-Nutzen), HyperFrames (braucht Render-Server), GSAP (nicht nötig, Titel zeichnet der Canvas), Voicebox (Desktop-Programm, Binärdateien GPL-3.0; Stimme klonen bräuchte einen Server).

## D-143: Vorbild Shot für Shot

- Vorbild REA Video (Apache-2.0), eigene Umsetzung: Function `analyze-video`, Gemini sieht sich ein öffentliches YouTube-Video selbst an (höchstens 90 Sekunden, 8 Aufrufe je Nutzer und Tag). Die App lädt und speichert kein Video (D-097).
- Nur YouTube: Instagram und TikTok geben ihre Videos nicht an Dritte heraus.
- Die Beschreibung ist in eigenen Worten, gesprochener Text wird nicht abgeschrieben.
- Das Ergebnis wird nicht gespeichert. Googles Annahme von YouTube-Links ist als Vorschau gekennzeichnet und kann sich ändern; im freien Kontingent gelten 8 Stunden Video pro Tag für die ganze App.

## D-144: Produktfilm verschoben

Max, 2027-01-02: Ein Produktfilm ergibt nur Sinn, wenn man auch eine Webadresse eingeben kann. Das braucht einen Server. Bis zur Veröffentlichung der App zurückgestellt, dann Feature und Server-Frage erneut vorlegen. Die Screenshot-Variante steht in der Git-Historie (`feat(productFilm)`).

## D-146: Eigene Fassung je Plattform

Max, 2027-01-02: Distribution ist wichtiger als die Erstellung, jede Plattform soll ein zugeschnittenes Video bekommen. Gewählt: „Eigene Fassung plus Hook-Test“. Dies ist Stufe 1, der Hook-Test folgt mit den Instagram-Testreels (PR 39).

- **Ein Schnitt, mehrere Videos:** Gespeichert werden in `timeline_json.versions` nur die Abweichungen (Einstieg im Bild, vorangestellte Stelle, behaltene Abschnitte, Caption). `buildVersion` macht daraus die Zeitleiste für Vorschau und Export. Keine Migration.
- **Vorschlag per KI:** `post-assistant`, Aktion `versions`, im selben Tageslimit wie die Captions. Die KI nennt nur Zeilen der Untertitel, geschnitten wird also nie mitten im Satz. Nie mehr als die Hälfte und nie unter 8 Sekunden. Ohne Untertitel oder KI bleibt der Einstieg von Hand.
- **Randbereiche:** Texte rücken aus den Flächen, die Instagram, TikTok und YouTube mit eigenen Bedienelementen verdecken. Die Maße sind Richtwerte aus einem Leitfaden Dritter, keine Angaben der Plattformen.
- **Ändert sich der Schnitt**, verfallen gemerkte Stellen, Einstieg und Caption bleiben. Der Export zeigt die Fassungen dann zuerst.
- **Posten:** `publish-post` nimmt je Plattform die eigene Datei (`videoFor`) und prüft den Ordner wie bisher. Plattformen ohne Fassung und Snapchat bekommen `output_path`, die zuerst erstellte Fassung. Geplante Beiträge ebenso.
- **Kosten:** Alle Fassungen eines Exports zählen als ein Video im Limit. Jede ist aber eine eigene Datei im kostenlosen Speicher (bis zu dreimal so viel Platz), gleiche Fassungen werden nur einmal erstellt.
- Serien im Autopilot haben noch keine eigenen Fassungen. Eine Zuordnung zum Abo ist noch nicht entschieden.

## D-147: Demo-Modus zeigt echte Aufnahmen

Wunsch Max: keine gezeichneten Personen, Striche und Kreise mehr in der Demo.

- `public/demo` enthält zehn Hochkant-Clips (540×960, 5 s, ohne Ton) mit je einem Titelbild. Sie ersetzen die gezeichneten Titelbilder und in der Demo auch die 3D-Loops.
- Quelle ist Mixkit, alle unter der „Stock Video Free License“ (kommerziell nutzbar, ohne Namensnennung). Clip-Nummern: abos 42136, fehler 43269, hook 34487, prompt 41183, setup 42316, tabelle 44789, tage30 42323, tools 39851, woche 41289, abend 43395.
- Eigene Reels von Max können dieselben Dateinamen ersetzen. Dann in `features/demo/files.ts` die Dateigrößen anpassen.
- Die 3D-Loops bleiben auf der Anmeldeseite und bei den Trend-Themen außerhalb der Demo.
- Auch die drei Bilder der Vorlagen-Auswahl sind jetzt Standbilder aus diesen Clips statt Zeichnungen. Sie gelten für die ganze App, nicht nur die Demo.

## D-148: Hook-Test mit Instagram-Testreels

Max, 2026-12-29: Testreels aus der App posten (PR 39, hier übernommen). Max, 2027-01-02: „Ja, Hook-Test bauen“, Stufe 2 nach D-146.

- **Testreel:** `posts.trial`, gesendet als `trial_params.graduation_strategy = MANUAL`, sofort und geplant. Für alle freigeben geht laut Meta nur in der Instagram-App, deshalb führt ein Link dorthin.
- **Hook-Test:** Die Instagram-Fassung bekommt einen zweiten Einstieg (`versions.instagram.test`), sonst ist das Video gleich. Es entsteht ein zweites fertiges Video, beide zählen im Limit als eins. Ein Test ist immer zwei Beiträge (`posts.variant` a und b) als Testreel, gleichzeitig gepostet, damit Uhrzeit und Alter gleich sind. Scheitert einer, postet der nächste Versuch nur den fehlenden.
- **Ergebnis:** nach 48 Stunden, weil Instagram Zahlen so lange verspätet liefern kann. Es zählt, wie viele in den ersten 3 Sekunden weiterwischen (`reels_skip_rate`). Gewinner nur bei einem Abstand, der mit rund 90 % Sicherheit kein Zufall ist. Fehlt die Quote, zählt die Sehdauer ab 15 % Unterschied. Beide brauchen mindestens 100 Aufrufe. 100 und 15 % sind eigene Richtwerte.
- **Abruf:** Ob Instagram Testreels in der Beitragsliste nennt, ist nicht dokumentiert. Fehlende holt `sync-insights` 30 Tage lang einzeln über ihre ID.
- **Lernen:** Testreels zählen nicht bei „woraus die Ideen lernen“ und der besten Uhrzeit (`social_videos.trial`), sie erreichen ja nur Nicht-Follower. Das gilt auch nach dem Freigeben, denn das meldet Instagram nicht.
- **Ungeklärt bis zum ersten echten Test:** ob Instagram zwei fast gleiche Testreels in der Reichweite bremst (die Hilfe warnt laut Drittseiten davor) und ob das Konto zugelassen ist (laut Drittseiten ab 200 Followern). Nur mit nachgebauten Antworten getestet.

## D-150: Geld verdienen mit bezahlten Kampagnen

Max, 2027-01-02: „Erst Liste, später Marktplatz“, dann „Jetzt bauen“. Stufe 3 nach D-146 und D-148.

- **Liste fremder Programme** (`features/earn/programs.ts`, Texte in i18n), fest in der App statt in der Datenbank: Keiner der Anbieter bietet eine offene Schnittstelle für seine Kampagnen, die wir gefunden haben. Jede Angabe trägt das Prüfdatum `CHECKED_ON`; wer sie ändert, prüft beim Anbieter und setzt das Datum neu. Geld, Verträge und Auszahlung laufen nur dort, MaxPost AI bekommt nichts und verspricht nichts.
- Nicht aufgenommen: Vyro (offizielle Angaben nicht prüfbar), TikTok Shop (widersprüchliche Angaben). Bei Influee und Speekly liefert man nur ab, deshalb kann man dort keine Kampagne übernehmen.
- **Kampagne übernehmen:** von Hand, weil es keinen Abruf gibt (`campaigns`). `create-custom-idea` mit `campaignId` schreibt das Skript nach den Vorgaben und zählt im selben Kontingent wie „Eigene Idee“. Produktfunktionen, Preise und Erfahrungen darf die KI nicht erfinden. Pflicht-Hashtags ergänzt der Server.
- **Einnahmen:** Schätzung aus den eingetragenen Sätzen und den Aufrufen der Insights, immer als geschätzt bezeichnet. Eingereicht und ausgezahlt trägt der Nutzer ein. Das steht in `campaign_entries`, weil Clients gepostete Beiträge nicht ändern dürfen.
- **Kennzeichnung:** Projekte einer Kampagne haben `timeline_json.adLabel`. „Werbung“ steht dann im ganzen Video und als erstes Wort der Caption (Leitfaden der Medienanstalten), auch beim geplanten Posten; `publish-post` setzt es notfalls selbst. YouTube bekommt `hasPaidProductPlacement`. Für Instagram braucht die Kennzeichnung per Schnittstelle den Facebook-Login und TikTok bekommt nur Entwürfe, dort schaltet der Nutzer sie selbst ein. Im Studio lässt sich der Schalter für jedes Video setzen. Ersetzt keine Rechtsberatung.
- **Offen:** eigener Marktplatz, Zuordnung zum Abo, Mindestalter. YouTubes Feld und das KI-Skript sind nur mit nachgebauten Antworten getestet.
