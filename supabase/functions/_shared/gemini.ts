/**
 * Gemini-Aufruf mit Wiederholung und Ersatzmodellen (D-080). Google beantwortet Anfragen bei Überlastung mit 503;
 * laut Doku soll man dann mit wachsenden Pausen neu versuchen.
 */
type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export const GEMINI_MODEL = 'gemini-3.8-flash';
/**
 * Der Reihe nach, wenn das Hauptmodell nicht antwortet. Nicht gemini-3.7-flash: Google beantwortet das inzwischen
 * mit 3.8 (geprüft am 27.12.2026 über `modelVersion`), es wäre also mit überlastet.
 */
export const GEMINI_FALLBACKS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];

/** Alle Modelle sind gerade nicht erreichbar (überlastet, Kontingent, Netz), die Anfrage selbst war in Ordnung. */
export class GeminiBusyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiBusyError';
  }
}

export type GeminiOptions<T> = {
  apiKey: string;
  model?: string;
  fallbacks?: readonly string[];
  /** Anfrage ohne Modell: contents, generationConfig */
  request: object;
  /** Prüft die Antwort; wirft sie, versucht es das nächste Modell */
  parse: (json: unknown) => T;
  fetchImpl?: FetchLike;
  /** Zeit für alle Versuche zusammen */
  budgetMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/** Versuche beim Hauptmodell; Ersatzmodelle bekommen einen */
const ATTEMPTS = 3;
const MIN_ATTEMPT_MS = 3000;

export async function askGemini<T>(o: GeminiOptions<T>): Promise<{ value: T; model: string }> {
  const fetchImpl = o.fetchImpl ?? fetch;
  const sleep = o.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = o.now ?? Date.now;
  const main = o.model ?? GEMINI_MODEL;
  const models = [main, ...(o.fallbacks ?? GEMINI_FALLBACKS).filter((m) => m !== main)];
  const budget = o.budgetMs ?? 75_000;
  const deadline = now() + budget;
  let last: unknown = null;
  let busy = false;

  for (const [index, model] of models.entries()) {
    const attempts = index === 0 ? ATTEMPTS : 1;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const left = deadline - now();
      if (left < MIN_ATTEMPT_MS) break;
      let res: Response;
      let text: string;
      try {
        res = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.apiKey },
            body: JSON.stringify(o.request),
            // Ein hängender Versuch darf den Ersatzmodellen nicht die ganze Zeit nehmen
            signal: AbortSignal.timeout(index === models.length - 1 ? left : Math.min(left, budget * 0.6)),
          },
        );
        text = await res.text();
      } catch (err) {
        // Zeitüberschreitung oder Netzfehler: nicht noch einmal gleich lang warten, nächstes Modell
        last = err;
        busy = true;
        break;
      }
      if (res.ok) {
        try {
          const body = JSON.parse(text) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
          const answer = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
          return { value: o.parse(JSON.parse(answer)), model };
        } catch (err) {
          last = err;
          break;
        }
      }
      last = new Error(`Gemini HTTP ${res.status} (${model})`);
      if (res.status >= 500 || res.status === 408) {
        busy = true;
        if (attempt < attempts - 1) await sleep(1000 * 2 ** attempt + Math.random() * 500);
        continue;
      }
      // Kontingent dieses Modells erschöpft: Warten hilft nicht, das nächste hat ein eigenes
      if (res.status === 429) busy = true;
      // Modell abgeschaltet oder für den Schlüssel nicht frei → nächstes; ungültige Anfrage oder Schlüssel → Schluss
      else if (res.status !== 404) throw last;
      break;
    }
  }
  if (busy) throw new GeminiBusyError(last instanceof Error ? last.message : 'Gemini nicht erreichbar');
  throw last instanceof Error ? last : new Error('Gemini nicht erreichbar');
}
