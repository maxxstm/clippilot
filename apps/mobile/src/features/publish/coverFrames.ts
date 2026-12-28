export type CoverFrame = { ms: number; image: string };

const COUNT = 6;
const WIDTH = 135;
const HEIGHT = 240;

/** Gleichmäßig verteilte Stellen; die erste ist der Anfang, den Instagram ohne Wahl nimmt. */
export function coverTimes(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  return Array.from({ length: COUNT }, (_, i) => Math.round((duration * 1000 * i) / COUNT));
}

/** Standbilder aus dem fertigen Video (nur Web). */
export async function coverFrames(src: string): Promise<CoverFrame[]> {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const next = (event: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 15_000);
      video.addEventListener(event, () => (clearTimeout(timer), resolve()), { once: true });
      video.addEventListener('error', () => (clearTimeout(timer), reject(new Error('video'))), { once: true });
    });
  try {
    const ready = next('loadeddata');
    // Eigene Adresse: Die Vorschau lädt dasselbe Video ohne CORS, deren Zwischenspeicher taugt hier nicht
    video.src = src.startsWith('http') ? `${src}${src.includes('?') ? '&' : '?'}frames=1` : src;
    video.load();
    await ready;
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];
    const frames: CoverFrame[] = [];
    for (const ms of coverTimes(video.duration)) {
      const seeked = next('seeked');
      video.currentTime = ms / 1000 + 0.001;
      await seeked;
      ctx.drawImage(video, 0, 0, WIDTH, HEIGHT);
      frames.push({ ms, image: canvas.toDataURL('image/jpeg', 0.7) });
    }
    return frames;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
