/** Aus Screenshots wird ein fertiges Studio-Projekt: Film als Clip, Musik im Takt, Effekte an den Schnitten. */
import { addTrack } from '@/features/editor/autocutRun';
import { keepFile } from '@/features/editor/fileStore';
import { loadTrack, type TrackName } from '@/features/editor/music';
import { coverImage, probeDuration } from '@/features/editor/renderEngine';
import { soundFile } from '@/features/editor/sfx';
import { addAudio, addClip, emptyTimeline, type Timeline } from '@/features/editor/timeline';

import { findBeat, planScenes, soundCues, STEADY, type Beat } from './plan';
import { accentOf, loadPicture, renderFilm } from './render';

export type FilmInput = {
  name: string;
  cta: string;
  shots: { file: File; line: string }[];
  track: TrackName;
};

async function beatOf(track: TrackName): Promise<Beat> {
  try {
    const file = await loadTrack(track, track);
    const ctx = new OfflineAudioContext(1, 1, 22050);
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    return findBeat(buffer.getChannelData(0), buffer.sampleRate);
  } catch {
    return STEADY;
  }
}

export async function buildFilm(
  projectId: string,
  input: FilmInput,
  labels: { track: string; clip: string; sounds: Record<'whoosh' | 'riser' | 'boom', string> },
  onProgress: (ratio: number) => void,
): Promise<Timeline> {
  const pictures = await Promise.all(input.shots.map((s) => loadPicture(s.file)));
  const scenes = planScenes(pictures.length, await beatOf(input.track));
  const first = pictures[0];
  const blob = await renderFilm(
    { name: input.name, cta: input.cta, lines: input.shots.map((s) => s.line), pictures },
    scenes,
    first ? accentOf(first) : '#E5007D',
    onProgress,
  );
  const clipId = crypto.randomUUID();
  const file = new File([blob], `${labels.clip}.mp4`, { type: 'video/mp4' });
  await keepFile(projectId, clipId, file);
  let t = addClip(emptyTimeline(), {
    id: clipId,
    name: file.name,
    size: file.size,
    duration: await probeDuration(file),
  });
  // Ohne Netz fehlt nur die Musik
  t = await addTrack(projectId, t, input.track, labels.track).catch(() => t);
  // Ohne Sprache darf die Musik lauter sein
  t = { ...t, audio: t.audio.map((a) => (a.kind === 'music' ? { ...a, volume: 0.6, duck: false } : a)) };
  for (const cue of soundCues(scenes)) {
    const sound = soundFile(cue.sound, labels.sounds[cue.sound]);
    const id = crypto.randomUUID();
    await keepFile(projectId, id, sound.file);
    t = addAudio(t, {
      id,
      kind: 'sfx',
      name: labels.sounds[cue.sound],
      size: sound.file.size,
      duration: sound.duration,
      at: cue.at,
    });
  }
  const files = new Map([[clipId, file]]);
  return { ...t, cover: await coverImage(t, files).catch(() => undefined) };
}
