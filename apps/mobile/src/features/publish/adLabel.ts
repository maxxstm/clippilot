/**
 * Kennzeichnung bezahlter Videos (D-150). Das Wort ist in Deutschland vorgegeben und wird deshalb nicht übersetzt.
 * Der Server setzt es beim Posten genauso (`_shared/social/adLabel.ts`), ein Test hält beides gleich.
 */
export const AD_LABEL = 'Werbung';

const LABELED = /^\s*(werbung|anzeige|bezahlte werbepartnerschaft)(?![\p{L}\p{N}])/iu;

export const withAdLabel = (caption: string): string =>
  LABELED.test(caption) ? caption : `${AD_LABEL} | ${caption}`.trim().slice(0, 2200);
