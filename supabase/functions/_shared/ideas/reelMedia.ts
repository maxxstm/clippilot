import type { ViralReference } from './types.ts';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Ablage für gespiegelte Reel-Medien (in der Edge Function: öffentlicher Storage-Bucket `reel-media`). */
export interface MediaStore {
  /** Speichert die Datei und liefert eine dauerhaft abrufbare https-URL */
  save(path: string, bytes: Uint8Array, contentType: string): Promise<string>;
}

export type MirroredMedia = { videoUrl: string | null; thumbnailUrl: string | null };

/** Instagram-Videos sind meist 2–10 MB; größere werden nicht gespiegelt (Speicher im Free Tier: 1 GB) */
export const MAX_VIDEO_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

async function download(
  fetchImpl: FetchLike,
  url: string,
  max: number,
  kind: 'video' | 'image',
): Promise<{ bytes: Uint8Array; type: string } | null> {
  if (!/^https:\/\//i.test(url)) return null;
  const res = await fetchImpl(url);
  if (!res.ok) return null;
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!type.startsWith(`${kind}/`)) return null;
  const length = Number(res.headers.get('content-length') ?? 0);
  if (length > max) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > max) return null;
  return { bytes, type };
}

/**
 * Kopiert Video und Vorschaubild eines viralen Reels in den eigenen Speicher. Die Links aus dem
 * Instagram-CDN laufen nach wenigen Tagen ab und dürfen nicht von fremden Seiten eingebunden werden;
 * die Kopie läuft dagegen stumm in Schleife auf der Ideen-Kachel (D-049). Fehler → null, nie Abbruch.
 */
export async function mirrorReelMedia(
  ref: ViralReference,
  key: string,
  store: MediaStore,
  fetchImpl: FetchLike = fetch,
): Promise<MirroredMedia> {
  const out: MirroredMedia = { videoUrl: null, thumbnailUrl: null };
  try {
    const img = ref.thumbnailUrl ? await download(fetchImpl, ref.thumbnailUrl, MAX_IMAGE_BYTES, 'image') : null;
    if (img)
      out.thumbnailUrl = await store.save(`${key}.${img.type === 'image/png' ? 'png' : 'jpg'}`, img.bytes, img.type);
  } catch {
    out.thumbnailUrl = null;
  }
  try {
    const vid = ref.videoUrl ? await download(fetchImpl, ref.videoUrl, MAX_VIDEO_BYTES, 'video') : null;
    if (vid) out.videoUrl = await store.save(`${key}.mp4`, vid.bytes, 'video/mp4');
  } catch {
    out.videoUrl = null;
  }
  return out;
}
