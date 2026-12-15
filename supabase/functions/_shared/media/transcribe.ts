import { z } from 'zod';

/** Ein Untertitel-Abschnitt in Sekunden relativ zum fertigen Video. */
export const segmentSchema = z.object({
  start: z.number().min(0),
  end: z.number().min(0),
  text: z.string().min(1).max(200),
});
export type Segment = z.infer<typeof segmentSchema>;

export const transcriptSchema = z.object({ segments: z.array(segmentSchema).max(400) });

export const transcriptJsonSchema = {
  type: 'object',
  properties: {
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: { start: { type: 'number' }, end: { type: 'number' }, text: { type: 'string' } },
        required: ['start', 'end', 'text'],
      },
    },
  },
  required: ['segments'],
} as const;

/** Säubert die Modellausgabe: sortiert, begrenzt auf die Dauer, kürzt überlappende Abschnitte. */
export function normalizeSegments(segments: Segment[], duration: number): Segment[] {
  const sorted = segments
    .map((s) => ({ start: Math.max(0, s.start), end: Math.min(duration, s.end), text: s.text.trim() }))
    .filter((s) => s.text && s.end > s.start && s.start < duration)
    .sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i] as Segment;
    const next = sorted[i + 1] as Segment;
    if (cur.end > next.start) cur.end = next.start;
  }
  return sorted
    .filter((s) => s.end - s.start >= 0.2)
    .map((s) => ({ ...s, start: Math.round(s.start * 100) / 100, end: Math.round(s.end * 100) / 100 }));
}

/** Schnittstelle für Spracherkennung – austauschbar (Gemini heute, z. B. Whisper später). */
export interface Transcriber {
  readonly id: string;
  transcribe(input: {
    audioBase64: string;
    mimeType: string;
    duration: number;
    language: 'de' | 'en';
  }): Promise<Segment[]>;
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export class GeminiTranscriber implements Transcriber {
  readonly id: string;
  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-3.8-flash',
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.id = `gemini:${model}`;
  }

  async transcribe({ audioBase64, mimeType, duration, language }: Parameters<Transcriber['transcribe']>[0]) {
    const lang = language === 'en' ? 'Englisch' : 'Deutsch';
    const prompt = `Transkribiere die Sprache in dieser Audiodatei (${duration.toFixed(1)} Sekunden, Sprache: ${lang}) als Untertitel für ein Hochformat-Kurzvideo.
Regeln: kurze Abschnitte mit höchstens 6 Wörtern, start/end in Sekunden ab Dateibeginn, exakt der gesprochene Wortlaut mit korrekter Rechtschreibung und Satzzeichen, keine Beschreibungen von Geräuschen. Ohne Sprache: leere Liste.`;
    const res = await this.fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [
            { role: 'user', parts: [{ inline_data: { mime_type: mimeType, data: audioBase64 } }, { text: prompt }] },
          ],
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
            responseJsonSchema: transcriptJsonSchema,
          },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    return normalizeSegments(transcriptSchema.parse(JSON.parse(text)).segments, duration);
  }
}
