/**
 * Videoschnitt im Browser (WebCodecs über mediabunny): kostenlos, kein Server nötig, Rohclips verlassen
 * das Gerät nicht. Ausgabe: MP4, H.264 + AAC, 1080×1920, 30 fps (D-034).
 * Austauschbar über RenderEngine – ein Server-Worker (FFmpeg) kann später dieselbe Schnittstelle erfüllen.
 */
import { registerAacEncoder } from '@mediabunny/aac-encoder';
import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  canEncodeAudio,
  getFirstEncodableVideoCodec,
} from 'mediabunny';

import { clipLength, subtitleAt, totalDuration, wrapLines, type Clip, type Timeline } from './timeline';

export const OUT_W = 1080;
export const OUT_H = 1920;
export const FPS = 30;
const VIDEO_BITRATE = 4_000_000;

export type RenderProgress = { phase: 'audio' | 'video' | 'finalize'; ratio: number };

export interface RenderEngine {
  readonly id: string;
  render(t: Timeline, files: Map<string, File>, onProgress: (p: RenderProgress) => void): Promise<Blob>;
}

export class RenderError extends Error {
  constructor(public readonly code: 'unsupported' | 'missing_file' | 'no_video' | 'failed') {
    super(code);
  }
}

let aacRegistered = false;

/** Browser ohne eingebauten AAC-Encoder (Firefox, Chrome unter Linux) bekommen einen WASM-Encoder. */
async function ensureAac(): Promise<boolean> {
  const opts = { numberOfChannels: 2, sampleRate: 48000 };
  if (await canEncodeAudio('aac', opts)) return true;
  if (!aacRegistered) {
    registerAacEncoder();
    aacRegistered = true;
  }
  return canEncodeAudio('aac', opts);
}

/** Kann dieser Browser rendern? (Chrome, Edge, Safari ab iOS 17, Firefox – AAC notfalls per WASM) */
export async function canRenderInBrowser(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof VideoEncoder === 'undefined' ||
    typeof OfflineAudioContext === 'undefined'
  )
    return false;
  const video = await getFirstEncodableVideoCodec(['avc'], { width: OUT_W, height: OUT_H, bitrate: VIDEO_BITRATE });
  return video === 'avc' && (await ensureAac());
}

/** Dauer einer Datei – prüft gleichzeitig, ob sie lesbar ist. */
export async function probeDuration(file: File): Promise<number> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new RenderError('no_video');
    return await input.computeDuration();
  } finally {
    input.dispose();
  }
}

function fileFor(files: Map<string, File>, clip: Clip): File {
  const f = files.get(clip.id);
  if (!f) throw new RenderError('missing_file');
  return f;
}

/** Mischt die Tonspuren aller Clips in Timeline-Reihenfolge (Web Audio, resampelt automatisch). */
export async function mixAudio(
  t: Timeline,
  files: Map<string, File>,
  sampleRate: number,
  channels: number,
): Promise<AudioBuffer> {
  const total = Math.max(totalDuration(t), 0.1);
  const ctx = new OfflineAudioContext(channels, Math.ceil(total * sampleRate), sampleRate);
  let offset = 0;
  for (const clip of t.clips) {
    const len = clipLength(clip);
    const input = new Input({ source: new BlobSource(fileFor(files, clip)), formats: ALL_FORMATS });
    try {
      const track = await input.getPrimaryAudioTrack();
      if (track && (await track.canDecode())) {
        const sink = new AudioBufferSink(track);
        for await (const { buffer, timestamp } of sink.buffers(clip.start, clip.end)) {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.connect(ctx.destination);
          const skip = Math.max(0, clip.start - timestamp);
          const when = offset + Math.max(0, timestamp - clip.start);
          src.start(when, skip);
          src.stop(offset + len);
        }
      }
    } finally {
      input.dispose();
    }
    offset += len;
  }
  return ctx.startRendering();
}

function drawSubtitle(ctx: CanvasRenderingContext2D, text: string) {
  const size = 76;
  ctx.font = `800 ${size}px Inter, "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(text, OUT_W - 160, (s) => ctx.measureText(s).width);
  const lineH = size * 1.2;
  const y0 = OUT_H * 0.7 - ((lines.length - 1) * lineH) / 2;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.fillStyle = '#FFFFFF';
  lines.forEach((line, i) => {
    ctx.strokeText(line, OUT_W / 2, y0 + i * lineH);
    ctx.fillText(line, OUT_W / 2, y0 + i * lineH);
  });
}

export class BrowserRenderEngine implements RenderEngine {
  readonly id = 'browser:webcodecs';

  async render(t: Timeline, files: Map<string, File>, onProgress: (p: RenderProgress) => void): Promise<Blob> {
    if (!(await canRenderInBrowser())) throw new RenderError('unsupported');
    for (const c of t.clips) fileFor(files, c);

    onProgress({ phase: 'audio', ratio: 0 });
    const audio = await mixAudio(t, files, 48000, 2);

    const canvas = document.createElement('canvas');
    canvas.width = OUT_W;
    canvas.height = OUT_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new RenderError('unsupported');

    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const videoSource = new CanvasSource(canvas, { codec: 'avc', bitrate: VIDEO_BITRATE, keyFrameInterval: 2 });
    const audioSource = new AudioBufferSource({ codec: 'aac', bitrate: 128_000 });
    output.addVideoTrack(videoSource, { frameRate: FPS });
    output.addAudioTrack(audioSource);
    await output.start();
    await audioSource.add(audio);
    audioSource.close();

    const totalFrames = Math.max(
      1,
      t.clips.reduce((n, c) => n + Math.round(clipLength(c) * FPS), 0),
    );
    let frame = 0;
    for (const clip of t.clips) {
      const input = new Input({ source: new BlobSource(fileFor(files, clip)), formats: ALL_FORMATS });
      try {
        const track = await input.getPrimaryVideoTrack();
        if (!track) throw new RenderError('no_video');
        const sink = new CanvasSink(track, { width: OUT_W, height: OUT_H, fit: 'cover', poolSize: 2 });
        const count = Math.round(clipLength(clip) * FPS);
        const stamps = Array.from({ length: count }, (_, i) => clip.start + i / FPS);
        for await (const wrapped of sink.canvasesAtTimestamps(stamps)) {
          ctx.fillStyle = '#000';
          ctx.fillRect(0, 0, OUT_W, OUT_H);
          if (wrapped) ctx.drawImage(wrapped.canvas, 0, 0, OUT_W, OUT_H);
          const time = frame / FPS;
          const sub = t.subtitlesEnabled ? subtitleAt(t.subtitles, time) : undefined;
          if (sub) drawSubtitle(ctx, sub.text);
          await videoSource.add(time, 1 / FPS);
          frame++;
          if (frame % 15 === 0) onProgress({ phase: 'video', ratio: frame / totalFrames });
        }
      } finally {
        input.dispose();
      }
    }
    videoSource.close();
    onProgress({ phase: 'finalize', ratio: 1 });
    await output.finalize();
    if (!target.buffer) throw new RenderError('failed');
    return new Blob([target.buffer], { type: 'video/mp4' });
  }
}

/** Mono-16-kHz-Spur des Schnitts für die automatische Untertitelung. */
export async function speechTrack(t: Timeline, files: Map<string, File>): Promise<Float32Array> {
  const buf = await mixAudio(t, files, 16000, 1);
  return buf.getChannelData(0);
}
