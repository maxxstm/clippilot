/** Platz einer Idee im Karussell: 0 = im Bild, -1 = links daneben, 1 = rechts daneben. Nach der letzten folgt die erste. */
export function slidePlace(index: number, active: number, count: number): number {
  const offset = (index - active + count) % count;
  return offset > count / 2 ? offset - count : offset;
}

export function nextIndex(active: number, step: 1 | -1, count: number): number {
  return (active + step + count) % count;
}

/** Ab dieser Strecke (px) blättert ein Wischen, sonst springt das Reel zurück. */
const SWIPE = 40;

export function swipeStep(dx: number): 1 | -1 | null {
  if (Math.abs(dx) < SWIPE) return null;
  return dx < 0 ? 1 : -1;
}

/** Schwarzer Rand des iPhones rund um das Bild. */
export const BEZEL = 9;
/** Pfeile links und rechts samt Abstand. */
const ARROWS = 122;

/**
 * Größe des iPhones: Zusammen mit Kopf, Text und „Zur Idee“ soll es über die Navigation passen.
 * Ohne Text wird es größer.
 */
/** Darunter (z. B. iPhone SE, 667 px) wird das iPhone kleiner und der Hook entfällt, damit „Zur Idee“ sichtbar bleibt. */
export const SHORT_SCREEN = 700;

export function phoneSize(screen: { width: number; height: number }, text: boolean): { width: number; height: number } {
  // Kopf (auch zweizeilig), Titel, Hook, Zahlen, Knopf und Navigation brauchen rund 470 px, ohne Text 340
  const free = screen.height - (text ? 470 : 340);
  // Lieber ein kleineres iPhone als ein Knopf hinter der Navigation
  const least = screen.height < SHORT_SCREEN ? 210 : text ? 270 : 340;
  const byHeight = Math.min(Math.max(free, least), text ? 520 : 600);
  const byWidth = Math.min(screen.width, 640) - ARROWS;
  // Das Bild ist genau 9:16 in ganzen Pixeln, so passt jedes Reel ohne Beschnitt und ohne Spalt hinein
  const unit = Math.floor(Math.min((byHeight - 2 * BEZEL) / 16, (byWidth - 2 * BEZEL) / 9));
  return { width: unit * 9 + 2 * BEZEL, height: unit * 16 + 2 * BEZEL };
}

/**
 * Player der Plattformen als Hintergrund (D-063): so vergrößert, dass nur das Video im Rahmen liegt.
 * Instagram zeigt oben 54 px Profilzeile, darunter das Reel ganz in einer Fläche 4:5 (nachgemessen); YouTube zeigt es in 9:16.
 * Oben und unten fällt je 1 px weg, damit vom weißen Player nichts durchscheint.
 */
export function embedCover(embed: string, frame: { width: number; height: number }) {
  if (!embed.includes('instagram.com')) {
    const width = Math.max(frame.width, Math.ceil((frame.height * 9) / 16));
    return { width, height: frame.height, left: (frame.width - width) / 2, top: 0 };
  }
  const width = 340;
  const scale = Math.max(frame.width / width, frame.height / 423);
  return {
    width,
    height: 900,
    left: (frame.width - width * scale) / 2,
    top: -55 * scale,
    transform: `scale(${scale})`,
    transformOrigin: 'top left',
  };
}
