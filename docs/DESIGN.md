# Design-System „Licht“

Begründung: D-056 in `DECISIONS.md`. Quelle aller Werte: `apps/mobile/src/theme/`.

## Idee

Max Media AI führt durch einen Drehtag, deshalb ist die Oberfläche eine dunkle Bühne, auf der Licht zeigt, worauf es ankommt.

- **Schwarz, Weiß, Magenta** (D-058): Schwarz trägt die Flächen, Weiß die Schrift, Magenta zeigt, was man tun kann oder gewählt hat. `primary` ist für Flächen, Rahmen und Linien, `highlight` (heller) für Schrift und Symbole auf Dunkel, `primaryMuted` für zweitrangige Knöpfe, `accent` (Weiß) für Verweise. Hinweise sind neutral grau.
- **Dunkelgrün** (`autocut`) gehört allein dem Autocut im Studio (D-141).
- **Weiß als Fläche** gibt es nur bei Eingabefeldern (`TextField`, D-059): Weiß heißt „hier ausfüllen“.
- **Drei Lichter** gehören zu den drei Ideen des Tages: Magenta, Graphit, Silber.
- **Sucher-Ecken** sind das Erkennungszeichen: Logo, App-Symbol, leere Zustände, Erfolg und Fehler.

## Regeln

1. Eine Hauptaktion pro Bildschirm, bei Formularen und Abläufen fest am unteren Rand (`Screen footer`).
2. Glas nur für schwebende Ebenen: Navigation, Fußleiste, Schildchen auf Bildern. Einzige farbige Ausnahme ist der dringende Hinweis `ConnectAlert` (D-081).
3. Flächen trennen sich durch Helligkeit, nicht durch Rahmen. Rahmen zeigen Eingabe oder Auswahl.
4. Zusammengehöriges steht in einer `List`, nicht in einzelnen Karten.
5. Lange Anleitungen zeigen nur den aktuellen Schritt (`Instructions`), Details klappen auf (`Disclosure`).
6. Keine Farben, Abstände oder Schriftgrößen in Screens, sondern Tokens. Keine Emojis als Symbole, sondern `Icon`.
7. Farbe ist nie das einzige Signal: Auswahl hat ein Häkchen, Fehler haben Text.

## Tokens

| Bereich  | Datei       | Inhalt                                                                                                |
| -------- | ----------- | ----------------------------------------------------------------------------------------------------- |
| Farben   | `colors.ts` | `palette`, `primaryGradient`, `lights` (drei Lichter), `glass`                                        |
| Schrift  | `tokens.ts` | `type`: Funnel Display für Überschriften, Funnel Sans für Text; lokal ausgeliefert (`fonts.ts`)       |
| Maße     | `tokens.ts` | `spacing`, `radius`, `touch` (48), `layout` (Lesespalte 640, Seitenleiste ab 900, breite Fläche 1040) |
| Bewegung | `tokens.ts` | `motion`, `transition`; „Bewegung reduzieren“ wird global und in `useReducedMotion` beachtet          |

Kontraste (WCAG AA, 4.5:1) prüft `contrast.test.ts`.

## Bausteine (`src/components`)

- **Gerüst:** `Screen` (tab, stack, full), `ScreenHeader`, `AppHeader`, `TabBar`, `PageHead`, `Glass`
- **Inhalt:** `AppText`, `Card`, `List`/`ListRow`, `Icon`/`IconTile`, `Badge`, `Notice`, `Disclosure`, `Viewfinder`, `Logo`
- **Heute:** `PhoneFrame` (feststehender iPhone-Rahmen mit Magenta-Insel, D-075), Farben `device`. Text steht nie auf dem Reel, sondern darunter.
- **Profil** (`features/profile/ProfileMenu`): weiße Abschnittsüberschrift mit Magenta-Strich, Nischen-Funktionen als zweispaltige Kacheln, Symbole weiß auf `primaryMuted`, Rechtliches ohne Symbolfläche. Die aktive Nische ist die einzige volle Magenta-Fläche.
- **Schalter oben rechts:** `TogglePill` („Text an“, „Demo an“), höchstens einer pro Seite.
- **Zahlen:** `features/insights/parts` (`VideoTile`, `AccountBars`, `DayChart`): Balken nur in Magenta, die Plattform zeigt das Symbol. Unbekanntes ist ein Strich oder ein Satz, nie 0.
- **Eingabe:** `Button`, `IconButton`, `TextField`, `ChipGroup`, `ChoiceRow`, `Segmented`, `Toggle`, `Slider`, `TimeField`
- **Start:** `Intro` (Startanimation), `FormatPicker`/`FormatSheet` in `features/formats` (Auswahl der Vorlage, D-073). Die Farben `comic` gehören nur zu den Bildern der Vorlage.
- **Zustand:** `StepProgress`, `ProgressBar`, `StepNumber`, `Skeleton`, `LoadingState`, `EmptyState`, `ErrorState`, `StateIcon`
- **Studio:** eigener Vollbild-Aufbau (Livebild, Zeitleiste, Werkzeugleiste). Werkzeuge öffnen ein `Panel` unter dem Bild, damit die Wirkung sichtbar bleibt; nur Hinzufügen, Skript und Titel nutzen ein `Sheet`.

## Was das Audit ergab (2026-12-26)

- Violett-Pink-Verlauf auf Dunkel wirkte wie eine beliebige KI-Vorlage; Verlauf, Neon und Emojis konkurrierten um Aufmerksamkeit.
- Systemschrift ohne klare Stufen, viele Überschriften gleich laut.
- Fast jede Information hatte eine eigene umrandete Karte; mehrere Hauptknöpfe auf einem Bildschirm.
- Hauptaktionen lagen am Ende langer Seiten statt in Daumenreichweite.
- Anleitungen zeigten alle Schritte mit vollem Text auf einmal, „Nische bearbeiten“ war ein einziges langes Formular.
- Doppelte Bausteine (Menüzeile, Auswahlliste, Schrittanzeige) mit eigenen Styles.
- Auf großen Displays blieb die Handy-Ansicht in der Mitte stehen.
