/**
 * Musik der App (D-141): Stücke von HoliznaCC0, unter CC0 (gemeinfrei) veröffentlicht. CC0 erlaubt Weitergabe in
 * einer App und Nutzung in monetarisierten Videos ohne Namensnennung. Herkunft: `public/music/CREDITS.txt`.
 * Neue Stücke nur mit nachgewiesener CC0-Lizenz aufnehmen.
 */
import { BASE_PATH } from '@/lib/basePath';

export const TRACKS = ['calm', 'warm', 'bright', 'drive'] as const;
export type TrackName = (typeof TRACKS)[number];

export async function loadTrack(name: TrackName, label: string): Promise<File> {
  const res = await fetch(`${BASE_PATH}/music/${name}.mp3`);
  if (!res.ok) throw new Error(`Musik HTTP ${res.status}`);
  return new File([await res.blob()], `${label}.mp3`, { type: 'audio/mpeg' });
}
