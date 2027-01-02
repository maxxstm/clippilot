/** Kennzeichnung bezahlter Videos (D-150): Der Hinweis steht laut Leitfaden der Medienanstalten am Anfang der Caption. */
const LABELED = /^\s*(werbung|anzeige|bezahlte werbepartnerschaft)(?![\p{L}\p{N}])/iu;
const MAX = 2200;

export const isAd = (timeline: unknown): boolean => (timeline as { adLabel?: unknown } | null)?.adLabel === true;

export const withAdLabel = (caption: string): string =>
  LABELED.test(caption) ? caption : `Werbung | ${caption}`.trim().slice(0, MAX);
