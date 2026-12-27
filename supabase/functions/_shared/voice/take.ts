import { GeminiTranscriber, type Segment } from '../media/transcribe.ts';
import { takeName, wavStats, type Dialogue, type DialogueVoice } from './dialogue.ts';

type Failure = { error: { message: string } | null };
/** Der Teil des privaten Buckets `voice-takes`, den eine Aufnahme braucht */
export type TakeBucket = {
  download(path: string): Promise<{ data: Blob | null }>;
  upload(path: string, body: Uint8Array, options: { contentType: string }): Promise<Failure>;
};

/** Vertont einen Dialog oder nimmt die gespeicherte Aufnahme. `take` ab 2 erzeugt bewusst eine neue. */
export async function recordTake(
  bucket: TakeBucket,
  voice: DialogueVoice,
  userId: string,
  dialogue: Dialogue,
  take = 1,
) {
  const path = `${userId}/${await takeName(voice.id, dialogue)}${take > 1 ? `-${take}` : ''}.wav`;
  const { data } = await bucket.download(path);
  const audio = data ? new Uint8Array(await data.arrayBuffer()) : await voice.speak(dialogue);
  const stats = wavStats(audio);
  if (!data) {
    const { error } = await bucket.upload(path, audio, { contentType: 'audio/wav' });
    if (error) throw new Error(error.message);
  }
  return { path, audio, stats, reused: Boolean(data) };
}

function base64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 32_768) out += String.fromCharCode(...bytes.subarray(i, i + 32_768));
  return btoa(out);
}

/** Gegenprobe: Was ist wirklich zu hören, und wann? */
export function listen(key: string, audio: Uint8Array, seconds: number, language: 'de' | 'en'): Promise<Segment[]> {
  return new GeminiTranscriber(key, 'gemini-3.5-flash-lite').transcribe({
    audioBase64: base64(audio),
    mimeType: 'audio/wav',
    duration: seconds,
    language,
  });
}

/** Zahlen zählen grob mit, weil die Transkription Ziffern schreibt, wo gesprochen Wörter stehen. */
const letters = (text: string) =>
  text
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\d+/g, 'zwanzig')
    .replace(/[^\p{L}]/gu, '').length;

/** Fehlen ganze Sätze oder redet die Stimme weiter, taugt die Aufnahme nicht. */
export function isComplete(dialogue: Dialogue, heard: { text: string }[]): boolean {
  const sum = (parts: { text: string }[]) => parts.reduce((n, p) => n + letters(p.text), 0);
  const ratio = sum(heard) / Math.max(1, sum(dialogue.lines));
  return ratio > 0.8 && ratio < 1.25;
}
