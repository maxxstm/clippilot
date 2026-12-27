import { DemoIdeaGenerator } from './demoGenerator.ts';
import { GeminiIdeaGenerator } from './geminiGenerator.ts';
import type { IdeaGenerator } from './types.ts';

/** Wählt die Implementierung anhand der Umgebung. Neuer Anbieter = neuer Fall hier. */
export function createIdeaGenerator(env: (key: string) => string | undefined): IdeaGenerator {
  const provider = env('IDEA_PROVIDER') ?? (env('GEMINI_API_KEY') ? 'gemini' : 'demo');
  const geminiKey = env('GEMINI_API_KEY');
  if (provider === 'gemini' && geminiKey) return new GeminiIdeaGenerator(geminiKey, env('GEMINI_MODEL') || undefined);
  // TODO(phase-2): ClaudeIdeaGenerator ergänzen, sobald ein Budget freigegeben ist (D-022).
  return new DemoIdeaGenerator();
}

/** Mit Fallback: liefert das LLM ungültige Daten oder Fehler, springt der Demo-Generator ein. */
export async function generateWithFallback(
  primary: IdeaGenerator,
  input: Parameters<IdeaGenerator['generate']>[0],
  onError: (err: unknown) => void = () => {},
) {
  try {
    // Kennung erst danach lesen: sie nennt das Modell, das geantwortet hat (D-080)
    const ideas = await primary.generate(input);
    return { generator: primary.id, ideas };
  } catch (err) {
    onError(err);
    if (primary.id === 'demo') throw err;
    const demo = new DemoIdeaGenerator();
    return { generator: `${demo.id}-fallback`, ideas: await demo.generate(input) };
  }
}
