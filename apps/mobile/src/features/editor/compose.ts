import {
  subtitleAt,
  wrapLines,
  type CaptionStyle,
  type Clip,
  type FilterName,
  type TextStyle,
  type Timeline,
} from './timeline';

import { AD_LABEL } from '../publish/adLabel';

/**
 * Zeichnet ein Bild des fertigen Videos. Vorschau und Export nutzen dieselbe Funktion,
 * deshalb sieht das fertige Video immer genauso aus wie im Studio (D-069).
 */
export const OUT_W = 1080;
export const OUT_H = 1920;

/**
 * Hier liegen auf Reels, TikTok und Shorts Knöpfe und Beschreibung über dem Video. Grobe gemeinsame Werte, die
 * Plattformen ändern sie ohne Ankündigung.
 */
export const SAFE = { top: 220, bottom: OUT_H - 420, left: 40, right: OUT_W - 140 } as const;

/** Ragt ein Text in einen dieser Bereiche? Ein paar Pixel zählen nicht. */
export function outsideSafe(box: Box): boolean {
  const slack = 12;
  return (
    box.y < SAFE.top - slack ||
    box.y + box.h > SAFE.bottom + slack ||
    box.x < SAFE.left - slack ||
    box.x + box.w > SAFE.right + slack
  );
}

type Ctx = CanvasRenderingContext2D;
export type Frame = { image: CanvasImageSource; width: number; height: number };
export type Box = { x: number; y: number; w: number; h: number };

/** Lage des Quellbilds im Hochformat: füllend, dann Zoom und Ausschnitt. */
export function placeFrame(clip: Pick<Clip, 'zoom' | 'x' | 'y'>, width: number, height: number): Box {
  const scale = Math.max(OUT_W / width, OUT_H / height) * clip.zoom;
  const w = width * scale;
  const h = height * scale;
  return {
    x: (OUT_W - w) / 2 - (clip.x * (w - OUT_W)) / 2,
    y: (OUT_H - h) / 2 - (clip.y * (h - OUT_H)) / 2,
    w,
    h,
  };
}

/** Zoom, bei dem das ganze Bild sichtbar ist. */
export function fitZoom(width: number, height: number): number {
  return Math.min(OUT_W / width, OUT_H / height) / Math.max(OUT_W / width, OUT_H / height);
}

/** Farbschichten statt ctx.filter, weil Safari das nicht kennt. */
const LOOKS: Record<FilterName, readonly (readonly [string, GlobalCompositeOperation, number])[]> = {
  none: [],
  warm: [['#FF8A2A', 'soft-light', 0.42]],
  cool: [['#2A7BFF', 'soft-light', 0.4]],
  vivid: [
    ['#FF0000', 'saturation', 0.28],
    ['#FFFFFF', 'soft-light', 0.12],
  ],
  bright: [['#FFFFFF', 'soft-light', 0.45]],
  cinema: [
    ['#0A4A5C', 'soft-light', 0.5],
    ['#FFB36B', 'overlay', 0.14],
  ],
  bw: [['#808080', 'saturation', 1]],
};

const FONT = 'FunnelDisplay_700Bold, "Helvetica Neue", Arial, sans-serif';
const MAGENTA = '#E5007D';
const LOOK_OF_TEXT: Record<TextStyle, { fill: string; plate: string | null }> = {
  outline: { fill: '#FFFFFF', plate: null },
  box: { fill: '#FFFFFF', plate: 'rgba(7, 7, 8, 0.78)' },
  accent: { fill: '#FFFFFF', plate: MAGENTA },
  paper: { fill: '#0B0B0C', plate: '#FFFFFF' },
};

/** Welches Wort ist gerade dran? Die Zeit verteilt sich nach Wortlänge. */
export function wordAt(text: string, progress: number): number {
  const words = text.trim().split(/\s+/);
  const weights = words.map((w) => w.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < words.length; i++) {
    sum += weights[i] as number;
    if (progress * total < sum) return i;
  }
  return words.length - 1;
}

function drawText(
  ctx: Ctx,
  text: string,
  opts: { x: number; y: number; size: number; style: TextStyle; activeWord?: number },
): Box {
  const { size, style } = opts;
  const look = LOOK_OF_TEXT[style];
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const measure = (s: string) => ctx.measureText(s).width;
  const lines = text.split('\n').flatMap((l) => (l.trim() ? wrapLines(l, OUT_W - 140, measure, 6) : ['']));
  const lineH = size * 1.18;
  const widths = lines.map(measure);
  const w = Math.max(...widths, size);
  const h = lines.length * lineH;
  const cx = opts.x * OUT_W;
  const top = opts.y * OUT_H - h / 2;
  const padX = size * 0.34;
  const padY = size * 0.2;
  if (look.plate) {
    ctx.fillStyle = look.plate;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2 - padX, top - padY, w + padX * 2, h + padY * 2, size * 0.28);
    ctx.fill();
  }
  let word = 0;
  lines.forEach((line, i) => {
    const y = top + (i + 0.5) * lineH;
    let x = cx - (widths[i] as number) / 2;
    if (!look.plate) {
      ctx.lineWidth = size * 0.17;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.88)';
      ctx.strokeText(line, x, y);
    }
    if (opts.activeWord === undefined) {
      ctx.fillStyle = look.fill;
      ctx.fillText(line, x, y);
      return;
    }
    for (const part of line.split(' ')) {
      ctx.fillStyle = word === opts.activeWord ? '#FF5CB3' : look.fill;
      ctx.fillText(part, x, y);
      x += measure(`${part} `);
      word++;
    }
  });
  return { x: cx - w / 2 - padX, y: top - padY, w: w + padX * 2, h: h + padY * 2 };
}

/** Kennzeichnung bezahlter Videos (D-150): die ganze Zeit gut lesbar, unten links über den Knöpfen der Plattformen. */
function drawAdLabel(ctx: Ctx) {
  const size = 40;
  const h = 64;
  const y = SAFE.bottom - h;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(7, 7, 8, 0.78)';
  ctx.beginPath();
  ctx.roundRect(SAFE.left, y, ctx.measureText(AD_LABEL).width + 44, h, 14);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(AD_LABEL, SAFE.left + 22, y + h / 2);
}

const CAPTION_LOOK: Record<CaptionStyle, TextStyle> = {
  outline: 'outline',
  word: 'outline',
  box: 'box',
  accent: 'accent',
};

/**
 * Ein Bild an der Stelle `time`; `cover` ist das Bild der B-Roll, die gerade darüber liegt. Gibt die Flächen der sichtbaren Texte zurück (Tippen und Verschieben in der Vorschau).
 */
export function drawFrame(
  ctx: Ctx,
  frame: Frame | null,
  clip: Clip | undefined,
  t: Timeline,
  time: number,
  cover: Frame | null = null,
): Map<string, Box> {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  if (frame && clip && frame.width && frame.height) {
    const box = placeFrame(clip, frame.width, frame.height);
    ctx.drawImage(frame.image, box.x, box.y, box.w, box.h);
    for (const [color, op, alpha] of LOOKS[clip.filter]) {
      ctx.globalCompositeOperation = op;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, OUT_W, OUT_H);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  if (cover && cover.width && cover.height) {
    const box = placeFrame({ zoom: 1, x: 0, y: 0 }, cover.width, cover.height);
    ctx.drawImage(cover.image, box.x, box.y, box.w, box.h);
  }
  const boxes = new Map<string, Box>();
  for (const x of t.texts) {
    if (time < x.start || time >= x.end || !x.text.trim()) continue;
    boxes.set(x.id, drawText(ctx, x.text, x));
  }
  const sub = t.subtitlesEnabled ? subtitleAt(t.subtitles, time) : undefined;
  if (sub)
    drawText(ctx, sub.text.replace(/\s+/g, ' ').trim(), {
      x: 0.5,
      y: t.captionY,
      size: 78,
      style: CAPTION_LOOK[t.captionStyle],
      activeWord: t.captionStyle === 'word' ? wordAt(sub.text, (time - sub.start) / (sub.end - sub.start)) : undefined,
    });
  if (t.adLabel) drawAdLabel(ctx);
  return boxes;
}
