import { buildIdeaPrompt } from './prompt.ts';
import { ideaBatchSchema, PLATFORMS, type GeneratedIdea, type IdeaGenerator } from './types.ts';

/** JSON-Schema für die strukturierte Ausgabe (Spiegel von ideaSchema). */
export const ideaJsonSchema = {
  type: 'object',
  properties: {
    ideas: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          hook: { type: 'string' },
          script: { type: 'string' },
          shotList: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shot: { type: 'string' },
                description: { type: 'string' },
                durationSeconds: { type: ['integer', 'null'] },
              },
              required: ['shot', 'description', 'durationSeconds'],
            },
          },
          environment: { type: 'string' },
          caption: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          platforms: { type: 'array', items: { type: 'string', enum: [...PLATFORMS] } },
          bestTime: { type: 'string' },
          referenceNotes: { type: 'array', items: { type: 'string' } },
          visualQuery: { type: 'string' },
        },
        required: [
          'title',
          'hook',
          'script',
          'shotList',
          'environment',
          'caption',
          'hashtags',
          'platforms',
          'bestTime',
          'referenceNotes',
          'visualQuery',
        ],
      },
    },
  },
  required: ['ideas'],
} as const;

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export class GeminiIdeaGenerator implements IdeaGenerator {
  readonly id: string;

  constructor(
    private readonly apiKey: string,
    private readonly model = 'gemini-3.8-flash',
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.id = `gemini:${model}`.slice(0, 40);
  }

  async generate({
    profile,
    date,
    references,
    topic,
    format,
  }: Parameters<IdeaGenerator['generate']>[0]): Promise<GeneratedIdea[]> {
    const res = await this.fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: buildIdeaPrompt(profile, date, references, topic, format) }] }],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: 'application/json',
            responseJsonSchema: ideaJsonSchema,
          },
        }),
      },
    );
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    return ideaBatchSchema.parse(JSON.parse(text)).ideas;
  }
}
