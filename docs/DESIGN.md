# Design-System „Licht“

Begründung: D-056 in `DECISIONS.md`. Quelle aller Werte: `apps/mobile/src/theme/`.

## Idee

ClipPilot führt durch einen Drehtag, deshalb ist die Oberfläche eine dunkle Bühne, auf der Licht zeigt, worauf es ankommt.

- **Schwarz, Weiß, Magenta** (D-058): Schwarz ist die Bühne, Weiß trägt die Inhalte (D-059), Magenta zeigt, was man tun kann oder gewählt hat. `primary` ist für Flächen, Rahmen und Linien, `highlight` (heller) für Schrift und Symbole auf Dunkel, `accent` (Weiß) für Textknöpfe. Hinweise sind neutral grau.
- **Weiße Flächen** sind `Card`, `List`, `ChoiceRow`, `EmptyState`, `ConfirmDialog`, Eingabefelder und die Navigation. `Paper` schaltet darin alle Farben um; für eigene weiße Flächen `<Paper>` mit `paper.surface` benutzen.
- **Drei Lichter** gehören zu den drei Ideen des Tages: Magenta, Graphit, Silber.
- **Sucher-Ecken** sind das Erkennungszeichen: Logo, App-Symbol, Ideen-Karten, leere Zustände, Erfolg und Fehler.

## Regeln

1. Eine Hauptaktion pro Bildschirm, bei Formularen und Abläufen fest am unteren Rand (`Screen footer`).
2. Glas nur für schwebende Ebenen: Fußleiste, Schildchen auf Bildern.
3. Flächen trennen sich durch Helligkeit, nicht durch Rahmen. Rahmen zeigen Eingabe oder Auswahl.
4. Zusammengehöriges steht in einer `List`, nicht in einzelnen Karten.
5. Lange Anleitungen zeigen nur den aktuellen Schritt (`Instructions`), Details klappen auf (`Disclosure`).
6. Keine Farben, Abstände oder Schriftgrößen in Screens, sondern Tokens. Keine Emojis als Symbole, sondern `Icon`.
7. Farbe ist nie das einzige Signal: Auswahl hat ein Häkchen, Fehler haben Text.

## Tokens

| Bereich  | Datei       | Inhalt                                                                                                |
| -------- | ----------- | ----------------------------------------------------------------------------------------------------- |
| Farben   | `colors.ts` | `palette` (Bühne), `paper` (Weiß), `primaryGradient`, `lights`, `glass`                               |
| Schrift  | `tokens.ts` | `type`: Funnel Display für Überschriften, Funnel Sans für Text; lokal ausgeliefert (`fonts.ts`)       |
| Maße     | `tokens.ts` | `spacing`, `radius`, `touch` (48), `layout` (Lesespalte 640, Seitenleiste ab 900, breite Fläche 1040) |
| Bewegung | `tokens.ts` | `motion`, `transition`; „Bewegung reduzieren“ wird global und in `useReducedMotion` beachtet          |

Kontraste (WCAG AA, 4.5:1) prüft `contrast.test.ts`.

## Bausteine (`src/components`)

- **Gerüst:** `Screen` (tab, stack, full), `ScreenHeader`, `AppHeader`, `TabBar`, `PageHead`, `Glass`
- **Inhalt:** `AppText`, `Card`, `List`/`ListRow`, `Icon`/`IconTile`, `Badge`, `Notice`, `Disclosure`, `Viewfinder`, `Logo`
- **Eingabe:** `Button`, `IconButton`, `TextField`, `ChipGroup`, `ChoiceRow`, `Segmented`, `Toggle`
- **Zustand:** `StepProgress`, `ProgressBar`, `StepNumber`, `Skeleton`, `LoadingState`, `EmptyState`, `ErrorState`, `StateIcon`

## Was das Audit ergab (2026-12-26)

- Violett-Pink-Verlauf auf Dunkel wirkte wie eine beliebige KI-Vorlage; Verlauf, Neon und Emojis konkurrierten um Aufmerksamkeit.
- Systemschrift ohne klare Stufen, viele Überschriften gleich laut.
- Fast jede Information hatte eine eigene umrandete Karte; mehrere Hauptknöpfe auf einem Bildschirm.
- Hauptaktionen lagen am Ende langer Seiten statt in Daumenreichweite.
- Anleitungen zeigten alle Schritte mit vollem Text auf einmal, „Nische bearbeiten“ war ein einziges langes Formular.
- Doppelte Bausteine (Menüzeile, Auswahlliste, Schrittanzeige) mit eigenen Styles.
- Auf großen Displays blieb die Handy-Ansicht in der Mitte stehen.
