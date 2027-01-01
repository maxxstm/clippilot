---
name: clippilot-posten
description: Rohclips zu kurzen Hochkant-Videos schneiden, über ClipPilot posten oder planen und nachverfolgen.
version: 1.0.0
---

# Videos mit ClipPilot posten

## Wann

Der Nutzer gibt dir Rohclips oder bittet dich, Videos zu posten, zu planen oder nachzusehen, was wann rausging.

## Voraussetzungen

- `clippilot.mjs` aus diesem Ordner, Node 20+, `ffmpeg` und `ffprobe`.
- `CLIPPILOT_API_KEY` in `~/.hermes/.env`. Den Schlüssel nie ausgeben, speichern oder mitschicken.
- Rohclips liegen lokal, zum Beispiel in einem synchronisierten Google-Drive-Ordner. Rohdateien nie verändern oder löschen.

## Ablauf

1. `node clippilot.mjs footage` – diese Dateien stecken schon in einem Beitrag. Nicht noch einmal verwenden, außer der Nutzer will es.
2. `node clippilot.mjs accounts` – verbundene Konten, Nischen und `postMode`.
3. Clips auswählen und schneiden:
   `node clippilot.mjs cut a.mov b.mov -o video.mp4`
   Pausen werden entfernt. Querformat mit `--fit blur`. Untertitel nur, wenn du eine SRT-Datei hast, die zum
   **geschnittenen** Video passt: erst schneiden, dann das Ergebnis transkribieren und mit
   `cut video.mp4 --keep-silence --subs subs.srt -o video-untertitelt.mp4` einbrennen.
4. Ergebnis prüfen (Länge, Ton, Bildausschnitt), bevor du es einreichst.
5. Posten:
   `node clippilot.mjs post video.mp4 --platform instagram --caption "…" --title "…" --footage a.mov --footage b.mov --key a-b-instagram`
   - Später: `--at 2027-01-05T18:00:00+01:00`.
   - Mit KI erzeugtes Bild oder KI-Stimme: immer `--ai`.
   - Weitere Plattform ohne neuen Upload: `post --video <videoId> --platform youtube …`.
6. Stand prüfen: `node clippilot.mjs status <id>`, Übersicht: `node clippilot.mjs posts`.

## Stände

- `waiting_approval`: Der Nutzer muss in der App freigeben. **Nicht** erneut einreichen.
- `planned`, `processing`: läuft von selbst.
- `inbox`: TikTok-Entwurf, der Nutzer postet ihn in der TikTok-App fertig.
- `published`: fertig, `permalink` ist der Link.
- `failed`: `error` lesen. Erst die Ursache klären, dann höchstens einmal neu einreichen.
- `rejected`, `cancelled`: der Nutzer will es so nicht. Nachfragen, nicht neu einreichen.

## Wenn etwas abgelehnt wird

- `already_submitted`, `already_posted`: gibt es schon, nichts tun.
- `not_connected`, `choose_account`, `plan_limit`: dem Nutzer sagen, nicht wiederholen.
- `rate_limited`: eine Minute warten.

Dieselben Funktionen gibt es als MCP-Server `clippilot` (Eintrag in `~/.hermes/config.yaml`, siehe App unter
Profil → Agents). Schneiden geht nur mit `clippilot.mjs`, das Video verlässt deinen Rechner erst beim Hochladen.
