/**
 * Gemini-Aufruf mit Wiederholung und Ersatzmodellen (D-080). Google beantwortet Anfragen bei Überlastung mit 503;
 * laut Doku soll man dann mit wachsenden Pausen neu versuchen. Oft antwortet es dann auch nur sehr langsam (am
 * 27.12.2026 gemessen: 82 Sekunden für drei Ideen). Deshalb laufen die Ersatzmodelle nach `hedgeMs` parallel mit; die erste
 * brauchbare Antwort zählt.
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
  /** So lange hat das Hauptmodell allein Zeit, danach fragen wir die Ersatzmodelle zusätzlich */
  hedgeMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/** Versuche beim Hauptmodell; Ersatzmodelle bekommen einen */
const ATTEMPTS = 3;
const MIN_ATTEMPT_MS = 3000;

type Answer<T> = { value: T; model: string };

/** Anfrage oder Schlüssel ungültig: Kein anderes Modell kann helfen */
class FatalError extends Error {}

export async function askGemini<T>(o: GeminiOptions<T>): Promise<Answer<T>> {
  const fetchImpl = o.fetchImpl ?? fetch;
  const sleep = o.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = o.now ?? Date.now;
  const main = o.model ?? GEMINI_MODEL;
  const fallbacks = (o.fallbacks ?? GEMINI_FALLBACKS).filter((m) => m !== main);
  const budget = o.budgetMs ?? 110_000;
  const deadline = now() + budget;
  // Bricht den langsameren Strang ab, sobald eine Antwort da ist
  const stop = new AbortController();
  let last: unknown = null;
  let busy = false;

  /** Fragt ein Modell; null heißt: das nächste versuchen */
  async function ask(model: string, attempts: number, share: number): Promise<Answer<T> | null> {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const left = deadline - now();
      if (left < MIN_ATTEMPT_MS || stop.signal.aborted) return null;
      let res: Response;
      let text: string;
      try {
        res = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.apiKey },
            body: JSON.stringify(o.request),
            signal: AbortSignal.any([stop.signal, AbortSignal.timeout(Math.floor(left * share))]),
          },
        );
        text = await res.text();
      } catch (err) {
        // Zeitüberschreitung oder Netzfehler: nicht noch einmal gleich lang warten
        if (stop.signal.aborted) return null;
        last = err;
        busy = true;
        return null;
      }
      if (res.ok) {
        try {
          const body = JSON.parse(text) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
          const answer = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
          return { value: o.parse(JSON.parse(answer)), model };
        } catch (err) {
          last = err;
          return null;
        }
      }
      const message = `Gemini HTTP ${res.status} (${model})`;
      last = new Error(message);
      if (res.status >= 500 || res.status === 408) {
        busy = true;
        if (attempt < attempts - 1) await sleep(1000 * 2 ** attempt + Math.random() * 500);
        continue;
      }
      // Kontingent dieses Modells erschöpft: Warten hilft nicht, das nächste hat ein eigenes
      if (res.status === 429) busy = true;
      // Modell abgeschaltet oder für den Schlüssel nicht frei → nächstes; ungültige Anfrage oder Schlüssel → Schluss
      else if (res.status !== 404) throw new FatalError(message);
      return null;
    }
    return null;
  }

  async function askFallbacks(): Promise<Answer<T> | null> {
    for (const [index, model] of fallbacks.entries()) {
      // Ein hängendes Ersatzmodell darf dem nächsten nicht die ganze Zeit nehmen
      const answer = await ask(model, 1, index === fallbacks.length - 1 ? 1 : 0.6);
      if (answer) return answer;
    }
    return null;
  }

  let hedge: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = await new Promise<Answer<T> | null>((resolve, reject) => {
      let second: Promise<void> | null = null;
      const startFallbacks = () =>
        (second ??= askFallbacks().then((a) => {
          if (a) resolve(a);
        }));
      hedge = setTimeout(() => void startFallbacks().catch(reject), o.hedgeMs ?? budget * 0.25);
      ask(main, ATTEMPTS, 1)
        .then(async (a) => {
          if (a) return resolve(a);
          // Erst wenn beide Stränge nichts haben, ist wirklich Schluss
          await startFallbacks();
          resolve(null);
        })
        .catch(reject);
    });
    if (answer) return answer;
  } finally {
    clearTimeout(hedge);
    stop.abort();
  }
  if (busy) throw new GeminiBusyError(last instanceof Error ? last.message : 'Gemini nicht erreichbar');
  throw last instanceof Error ? last : new Error('Gemini nicht erreichbar');
}
