/** Instagram (seit Dezember 2025) und TikTok erlauben höchstens 5 Hashtags je Beitrag (D-087). */
export const HASHTAG_LIMIT = 5;
export const LIMITED_PLATFORMS: readonly string[] = ['instagram', 'tiktok'];

const TAG = /(?<=^|\s)#[\p{L}\p{N}_]+/gu;

export function countHashtags(text: string): number {
  return text.match(TAG)?.length ?? 0;
}

/** Behält die ersten Hashtags und streicht die übrigen samt der Lücken, die sie hinterlassen. */
export function limitHashtags(text: string, max = HASHTAG_LIMIT): string {
  if (countHashtags(text) <= max) return text;
  let seen = 0;
  return text
    .split('\n')
    .flatMap((line) => {
      let removed = false;
      const next = line.replace(TAG, (tag) => {
        seen += 1;
        if (seen <= max) return tag;
        removed = true;
        return '';
      });
      if (!removed) return [line];
      const tidy = next.replace(/[ \t]{2,}/g, ' ').trim();
      return tidy ? [tidy] : [];
    })
    .join('\n')
    .trimEnd();
}
