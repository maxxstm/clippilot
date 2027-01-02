import { encodeWav } from '@/features/editor/wav';
import { webAppUrl } from '@/lib/basePath';

/**
 * Rohclips der Demo-Projekte: echte Aufnahmen aus public/demo (D-147), dazu ein selbst erzeugter Klangteppich.
 * `use`: so viele Sekunden nimmt der Demo-Schnitt.
 */
export const DEMO_CLIPS = [
  { id: 'demo-clip-woche', name: 'woche.mp4', size: 212481, duration: 5, use: 3 },
  { id: 'demo-clip-tage30', name: 'tage30.mp4', size: 575662, duration: 5, use: 4 },
  { id: 'demo-clip-hook', name: 'hook.mp4', size: 465391, duration: 5, use: 3 },
] as const;
export const DEMO_MUSIC = { id: 'demo-music', seconds: 10 } as const;

const RATE = 22_050;

/** Zwei ruhige Akkorde, weich ein- und ausgeblendet. */
function music(): Uint8Array {
  const chords = [
    [220, 277.18, 329.63],
    [174.61, 220, 261.63],
  ];
  const half = DEMO_MUSIC.seconds / 2;
  const samples = Float32Array.from({ length: DEMO_MUSIC.seconds * RATE }, (_, i) => {
    const time = i / RATE;
    const at = time % half;
    const chord = chords[Math.floor(time / half)] ?? [];
    const tone = chord.reduce((sum, hz) => sum + Math.sin(2 * Math.PI * hz * time), 0) / chord.length;
    return 0.5 * tone * Math.min(1, at / 0.8, (half - at) / 0.8);
  });
  return encodeWav(samples, RATE);
}

export async function loadDemoFiles(files: Map<string, File>): Promise<void> {
  await Promise.all(
    DEMO_CLIPS.map(async ({ id, name }) => {
      if (files.has(id)) return;
      const res = await fetch(webAppUrl(`/demo/${name}`));
      if (res.ok) files.set(id, new File([await res.blob()], name, { type: 'video/mp4' }));
    }),
  );
  if (!files.has(DEMO_MUSIC.id))
    files.set(DEMO_MUSIC.id, new File([music() as Uint8Array<ArrayBuffer>], 'musik.wav', { type: 'audio/wav' }));
}
