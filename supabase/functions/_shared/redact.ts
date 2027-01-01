type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Entfernt alles ab dem ? aus Adressen in einem Text. */
export const redactUrls = (text: string) => text.replace(/(https?:\/\/[^\s?"')]+)\?[^\s"')]*/g, '$1?…');

/**
 * Bei Netzfehlern nennt fetch die ganze Adresse samt Token. Die Meldung landet in Logs (D-140),
 * deshalb ohne den Teil hinter dem ? weiterreichen.
 */
export function redactErrors(fetchImpl: FetchLike): FetchLike {
  return async (input, init) => {
    try {
      return await fetchImpl(input, init);
    } catch (err) {
      // Ein neuer Fehler ohne `cause`, sonst käme die ursprüngliche Meldung doch wieder ins Log
      throw new TypeError(redactUrls(err instanceof Error ? err.message : String(err)));
    }
  };
}
