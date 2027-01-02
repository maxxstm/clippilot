import { askGemini, GEMINI_MODEL, GeminiBusyError, type GeminiOptions } from '../gemini.ts';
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
  /** Nach `generate` das Modell, das wirklich geantwortet hat */
  id: string;
  /** Waren alle Modelle überlastet, warten die übrigen Nischen dieses Laufs nicht noch einmal (D-080) */
  private down: GeminiBusyError | null = null;

  constructor(
    private readonly apiKey: string,
    private readonly model = GEMINI_MODEL,
    private readonly fetchImpl: FetchLike = fetch,
    private readonly options: Pick<GeminiOptions<unknown>, 'sleep' | 'fallbacks' | 'budgetMs'> = {},
  ) {
    this.id = generatorId(model);
  }

  async generate({
    profile,
    date,
    references,
    topic,
    format,
    campaign,
  }: Parameters<IdeaGenerator['generate']>[0]): Promise<GeneratedIdea[]> {
    if (this.down) throw this.down;
    try {
      const { value, model } = await askGemini({
        ...this.options,
        apiKey: this.apiKey,
        model: this.model,
        fetchImpl: this.fetchImpl,
        request: {
          contents: [
            { role: 'user', parts: [{ text: buildIdeaPrompt(profile, date, references, topic, format, campaign) }] },
          ],
          generationConfig: {
            temperature: 0.9,
            responseMimeType: 'application/json',
            responseJsonSchema: ideaJsonSchema,
          },
        },
        parse: (json) => ideaBatchSchema.parse(json).ideas,
      });
      this.id = generatorId(model);
      return value;
    } catch (err) {
      if (err instanceof GeminiBusyError) this.down = err;
      throw err;
    }
  }
}

const generatorId = (model: string) => `gemini:${model}`.slice(0, 40);
