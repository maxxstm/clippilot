# Render-Worker (Platzhalter)

TODO(phase-3): FFmpeg-Worker (Node.js, Docker). Holt Jobs aus der Tabelle `render_jobs`
(status `queued`), schneidet nach `projects.timeline_json` (9:16, Untertitel via Whisper)
und schreibt Ergebnis + Fortschritt zurück. Läuft zuerst lokal/GitHub Actions, später auf einem kleinen VPS.

Siehe docs/ARCHITECTURE.md und docs/DECISIONS.md (D-010).
