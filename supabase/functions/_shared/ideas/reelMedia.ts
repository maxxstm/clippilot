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
const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

async function download(
  fetchImpl: FetchLike,
  url: string,
  max: number,
  kind: 'video' | 'image',
): Promise<{ bytes: Uint8Array; type: string } | null> {
  if (!/^https:\/\//i.test(url)) return null;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!type.startsWith(`${kind}/`)) throw new Error(`Typ ${type}`);
  const length = Number(res.headers.get('content-length') ?? 0);
  if (length > max) throw new Error(`zu groß: ${length}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > max) return null;
  return { bytes, type };
}

/**
 * Hat die MP4-Datei eine Tonspur? Instagram liefert manche Reels in getrennten Dateien für Bild und Ton,
 * dann ist das Video stumm. Gesucht wird der Handler-Typ `soun` in einem `hdlr`-Kasten.
 */
export function hasAudioTrack(bytes: Uint8Array): boolean {
  const is = (at: number, word: string) => [...word].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  for (let i = bytes.indexOf(0x68); i >= 0; i = bytes.indexOf(0x68, i + 1))
    // hdlr, 4 Byte Version/Flags, 4 Byte reserviert, Handler-Typ
    if (is(i, 'hdlr') && is(i + 12, 'soun')) return true;
  return false;
}

/** Kopiert ein Bild in den eigenen Speicher und liefert die neue Adresse. */
export async function mirrorImage(
  url: string,
  key: string,
  store: MediaStore,
  fetchImpl: FetchLike = fetch,
): Promise<string | null> {
  const img = await download(fetchImpl, url, MAX_IMAGE_BYTES, 'image');
  return img ? store.save(`${key}.${IMAGE_EXT[img.type] ?? 'jpg'}`, img.bytes, img.type) : null;
}

/**
 * Kopiert Video und Vorschaubild eines viralen Reels in den eigenen Speicher. Die Links aus dem
 * Instagram-CDN laufen nach wenigen Tagen ab und dürfen nicht von fremden Seiten eingebunden werden;
 * die Kopie läuft dagegen in Schleife auf der Ideen-Kachel (D-049). Reels ohne Tonspur werden nicht kopiert:
 * Dann zeigt die App das Bild und Instagrams Player, der Ton hat. Fehler → null, nie Abbruch.
 */
export async function mirrorReelMedia(
  ref: ViralReference,
  key: string,
  store: MediaStore,
  fetchImpl: FetchLike = fetch,
  log?: (msg: string) => void,
  /** Stock-Loops haben nie Ton */
  silentOk = false,
): Promise<MirroredMedia> {
  const out: MirroredMedia = { videoUrl: null, thumbnailUrl: null };
  try {
    if (ref.thumbnailUrl) out.thumbnailUrl = await mirrorImage(ref.thumbnailUrl, key, store, fetchImpl);
  } catch (err) {
    log?.(`Vorschaubild ${key}: ${String(err)}`);
    out.thumbnailUrl = null;
  }
  try {
    const vid = ref.videoUrl ? await download(fetchImpl, ref.videoUrl, MAX_VIDEO_BYTES, 'video') : null;
    if (vid && !silentOk && !hasAudioTrack(vid.bytes)) log?.(`Video ${key}: ohne Tonspur`);
    else if (vid) out.videoUrl = await store.save(`${key}.mp4`, vid.bytes, 'video/mp4');
  } catch (err) {
    log?.(`Video ${key}: ${String(err)}`);
    out.videoUrl = null;
  }
  return out;
}
