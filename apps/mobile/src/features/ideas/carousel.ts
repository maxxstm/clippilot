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

/** Breite zu Höhe des iPhone-Rahmens. */
const PHONE_RATIO = 212 / 430;
/** Pfeile links und rechts samt Abstand. */
const ARROWS = 122;

/**
 * Größe des iPhones: Zusammen mit Kopf, Text und „Zur Idee“ soll es über die Navigation passen.
 * Ohne Text wird es größer.
 */
export function phoneSize(screen: { width: number; height: number }, text: boolean): { width: number; height: number } {
  const free = screen.height - (text ? 420 : 316);
  const byHeight = Math.min(Math.max(free, text ? 340 : 400), text ? 520 : 600);
  const width = Math.round(Math.min(byHeight * PHONE_RATIO, Math.min(screen.width, 640) - ARROWS));
  return { width, height: Math.round(width / PHONE_RATIO) };
}

/**
 * Player der Plattformen als Hintergrund (D-063): so vergrößert, dass nur das Video im Rahmen liegt.
 * Instagram zeigt oben 56 px Profilzeile und darunter mindestens ein Bild im Format 4:5, YouTube das Short in 9:16.
 */
export function embedCover(embed: string, frame: { width: number; height: number }) {
  if (!embed.includes('instagram.com')) {
    const width = Math.max(frame.width, Math.ceil((frame.height * 9) / 16));
    return { width, height: frame.height, left: (frame.width - width) / 2, top: 0 };
  }
  const width = 340;
  const scale = Math.max(frame.width / width, frame.height / 425) * 1.02;
  return {
    width,
    height: 900,
    left: (frame.width - width * scale) / 2,
    top: -57 * scale,
    transform: `scale(${scale})`,
    transformOrigin: 'top left',
  };
}
