/** Autocut (D-141): führt die vier Schritte nacheinander aus. Fällt einer aus, laufen die anderen trotzdem. */
import { FunctionsHttpError } from '@supabase/supabase-js';

import { requireSupabase } from '@/lib/supabase';

import { TranscribeError, transcribeTimeline } from './api';
import { freeSlots, placeBroll, planSlots, punchIn, withoutAutoBroll, type Slot } from './autocut';
import { keepFile } from './fileStore';
import { loadTrack, type TrackName } from './music';
import { probeDuration, speechTrack } from './renderEngine';
import { speechRanges } from './silence';
import { addAudio, keepRanges, sourceOf, totalDuration, type BrollSource, type Timeline } from './timeline';

export type AutocutStep = 'cut' | 'captions' | 'broll' | 'music';
export type StockError = 'no_stock' | 'limit' | 'failed';

export type AutocutResult = {
  timeline: Timeline;
  cutSeconds: number;
  /** null = Untertitel gesetzt */
  captions: TranscribeError['code'] | 'no_speech' | null;
  broll: number;
  brollError: StockError | null;
  music: boolean;
};

const newId = () => crypto.randomUUID();

type Stock = { id: number; url: string; credit: string };

async function searchStock(topic: string, slots: Slot[]): Promise<(Stock | null)[]> {
  const { data, error } = await requireSupabase().functions.invoke<{ items: (Stock | null)[] }>('broll', {
    body: { topic: topic.slice(0, 200), texts: slots.map((s) => s.text) },
  });
  if (error) {
    const status = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
    throw new StockFailed(status === 412 ? 'no_stock' : status === 429 ? 'limit' : 'failed');
  }
  return data?.items ?? [];
}

class StockFailed extends Error {
  constructor(public readonly code: StockError) {
    super(code);
  }
}

async function download(projectId: string, stock: Stock): Promise<BrollSource & { credit: string }> {
  const res = await fetch(stock.url);
  if (!res.ok) throw new StockFailed('failed');
  const name = `pexels-${stock.id}.mp4`;
  const file = new File([await res.blob()], name, { type: 'video/mp4' });
  const duration = await probeDuration(file);
  const src = newId();
  await keepFile(projectId, src, file);
  return { src, name, size: file.size, duration, credit: stock.credit };
}

/** Ein Stück der App darunterlegen. */
export async function addTrack(projectId: string, t: Timeline, track: TrackName, label: string): Promise<Timeline> {
  const file = await loadTrack(track, label);
  const duration = await probeDuration(file, 'audio');
  const id = newId();
  await keepFile(projectId, id, file);
  const next = addAudio(t, { id, kind: 'music', name: label, size: file.size, duration });
  return { ...next, audio: next.audio.map((a) => (a.id === id ? { ...a, volume: 0.2, duck: true } : a)) };
}

export async function runAutocut(args: {
  projectId: string;
  timeline: Timeline;
  files: Map<string, File>;
  language: 'de' | 'en';
  /** Nische oder Titel, als Anhalt für die Stockvideos */
  topic: string;
  musicLabel: string;
  onStep: (step: AutocutStep) => void;
}): Promise<AutocutResult> {
  const { projectId, timeline, files, onStep } = args;
  const total = totalDuration(timeline);

  onStep('cut');
  let next = timeline;
  const cut = keepRanges(timeline, speechRanges(await speechTrack(timeline, files), 16000), newId);
  if (total - totalDuration(cut) >= 0.3) next = cut;
  const cutSeconds = total - totalDuration(next);
  next = punchIn(next);

  onStep('captions');
  let captions: AutocutResult['captions'] = null;
  try {
    const subtitles = await transcribeTimeline(next, files, args.language);
    if (subtitles.length) next = { ...next, subtitles, subtitlesEnabled: true, captionStyle: 'word' };
    else captions = 'no_speech';
  } catch (err) {
    captions = err instanceof TranscribeError ? err.code : 'failed';
  }

  onStep('broll');
  next = withoutAutoBroll(next);
  const slots = freeSlots(next, planSlots(totalDuration(next), next.subtitles));
  // Zuerst eigene Zusatzclips, die nicht schon im Schnitt liegen; Stockvideos füllen den Rest
  const used = new Set([...next.clips.map(sourceOf), ...next.broll.map((b) => b.src)]);
  const own = next.brollPool.filter((p) => !used.has(p.src) && files.has(p.src));
  const before = next.broll.length;
  next = placeBroll(next, slots, own, newId);
  const open = slots.slice(own.length);
  let brollError: StockError | null = null;
  if (open.length) {
    try {
      const found = await searchStock(args.topic, open);
      for (const [i, stock] of found.entries()) {
        const slot = open[i];
        if (stock && slot) next = placeBroll(next, [slot], [await download(projectId, stock)], newId);
      }
    } catch (err) {
      brollError = err instanceof StockFailed ? err.code : 'failed';
    }
  }
  const broll = next.broll.length - before;

  onStep('music');
  let music = false;
  if (next.audio.some((a) => a.kind === 'music'))
    next = { ...next, audio: next.audio.map((a) => (a.kind === 'music' ? { ...a, duck: true } : a)) };
  else {
    // Ohne Netz fehlt nur die Musik, der Schnitt bleibt
    const withMusic = await addTrack(projectId, next, 'warm', args.musicLabel).catch(() => null);
    if (withMusic) {
      next = withMusic;
      music = true;
    }
  }

  return { timeline: next, cutSeconds, captions, broll, brollError, music };
}
