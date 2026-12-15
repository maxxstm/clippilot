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
- **UI:** eigene kleine Bausteine in `src/components`, Theme mit hell/dunkel in `src/theme` (Kontrast per Test gesichert).
- **PWA:** `public/manifest.webmanifest` + Icons; `scripts/postexport.mjs` ergänzt Manifest- und iOS-Tags in `dist/index.html`.
  `public/_headers` setzt Sicherheits- und Cache-Header auf Cloudflare Pages.

## Auth

E-Mail ohne Passwort (`signInWithOtp`, PKCE). Die Mail enthält Link **und** 6-stelligen Code (D-008):

- Link → `<origin>/auth/callback?code=…` (Web) bzw. `clippilot://auth/callback?code=…` (Native) → `exchangeCodeForSession`.
- Code → `verifyOtp({ type: 'email' })` direkt im Login-Screen.
  Bei Registrierung legt der Trigger `on_auth_user_created` die Zeile in `profiles` an.

## Datenbank

Schema in `supabase/migrations/20261215120000_initial_schema.sql`, Überblick in `CLAUDE.md` §4. Prinzipien:
RLS auf allen Tabellen, `(select auth.uid())`-Policies, explizite GRANTs, zusammengesetzte FKs gegen
Cross-Tenant-Verweise, sicherheitskritische Schreibvorgänge nur per service_role (D-011 – D-014). Tests: `supabase/tests/rls.test.sql`.

## Adapter (Zielbild, Umsetzung ab Phase 2)

Alles Externe liegt hinter einem Interface in `apps/mobile/src/adapters` bzw. in Edge Functions unter `supabase/functions/_shared/adapters`:

| Interface       | Erste Implementierung                      | Später                              |
| --------------- | ------------------------------------------ | ----------------------------------- |
| `IdeaGenerator` | Gemini Free Tier oder Claude (Mini-Budget) | beliebiges LLM                      |
| `ViralSource`   | Tabelle `viral_references`                 | Scraper-Dienst                      |
| `Publisher`     | Teilen-Menü/Export                         | Upload-Post, direkte Plattform-APIs |
| `RenderBackend` | FFmpeg-Worker lokal/GitHub Actions         | VPS                                 |
| `Storage`       | Supabase Storage                           | S3-kompatibel                       |

## CI/CD

- `ci.yml` (PR + main): Typecheck, Lint, Prettier, Vitest · Supabase-DB starten + pgTAP · Web-Build + Playwright-Smoke.
- `deploy.yml` (nach grüner CI auf main): `supabase db push` → Web-Build → `wrangler pages deploy`. Fehlende Secrets → Schritt wird mit Warnung übersprungen.
