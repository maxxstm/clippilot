import { z } from 'zod';

/** Höchstlänge je Aufruf. Hält Kosten und Laufzeit im Rahmen und passt zu allen geprüften Anbietern. */
const MAX_CHARS = 2000;

export const dialogueSchema = z
  .object({
    /** Stimme je Rolle, Namen wie beim Anbieter */
    voices: z.record(z.string().min(1).max(40), z.string().min(1).max(60)),
    lines: z
      .array(
        z.object({
          speaker: z.string().min(1).max(40),
          /** Gesprochener Text; Regieangaben wie `[gasps]` stehen in eckigen Klammern */
          text: z.string().min(1).max(500),
          style: z.string().max(300).optional(),
        }),
      )
      .min(1)
      .max(40),
  })
  .refine((d) => d.lines.every((l) => l.speaker in d.voices), 'Rolle ohne Stimme')
  .refine((d) => d.lines.reduce((n, l) => n + l.text.length, 0) <= MAX_CHARS, 'Text zu lang');
export type Dialogue = z.infer<typeof dialogueSchema>;

/** Vertont einen ganzen Dialog am Stück, austauschbar (Gemini heute, D-074). Liefert WAV, 16 Bit mono. */
export interface DialogueVoice {
  readonly id: string;
  speak(dialogue: Dialogue): Promise<Uint8Array>;
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

const TAGS: Record<string, string> = { gasps: 'gasp', laughs: 'laugh', sighs: 'sigh', whispers: 'whisper' };

export class GeminiDialogueVoice implements DialogueVoice {
  readonly id: string;
  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-3.8-flash-tts',
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.id = `gemini:${model}`;
  }

  async speak({ voices, lines }: Dialogue): Promise<Uint8Array> {
    const res = await this.fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: lines.map((l) => ({
                text: l.text.replace(/\[([^\]]+)\]/g, (_, tag: string) => `<${TAGS[tag] ?? tag}>`),
                speech_metadata: { speaker: l.speaker, ...(l.style ? { style: l.style } : {}) },
              })),
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: Object.entries(voices).map(([speaker, voiceName]) => ({
                  speaker,
                  voiceConfig: { prebuiltVoiceConfig: { voiceName } },
                })),
              },
            },
          },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
    };
    const data = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
    if (!data) throw new Error('Gemini lieferte keinen Ton');
    return Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  }
}

/** Dauer, Spitzen- und Durchschnittspegel (dBFS) einer WAV-Datei mit 16 Bit. */
export function wavStats(wav: Uint8Array): { seconds: number; peakDb: number; rmsDb: number } {
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const name = (at: number) => String.fromCharCode(...wav.subarray(at, at + 4));
  if (wav.length < 44 || name(0) !== 'RIFF' || name(8) !== 'WAVE') throw new Error('Keine WAV-Datei');
  let bytesPerSecond = 0;
  for (let at = 12; at + 8 <= wav.length;) {
    const size = view.getUint32(at + 4, true);
    if (name(at) === 'fmt ') bytesPerSecond = view.getUint32(at + 16, true);
    if (name(at) === 'data') {
      // Gestreamte Dateien tragen hier manchmal eine Fantasiegröße
      const end = Math.min(at + 8 + size, wav.length);
      const count = Math.floor((end - at - 8) / 2);
      let peak = 0;
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const v = Math.abs(view.getInt16(at + 8 + i * 2, true)) / 32768;
        if (v > peak) peak = v;
        sum += v * v;
      }
      const db = (v: number) => Math.round(200 * Math.log10(Math.max(v, 1e-6))) / 10;
      return {
        seconds: Math.round(((count * 2) / bytesPerSecond) * 100) / 100,
        peakDb: db(peak),
        rmsDb: db(Math.sqrt(sum / Math.max(count, 1))),
      };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('WAV ohne Ton');
}

/** Gleicher Dialog mit gleichen Stimmen ergibt denselben Namen, damit nichts doppelt erzeugt wird. */
export async function takeName(voiceId: string, dialogue: Dialogue): Promise<string> {
  const voices = Object.entries(dialogue.voices).sort(([a], [b]) => a.localeCompare(b));
  const input = JSON.stringify([voiceId, voices, dialogue.lines.map((l) => [l.speaker, l.text, l.style ?? ''])]);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(hash)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
