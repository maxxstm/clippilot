/** Rendert einen Produktfilm aus Screenshots im Browser (D-144): 1080×1920, ohne Server, Ton kommt im Studio dazu. */
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output } from 'mediabunny';

import { OUT_H, OUT_W } from '@/features/editor/compose';
import { canRenderInBrowser, RenderError } from '@/features/editor/renderEngine';

import { sceneAt, type Scene } from './plan';
import { backdrop, camera, enter, ENTRIES, moveFor, words, type Picture } from './shots';

const FPS = 30;

export type Film = { name: string; cta: string; lines: string[]; pictures: Picture[] };

/** Ein Bild des Films zur Zeit `time`. */
export function drawFilm(
  ctx: CanvasRenderingContext2D,
  flat: HTMLCanvasElement,
  film: Film,
  scenes: Scene[],
  accent: string,
  time: number,
) {
  backdrop(ctx, accent, time);
  const scene = sceneAt(scenes, time);
  if (!scene) return;
  const local = time - scene.start;
  const p = local / (scene.end - scene.start);
  if (scene.kind === 'intro') {
    // Langsam näher kommen, damit der Auftakt nicht stillsteht
    ctx.save();
    ctx.translate(OUT_W / 2, OUT_H / 2);
    ctx.scale(1 + 0.12 * p, 1 + 0.12 * p);
    ctx.translate(-OUT_W / 2, -OUT_H / 2);
    words(ctx, film.name, local, { y: OUT_H / 2, size: 150 });
    ctx.restore();
    return;
  }
  enter(ctx, ENTRIES[(scene.kind === 'screen' ? scene.index : 1) % ENTRIES.length] ?? 'whip', local);
  if (scene.kind === 'screen') {
    const picture = film.pictures[scene.index];
    const line = film.lines[scene.index]?.trim();
    if (picture) camera(ctx, flat, picture, moveFor(scene.index, picture), p, line ? 1060 : OUT_H / 2);
    if (line) words(ctx, line, local - 0.2, { y: 330, size: 84 });
  } else {
    words(ctx, film.name, local, { y: OUT_H / 2 - 150, size: 140 });
    if (film.cta.trim()) words(ctx, film.cta, local - 0.45, { y: OUT_H / 2 + 130, size: 76 });
  }
  ctx.restore();
}

export async function renderFilm(
  film: Film,
  scenes: Scene[],
  accent: string,
  onProgress: (ratio: number) => void,
): Promise<Blob> {
  if (!(await canRenderInBrowser())) throw new RenderError('unsupported');
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new RenderError('unsupported');
  const flat = document.createElement('canvas');
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  // Höhere Datenrate als beim Export, weil das Studio das Video noch einmal neu kodiert
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate: 12_000_000, keyFrameInterval: 1 });
  output.addVideoTrack(video, { frameRate: FPS });
  await output.start();
  const frames = Math.round((scenes.at(-1)?.end ?? 0) * FPS);
  for (let frame = 0; frame < frames; frame++) {
    drawFilm(ctx, flat, film, scenes, accent, frame / FPS);
    await video.add(frame / FPS, 1 / FPS);
    if (frame % 15 === 0) onProgress(frame / frames);
  }
  video.close();
  await output.finalize();
  if (!target.buffer) throw new RenderError('failed');
  return new Blob([target.buffer], { type: 'video/mp4' });
}

/** Lädt einen Screenshot, höchstens 2160 Pixel breit (spart Speicher auf dem Handy). */
export async function loadPicture(file: File): Promise<Picture> {
  const full = await createImageBitmap(file);
  if (full.width <= 2160) return { image: full, width: full.width, height: full.height };
  const height = Math.round((full.height * 2160) / full.width);
  const image = await createImageBitmap(full, { resizeWidth: 2160, resizeHeight: height, resizeQuality: 'high' });
  full.close();
  return { image, width: 2160, height };
}

/** Kräftigste häufige Farbe des Bilds als Akzent; bei grauen Bildern das Magenta der App. */
export function accentOf(picture: Picture): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 24;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '#E5007D';
  ctx.drawImage(picture.image, 0, 0, 24, 24);
  const data = ctx.getImageData(0, 0, 24, 24).data;
  let best = '#E5007D';
  let score = 60;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i] as number, data[i + 1] as number, data[i + 2] as number];
    const strength = Math.max(r, g, b) - Math.min(r, g, b);
    if (strength > score) [score, best] = [strength, `rgb(${r}, ${g}, ${b})`];
  }
  return best;
}
