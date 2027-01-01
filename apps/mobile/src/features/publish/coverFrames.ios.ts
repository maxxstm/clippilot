import { File as DeviceFile, Paths } from 'expo-file-system';

import { clipRender } from '../../../modules/clip-render';

export type CoverFrame = { ms: number; image: string };

const COUNT = 6;

/** Gleichmäßig verteilte Stellen; die erste ist der Anfang, den Instagram ohne Wahl nimmt. */
export function coverTimes(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  return Array.from({ length: COUNT }, (_, i) => Math.round((duration * 1000 * i) / COUNT));
}

/** Standbilder aus dem fertigen Video. */
export async function coverFrames(src: string): Promise<CoverFrame[]> {
  const file = src.startsWith('file:')
    ? new DeviceFile(src)
    : await DeviceFile.downloadFileAsync(src, new DeviceFile(Paths.cache, 'cover.mp4'), { idempotent: true });
  const times = coverTimes(await clipRender.probe(file.uri, false));
  const images = await clipRender.stills(
    file.uri,
    times.map((ms) => ms / 1000 + 0.001),
    135,
    240,
  );
  return times.map((ms, i) => ({ ms, image: images[i] ?? '' })).filter((f) => f.image);
}
