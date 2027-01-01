# Architektur

## Überblick

```
┌────────────────────────┐      HTTPS (supabase-js, RLS)      ┌──────────────────────────┐
│ apps/mobile (Expo)     │ ─────────────────────────────────▶ │ Supabase                 │
│  iOS / Android / PWA   │ ◀── Realtime (ab Phase 3) ──────── │  Auth · Postgres · RLS   │
└──────────┬─────────────┘                                    │  Storage · Edge Functions│
           │ statischer Web-Build                             │  pg_cron                 │
           ▼                                                  └────────┬─────────┬───────┘
┌────────────────────────┐                                             │         │
│ Cloudflare Pages       │                 render_jobs (Queue) ────────┘         │ /agent/v1 (Phase 5)
└────────────────────────┘                          ▼                            ▼
                                   ┌──────────────────────────┐     ┌──────────────────────┐
                                   │ services/render-worker   │     │ Hermes-Agents        │
                                   │ FFmpeg, Whisper (Ph. 3)  │     │ (API-Key + Scopes)   │
                                   └──────────────────────────┘     └──────────────────────┘
```

## App (`apps/mobile`)

- **Routing:** Expo Router. Der Root-Layout (`src/app/_layout.tsx`) schützt Routen mit `Stack.Protected`:
  ohne Session → `(auth)/login`; Session ohne abgeschlossenes Onboarding → `onboarding`; sonst → `(app)` mit Tabs
  Heute · Editor · Veröffentlichen · Einstellungen. `auth/callback` ist immer erreichbar (Magic-Link-Landing).
- **Daten:** TanStack Query kapselt Supabase-Aufrufe je Feature (`src/features/*/api.ts`). Validierung mit Zod
  (`src/features/profile/schema.ts`); Formulare arbeiten mit Strings, das Schema wandelt in DB-Werte um.
- **Konfiguration:** `EXPO_PUBLIC_SUPABASE_URL` und `EXPO_PUBLIC_SUPABASE_ANON_KEY` (Publishable Key) werden beim Build
  eingesetzt und per Zod geprüft (`src/lib/env.ts`). Fehlen sie, zeigt die App einen Hinweis statt abzustürzen.
- **i18n:** `src/i18n/de.ts` ist die Quelle; Schlüssel sind typisiert, `en.ts` muss identisch aufgebaut sein.
- **UI:** eigene kleine Bausteine in `src/components`, Tokens in `src/theme` (nur dunkel, Kontrast per Test gesichert). Regeln und Übersicht: `docs/DESIGN.md`.
- **PWA:** `public/manifest.webmanifest` + Icons; `scripts/postexport.mjs` ergänzt Manifest- und iOS-Tags in `dist/index.html`.
  `public/_headers` setzt Sicherheits- und Cache-Header auf Cloudflare Pages.

## Auth

E-Mail ohne Passwort (`signInWithOtp`, PKCE). Die Mail enthält Link **und** 6-stelligen Code (D-008):

- Link → `<origin>/auth/callback?code=…` (Web) bzw. `clippilot://auth/callback?code=…` (Native) → `exchangeCodeForSession`.
- Code → `verifyOtp({ type: 'email' })` direkt im Login-Screen.
  Bei Registrierung legt der Trigger `on_auth_user_created` die Zeile in `profiles` an.

## Datenbank

Schema in `supabase/migrations/20261219145543_initial_schema.sql`, Überblick in `CLAUDE.md` §4. Prinzipien:
RLS auf allen Tabellen, `(select auth.uid())`-Policies, explizite GRANTs, zusammengesetzte FKs gegen
Cross-Tenant-Verweise, sicherheitskritische Schreibvorgänge nur per service_role (D-011 – D-014). Tests: `supabase/tests/rls.test.sql`.

## Tägliche Ideen (Phase 2)

```
pg_cron 03:30 UTC → public.invoke_trend_research() → pg_net POST {functions_url}/research-trends, ein Aufruf pro aktiver Nische (D-061)
  → claim_trend_run (1× pro Tag, Monatsbudget) → Apify (beliebte Reels zum Thema, D-068; fehlende Videos pro Reel, D-063) → trend_reels (nur Link und Zahlen, keine Kopien, D-097) → Beispiele an die Tagesideen → danach gesprochener Text im Hintergrund
pg_cron jede Minute → public.invoke_due_posts() → nur wenn etwas ansteht: publish-post {action:'due'} → claim_due_posts → Upload auf posts.social_account_id (D-065, D-072)
pg_cron alle 5 Min. → public.invoke_notifications() → nur wenn etwas fällig ist: notify {action:'due'} → claim_notifications → Web Push (D-070)
Laptop alle 60 s → POST agent/v1/render-jobs/claim (API-Schlüssel) → claim_render_job → rendern → signierter Upload nach renders → complete → projects.status = ready (D-077)
Eigener Agent → POST agent/v1/videos → Upload nach renders → POST agent/v1/posts → agent_submissions → (Freigabe in der App) → publishService → posts (source agent) (D-111 bis D-114)
pg_cron alle 5 Min. → public.invoke_series() → advance_series (Zustände, Termine, geplante Beiträge) → nur wenn etwas zu vertonen oder aufzuräumen ist: series → Gemini TTS + Gegenprobe → voice-takes → render_jobs → Laptop → Freigabe → posts (planned) (D-082)
                  … derselbe Aufruf erledigt eine Arbeit am Themenvorrat: Thema suchen, Quellen nachlesen oder Skript schreiben (D-086)
pg_cron stündlich → public.invoke_sync_insights() → nur wenn ein Konto rund 6 Std. alt ist: sync-insights → claim_insight_accounts → social_videos + social_video_days (D-078)
pg_cron 04:00 UTC → public.invoke_daily_ideas() → pg_net POST {functions_url}/generate-daily-ideas (x-cron-secret aus Vault)
App nach Onboarding → supabase.functions.invoke('generate-daily-ideas') (Nutzer-JWT, nur eigene Ideen)
Edge Function → Profile laden → ViralSource.findForNiche() → IdeaGenerator.generate() (Zod-geprüft, Fallback Demo)
             → daily_ideas (3, idempotent pro Tag) + idea_references (je bis zu 3)
```

App: Tab „Heute" zeigt die 3 Karten, ein Tipp öffnet erst das Vorbild-Reel (D-064), `/idea/[id]` zeigt Hook, Skript, Shot-Liste,
Drehumgebung, Caption + Hashtags (kopierbar) und Beispiel-Links (Deep Link → App, sonst Web).

## Studio (D-069)

`projects.timeline_json` beschreibt den Schnitt (`features/editor/timeline.ts`, reine Funktionen mit Tests). `Player` spielt ihn live ab,
`BrowserRenderEngine` erstellt daraus das Video; beide zeichnen mit `compose.drawFrame`. Originalclips bleiben in IndexedDB (`fileStore.ts`),
hochgeladen wird nur das fertige Video. Oberfläche: `features/editor/studio/` (`Studio`, `Preview`, `Tracks`, `Toolbar`, `ToolPanel`).

Gedreht wird im Studio mit Teleprompter (`CameraRecorder`), die Aufnahme bleibt wie jeder Clip auf dem Gerät (D-085).

## Adapter

Alles Externe liegt hinter einem Interface (serverseitig unter `supabase/functions/_shared/`):

| Interface       | Erste Implementierung                         | Später                            |
| --------------- | --------------------------------------------- | --------------------------------- |
| `IdeaGenerator` | Gemini Free Tier oder Claude (Mini-Budget)    | beliebiges LLM                    |
| `ViralSource`   | YouTube Data API + Tabelle `viral_references` | Scraper-Dienst (Instagram/TikTok) |
| `Publisher`     | Instagram, TikTok, YouTube (`publish-post`)   | weitere Plattformen               |
| `RenderBackend` | `BrowserRenderEngine` (WebCodecs, D-034)      | VPS                               |
| `Storage`       | Supabase Storage                              | S3-kompatibel                     |

## CI/CD

- `ci.yml` (PR + main): Typecheck, Lint, Prettier, Vitest · Supabase-DB starten + pgTAP · Web-Build + Playwright-Smoke.
- `deploy.yml` (nach grüner CI auf main): `supabase db push` → Web-Build → `wrangler pages deploy`. Fehlende Secrets → Schritt wird mit Warnung übersprungen.

## Abos und Münzen (D-084)

```
App → billing {action:'checkout'} → contracts (pending) → Kasse von Stripe → zurück auf /subscription?done=<Vertrag>
Stripe → billing (Signatur geprüft) → Stand frisch von Stripe laden → apply_subscription / apply_coin_purchase → profiles.plan, coin_ledger
App → billing {action:'portal'|'cancel'|'resume'|'withdraw'} → Stripe → derselbe Weg zurück
Export: App → start_export → consume_usage; der Trigger projects_enforce_export prüft beim Speichern noch einmal
Posten: publish-post → consume_usage, bei Absage refund_usage
```

Schalter in `billing_settings`: `limits_enforced` (Grenzen gelten), `sales_open` (alle dürfen kaufen), `live_allowed` (echtes Geld).
