# iPhone-App

Die native iPhone-App entsteht aus demselben Code wie die Web-App. Eigene Fassungen liegen als `*.ios.ts(x)` daneben (D-128), der Videoschnitt ist ein Swift-Modul in `apps/mobile/modules/clip-render` (D-126).

## Was automatisch geprüft ist (`.github/workflows/ios.yml`)

- Swift-Tests rendern echte Videos und prüfen Länge, Format, Tonspur, Drehung, Tempo und einzelne Bildpunkte.
- Die App wird für den Simulator gebaut, gestartet und fotografiert (Artefakt `ios-start`).

## Was ungetestet ist

Alles, was eine Anmeldung oder einen Finger braucht, wurde noch nie ausgeführt:

- Studio-Oberfläche: Vorschau, Zeitleiste ziehen und kürzen, Texte verschieben, Regler.
- Kamera mit Teleprompter, Sprachaufnahme, Videos und Musik wählen.
- Export auf einem echten Gerät samt Hochladen, Teilen, Titelbild, Reel-Player, Verbinden der Konten, KI-Zustimmung.
- Ob das Bild aus Swift genau wie im Browser aussieht (Schrift, Farbfilter).

## Was noch fehlt

- Erinnerungen (Push braucht das Apple-Konto).
- Käufe in der App (Apple verlangt In-App-Purchase); bis dahin zeigt die App keine Preise.
- Bewegter Reel-Hintergrund auf „Heute“ (nur Standbild).
- Upload zu TestFlight: Der Workflow `testflight.yml` ist vorbereitet, signiert und hochgeladen wurde aber noch nie (D-131).

## Was Max beitragen muss

1. **Apple Developer Program** abschließen, 99 US-Dollar pro Jahr: https://developer.apple.com/programs/enroll/ → „Start your enrollment“ → als Einzelperson (Individual). Man muss volljährig sein.
2. **Ein iPhone zum Testen** (eigenes genügt), darauf die App **TestFlight** installieren.
3. **API-Schlüssel für den automatischen Upload:** https://appstoreconnect.apple.com → Users and Access → Integrations → App Store Connect API → „+“, Rolle **Admin**. Dann auf https://github.com/maxxstm/clippilot/settings/secrets/actions → „New repository secret“ viermal anlegen: `ASC_KEY_ID` (Key-ID), `ASC_ISSUER_ID` (Issuer-ID), `ASC_KEY_P8` (ganzer Inhalt der `.p8`-Datei) und `APPLE_TEAM_ID` (https://developer.apple.com/account → „Membership details“ → Team ID). Nie in den Chat oder ins Repo.
4. **App anlegen:** App Store Connect → Apps → „+“ → Bundle-ID `app.clippilot`.
5. **Supabase:** Dashboard → Authentication → URL Configuration → Redirect URLs → `clippilot://auth/callback` hinzufügen (für den Anmelde-Link; der Code per Mail geht auch ohne).
6. **Für die Prüfung durch Apple:** Support-Mail, Impressum, ein Prüfkonto mit Passwort (siehe D-087).

## Hochladen

Sind die Schritte 1, 3 und 4 erledigt: GitHub → Actions → „TestFlight“ → „Run workflow“ (geht, sobald PR 49 gemergt ist). Danach erscheint der Build nach einigen Minuten in App Store Connect unter TestFlight.

Nach dem Mergen muss `social-connect` neu ausgeliefert werden, sonst klappt das Verbinden auf dem iPhone nicht (D-130).
