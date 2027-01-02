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
  type WrappedCanvas,
} from 'mediabunny';

import { DUCKED, speechSpans } from './autocut';
import { drawFrame, OUT_H, OUT_W, type Frame } from './compose';
import { stretch } from './stretch';
import {
  audioLength,
  audioSourceOf,
  brollAt,
  clipLength,
  sourceOf,
  totalDuration,
  type Broll,
  type Timeline,
} from './timeline';

export const FPS = 30;
const VIDEO_BITRATE = 4_000_000;

export type RenderProgress = { phase: 'audio' | 'video' | 'finalize'; ratio: number };

export interface RenderEngine {
  readonly id: string;
  render(t: Timeline, files: Map<string, File>, onProgress: (p: RenderProgress) => void): Promise<Blob>;
}

export class RenderError extends Error {
  constructor(public readonly code: 'unsupported' | 'missing_file' | 'no_video' | 'no_audio' | 'failed') {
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
export async function probeDuration(file: File, kind: 'video' | 'audio' = 'video'): Promise<number> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = kind === 'video' ? await input.getPrimaryVideoTrack() : await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) throw new RenderError(kind === 'video' ? 'no_video' : 'no_audio');
    return await input.computeDuration();
  } finally {
    input.dispose();
  }
}

function fileFor(files: Map<string, File>, id: string): File {
  const f = files.get(id);
  if (!f) throw new RenderError('missing_file');
  return f;
}

/** Tonspur eines Abschnitts in Originalgeschwindigkeit, null = Datei ohne (lesbaren) Ton. */
async function decodeAudio(
  file: File,
  start: number,
  end: number,
  sampleRate: number,
  channels: number,
): Promise<AudioBuffer | null> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    const ctx = new OfflineAudioContext(channels, Math.max(1, Math.ceil((end - start) * sampleRate)), sampleRate);
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(start, end)) {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(Math.max(0, timestamp - start), Math.max(0, start - timestamp));
    }
    return await ctx.startRendering();
  } finally {
    input.dispose();
  }
}

/** Tempo ändern, Tonhöhe behalten. */
function withSpeed(buffer: AudioBuffer, speed: number): AudioBuffer {
  if (speed === 1) return buffer;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const out = stretch(channels, speed, buffer.sampleRate);
  const length = Math.max(1, out[0]?.length ?? 1);
  const next = new AudioBuffer({ length, numberOfChannels: out.length, sampleRate: buffer.sampleRate });
  out.forEach((data, i) => next.getChannelData(i).set(data));
  return next;
}

/** Mischt den Ton: Clips in Reihenfolge, dazu Musik und Sprachaufnahmen (Web Audio, resampelt automatisch). */
export async function mixAudio(
  t: Timeline,
  files: Map<string, File>,
  sampleRate: number,
  channels: number,
  clipsOnly = false,
): Promise<AudioBuffer> {
  const total = Math.max(totalDuration(t), 0.1);
  const ctx = new OfflineAudioContext(channels, Math.ceil(total * sampleRate), sampleRate);
  const add = (buffer: AudioBuffer, at: number, len: number, volume: number, fadeOut = 0, duck = false) => {
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.setValueAtTime(volume, at);
    if (fadeOut) {
      gain.gain.setValueAtTime(volume, at + len - fadeOut);
      gain.gain.linearRampToValueAtTime(0, at + len);
    }
    let out: AudioNode = src.connect(gain);
    if (duck) {
      // Leiser, solange gesprochen wird, mit weichen Übergängen
      const dip = ctx.createGain();
      dip.gain.setValueAtTime(1, 0);
      for (const s of speechSpans(t.subtitles)) {
        dip.gain.setValueAtTime(1, Math.max(0, s.start - 0.15));
        dip.gain.linearRampToValueAtTime(DUCKED, s.start);
        dip.gain.setValueAtTime(DUCKED, s.end);
        dip.gain.linearRampToValueAtTime(1, s.end + 0.25);
      }
      out = out.connect(dip);
    }
    out.connect(ctx.destination);
    src.start(at);
    src.stop(at + len);
  };
  let offset = 0;
  for (const clip of t.clips) {
    const len = clipLength(clip);
    if (clip.volume > 0) {
      const buffer = await decodeAudio(fileFor(files, sourceOf(clip)), clip.start, clip.end, sampleRate, channels);
      if (buffer) add(withSpeed(buffer, clip.speed), offset, len, clip.volume);
    }
    offset += len;
  }
  if (!clipsOnly)
    for (const a of t.audio) {
      const len = audioLength(t, a);
      if (len <= 0 || a.volume === 0) continue;
      const from = a.from ?? 0;
      const buffer = await decodeAudio(fileFor(files, audioSourceOf(a)), from, from + len, sampleRate, channels);
      // Musik klingt am Ende aus, statt hart abzubrechen
      if (buffer) add(buffer, a.at, len, a.volume, a.kind === 'music' ? Math.min(1, len / 2) : 0, a.duck);
    }
  return ctx.startRendering();
}

export class BrowserRenderEngine implements RenderEngine {
  readonly id = 'browser:webcodecs';

  async render(t: Timeline, files: Map<string, File>, onProgress: (p: RenderProgress) => void): Promise<Blob> {
    if (!(await canRenderInBrowser())) throw new RenderError('unsupported');
    for (const c of t.clips) fileFor(files, sourceOf(c));
    for (const a of t.audio) fileFor(files, audioSourceOf(a));
    for (const b of t.broll) fileFor(files, b.src);
    // Schriften müssen geladen sein, bevor Text ins Bild kommt
    await document.fonts.ready;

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
    const cover = brollFrames(t.broll, files);
    for (const clip of t.clips) {
      const input = new Input({ source: new BlobSource(fileFor(files, sourceOf(clip))), formats: ALL_FORMATS });
      try {
        const track = await input.getPrimaryVideoTrack();
        if (!track) throw new RenderError('no_video');
        const sink = new CanvasSink(track, { poolSize: 2 });
        const count = Math.round(clipLength(clip) * FPS);
        const stamps = Array.from({ length: count }, (_, i) => clip.start + (i / FPS) * clip.speed);
        for await (const wrapped of sink.canvasesAtTimestamps(stamps)) {
          const time = frame / FPS;
          const image = wrapped && {
            image: wrapped.canvas,
            width: wrapped.canvas.width,
            height: wrapped.canvas.height,
          };
          drawFrame(ctx, image, clip, t, time, await cover.at(time));
          await videoSource.add(time, 1 / FPS);
          frame++;
          if (frame % 15 === 0) onProgress({ phase: 'video', ratio: frame / totalFrames });
        }
      } finally {
        input.dispose();
      }
    }
    cover.dispose();
    videoSource.close();
    onProgress({ phase: 'finalize', ratio: 1 });
    await output.finalize();
    if (!target.buffer) throw new RenderError('failed');
    return new Blob([target.buffer], { type: 'video/mp4' });
  }
}

/** Liefert zu jeder Bildzeit (nur vorwärts) das Bild der B-Roll, die dort liegt. */
function brollFrames(broll: Broll[], files: Map<string, File>) {
  let open: { item: Broll; input: Input; frames: AsyncGenerator<WrappedCanvas | null> } | null = null;
  const dispose = () => {
    open?.input.dispose();
    open = null;
  };
  return {
    dispose,
    async at(time: number): Promise<Frame | null> {
      const item = brollAt({ broll }, time);
      if (!item) return null;
      if (open?.item !== item) {
        dispose();
        const input = new Input({ source: new BlobSource(fileFor(files, item.src)), formats: ALL_FORMATS });
        const track = await input.getPrimaryVideoTrack();
        if (!track) throw new RenderError('no_video');
        const count = Math.ceil((item.end - time) * FPS) + 1;
        const stamps = Array.from({ length: count }, (_, i) => item.from + time - item.start + i / FPS);
        open = { item, input, frames: new CanvasSink(track, { poolSize: 2 }).canvasesAtTimestamps(stamps) };
      }
      const { value } = await open.frames.next();
      return value ? { image: value.canvas, width: value.canvas.width, height: value.canvas.height } : null;
    },
  };
}

/** Mono-16-kHz-Spur des Schnitts für die automatische Untertitelung. */
export async function speechTrack(t: Timeline, files: Map<string, File>): Promise<Float32Array> {
  const buf = await mixAudio(t, files, 16000, 1, true);
  return buf.getChannelData(0);
}

/** Kleine Standbilder einer Quelle für die Zeitleiste, etwa eins pro Sekunde. */
export async function thumbnails(file: File, duration: number, max = 40): Promise<{ every: number; urls: string[] }> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) return { every: 1, urls: [] };
    const every = Math.max(1, duration / max);
    const stamps = Array.from({ length: Math.max(1, Math.ceil(duration / every)) }, (_, i) => i * every);
    const sink = new CanvasSink(track, { width: 72, height: 96, fit: 'cover', poolSize: 1 });
    const urls: string[] = [];
    for await (const shot of sink.canvasesAtTimestamps(stamps)) {
      if (shot) urls.push(await jpeg(shot.canvas));
      else urls.push(urls.at(-1) ?? '');
    }
    return { every, urls };
  } finally {
    input.dispose();
  }
}

/** Titelbild fürs Studio: das erste Bild des Schnitts, klein genug für die Datenbank. */
export async function coverImage(t: Timeline, files: Map<string, File>): Promise<string | undefined> {
  const clip = t.clips[0];
  const file = clip && files.get(sourceOf(clip));
  if (!clip || !file) return undefined;
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    const at = Math.min(clip.end, clip.start + 0.2);
    const shot = track && (await new CanvasSink(track, { width: 180, height: 320, fit: 'cover' }).getCanvas(at));
    return shot ? await jpeg(shot.canvas) : undefined;
  } finally {
    input.dispose();
  }
}

async function jpeg(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<string> {
  if ('toDataURL' in canvas) return canvas.toDataURL('image/jpeg', 0.6);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.6 });
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}
