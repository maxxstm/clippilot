/**
 * Videoschnitt auf dem iPhone mit AVFoundation (`modules/clip-render`, D-126). Gleiche Schnittstelle wie die
 * Browser-Fassung in `renderEngine.ts`.
 */
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { File as DeviceFile } from 'expo-file-system';

import { clipRender } from '../../../modules/clip-render';
import { uriOf } from './nativeFiles';
import { nativePlan } from './nativePlan';
import type { RenderEngine, RenderProgress } from './renderEngine';
import { sourceOf, type Timeline } from './timeline';

export const FPS = 30;
export type { RenderEngine, RenderProgress };

export class RenderError extends Error {
  constructor(public readonly code: 'unsupported' | 'missing_file' | 'no_video' | 'no_audio' | 'failed') {
    super(code);
  }
}

const CODES = ['missing_file', 'no_video', 'no_audio'] as const;
const renderError = (err: unknown): RenderError => {
  const code = (err as { code?: string })?.code;
  return new RenderError(CODES.find((c) => c === code) ?? 'failed');
};

export async function canRenderInBrowser(): Promise<boolean> {
  return true;
}

export async function probeDuration(file: File, kind: 'video' | 'audio' = 'video'): Promise<number> {
  return clipRender.probe(uriOf(file), kind === 'audio').catch((err) => {
    throw renderError(err);
  });
}

function need(files: Map<string, File>, ids: string[]) {
  if (ids.some((id) => !files.has(id))) throw new RenderError('missing_file');
}

export class BrowserRenderEngine implements RenderEngine {
  readonly id = 'ios:avfoundation';

  /** Ergebnis sieht wie ein Blob aus (Größe), die Datei selbst liegt unter `uri` (siehe `output.ios.ts`). */
  async render(t: Timeline, files: Map<string, File>, onProgress: (p: RenderProgress) => void): Promise<Blob> {
    need(files, [...t.clips.map(sourceOf), ...t.audio.map((a) => a.id)]);
    onProgress({ phase: 'video', ratio: 0 });
    const listener = clipRender.addListener('onProgress', ({ ratio }) => onProgress({ phase: 'video', ratio }));
    // Bildschirm anlassen: Im Hintergrund bricht iOS das Erstellen ab
    await activateKeepAwakeAsync('render').catch(() => undefined);
    try {
      const uri = await clipRender.render(nativePlan(t, files)).catch((err) => {
        throw renderError(err);
      });
      onProgress({ phase: 'finalize', ratio: 1 });
      return { uri, size: new DeviceFile(uri).size, type: 'video/mp4' } as unknown as Blob;
    } finally {
      listener.remove();
      void deactivateKeepAwake('render').catch(() => undefined);
    }
  }
}

export async function speechTrack(t: Timeline, files: Map<string, File>): Promise<Float32Array> {
  need(files, t.clips.map(sourceOf));
  const text = await clipRender.speech(nativePlan(t, files)).catch((err) => {
    throw renderError(err);
  });
  const bytes = atob(text);
  const samples = new Float32Array(bytes.length >> 1);
  for (let i = 0; i < samples.length; i++) {
    const value = bytes.charCodeAt(i * 2) | (bytes.charCodeAt(i * 2 + 1) << 8);
    samples[i] = (value > 32767 ? value - 65536 : value) / 32768;
  }
  return samples;
}

export async function thumbnails(file: File, duration: number, max = 40): Promise<{ every: number; urls: string[] }> {
  const every = Math.max(1, duration / max);
  const times = Array.from({ length: Math.max(1, Math.ceil(duration / every)) }, (_, i) => i * every);
  return { every, urls: await clipRender.stills(uriOf(file), times, 72, 96) };
}

export async function coverImage(t: Timeline, files: Map<string, File>): Promise<string | undefined> {
  const clip = t.clips[0];
  const file = clip && files.get(sourceOf(clip));
  if (!clip || !file) return undefined;
  const [url] = await clipRender.stills(uriOf(file), [Math.min(clip.end, clip.start + 0.2)], 180, 320);
  return url || undefined;
}
