/**
 * Bewegungen für Produktfilme (D-144): Kamera, Übergänge und große Wörter. Alles hängt nur von der Zeit und den
 * übergebenen Bildern und Texten ab, damit auch andere Vorlagen die Bewegungen nutzen können.
 */
import { OUT_H, OUT_W } from '@/features/editor/compose';
import { wrapLines } from '@/features/editor/timeline';

export type Ctx = CanvasRenderingContext2D;
export type Picture = { image: CanvasImageSource; width: number; height: number };

const FONT = 'FunnelDisplay_700Bold, "Helvetica Neue", Arial, sans-serif';

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
export const easeOut = (n: number) => 1 - (1 - clamp01(n)) ** 3;
export const easeInOut = (n: number) => {
  const p = clamp01(n);
  return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
};

/** Hintergrund: dunkel mit wanderndem Licht in der Akzentfarbe. */
export function backdrop(ctx: Ctx, accent: string, time: number) {
  ctx.fillStyle = '#0B0B0C';
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  const x = OUT_W * (0.5 + 0.3 * Math.sin(time * 0.6));
  const y = OUT_H * (0.35 + 0.15 * Math.cos(time * 0.45));
  const glow = ctx.createRadialGradient(x, y, 0, x, y, OUT_H * 0.7);
  glow.addColorStop(0, accent);
  glow.addColorStop(1, 'rgba(11, 11, 12, 0)');
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  ctx.globalAlpha = 1;
}

/** Große Wörter, die nacheinander hochfliegen. `time` in Sekunden seit Beginn der Einstellung. */
export function words(ctx: Ctx, text: string, time: number, o: { y: number; size: number; color?: string }) {
  ctx.font = `${o.size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(text, OUT_W - 160, (s) => ctx.measureText(s).width);
  const space = ctx.measureText(' ').width;
  let n = 0;
  lines.forEach((line, row) => {
    let x = (OUT_W - ctx.measureText(line).width) / 2;
    const y = o.y + (row - (lines.length - 1) / 2) * o.size * 1.15;
    for (const word of line.split(' ')) {
      const p = easeOut((time - n++ * 0.09) / 0.35);
      ctx.globalAlpha = p;
      ctx.fillStyle = o.color ?? '#FFFFFF';
      ctx.fillText(word, x, y + (1 - p) * o.size * 0.7);
      x += ctx.measureText(word).width + space;
    }
  });
  ctx.globalAlpha = 1;
}

type Rect = { x: number; y: number; w: number; h: number };

/** Gerundetes Fenster mit Schatten; `draw` zeichnet den Inhalt, abgeschnitten an den Ecken. */
function card(ctx: Ctx, r: Rect, draw: () => void) {
  const radius = 36;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 30;
  ctx.fillStyle = '#17171A';
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, radius);
  ctx.clip();
  draw();
  ctx.restore();
}

/** Größe des Fensters: passt in den Rahmen, sehr hohe Bilder werden oben gezeigt und lassen sich scrollen. */
export function windowSize(picture: { width: number; height: number }, maxW: number, maxH: number) {
  const ratio = picture.height / picture.width;
  const w = Math.min(maxW, ratio > 1 ? Math.max(maxH / ratio, maxW * 0.66) : maxW);
  return { w, h: Math.min(maxH, w * ratio) };
}

/** Bild im Fenster; `scroll` 0–1 von oben nach unten, `zoom` vergrößert um die Mitte oben. */
function content(ctx: Ctx, picture: Picture, r: Rect, scroll: number, zoom: number) {
  const scale = (r.w / picture.width) * zoom;
  const w = picture.width * scale;
  const h = picture.height * scale;
  const y = r.y - Math.max(0, h - r.h) * scroll;
  ctx.drawImage(picture.image, r.x - (w - r.w) / 2, y, w, h);
}

/**
 * Bild im Raum gekippt (2,5D): in schmalen Streifen gezeichnet, jeder nach seiner Tiefe skaliert.
 * `angle` 0 = von vorn; positiv dreht die rechte Seite nach hinten.
 */
function tilted(ctx: Ctx, flat: HTMLCanvasElement, cx: number, cy: number, angle: number) {
  const strips = 90;
  const focal = 2200;
  const sw = flat.width / strips;
  const project = (u: number) => {
    const dx = (u - 0.5) * flat.width;
    const scale = focal / (focal + dx * Math.sin(angle));
    return { x: cx + dx * Math.cos(angle) * scale, scale };
  };
  for (let i = 0; i < strips; i++) {
    const a = project(i / strips);
    const b = project((i + 1) / strips);
    const h = flat.height * a.scale;
    ctx.drawImage(flat, i * sw, 0, sw, flat.height, a.x, cy - h / 2, b.x - a.x + 1, h);
  }
}

export const MOVES = ['tilt', 'scroll', 'detail'] as const;
export type Move = (typeof MOVES)[number];

/** Bewegung je Einstellung: abwechselnd, Scrollen nur, wenn das Bild höher ist als sein Fenster. */
export function moveFor(index: number, picture: { width: number; height: number }): Move {
  const move = MOVES[index % MOVES.length] ?? 'tilt';
  const size = windowSize(picture, 900, 1200);
  return move === 'scroll' && (size.w * picture.height) / picture.width <= size.h * 1.15 ? 'detail' : move;
}

/** Zeigt ein Bild mit einer Kamerafahrt. `p` 0–1 über die Einstellung. `flat` ist eine Hilfsfläche. */
export function camera(ctx: Ctx, flat: HTMLCanvasElement, picture: Picture, move: Move, p: number, cy: number) {
  const size = windowSize(picture, 900, 1200);
  const rect = { x: (OUT_W - size.w) / 2, y: cy - size.h / 2, ...size };
  if (move === 'tilt') {
    const pad = 110;
    flat.width = Math.round(size.w + pad * 2);
    flat.height = Math.round(size.h + pad * 2);
    const inner = flat.getContext('2d');
    if (!inner) return;
    const local = { x: pad, y: pad, ...size };
    card(inner, local, () => content(inner, picture, local, 0, 1));
    tilted(ctx, flat, OUT_W / 2, cy, 0.5 * (1 - easeOut(p * 1.3)) + 0.04);
    return;
  }
  if (move === 'scroll') {
    card(ctx, rect, () => content(ctx, picture, rect, easeInOut((p - 0.12) / 0.76), 1));
    return;
  }
  card(ctx, rect, () => content(ctx, picture, rect, 0, 1 + 0.2 * easeInOut((p - 0.2) / 0.7)));
}

export const ENTRIES = ['whip', 'punch'] as const;
export type Entry = (typeof ENTRIES)[number];

/** Übergang am Anfang einer Einstellung: setzt die Verschiebung; danach mit `ctx.restore()` beenden. */
export function enter(ctx: Ctx, kind: Entry, time: number) {
  const p = easeOut(time / 0.28);
  ctx.save();
  if (kind === 'whip') ctx.translate((1 - p) * OUT_W * 0.9, 0);
  else {
    const scale = 1 + (1 - p) * 0.25;
    ctx.translate(OUT_W / 2, OUT_H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-OUT_W / 2, -OUT_H / 2);
  }
}
