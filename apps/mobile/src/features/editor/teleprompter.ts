/** Teleprompter ohne UI: Tempo, Laufzeit und das Skript so, wie man es abliest. */

export const PROMPTER_SPEEDS = { slow: 110, normal: 140, fast: 175 } as const;
export type PrompterSpeed = keyof typeof PROMPTER_SPEEDS;

/** Abschnittsnamen wie „Hook:“ und Regie in eckigen Klammern liest niemand mit vor. */
export function spokenText(script: string): string {
  return script
    .replace(/\[[^\]\n]*\]/g, '')
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*(hook|intro|einstieg|hauptteil|body|outro|cta|call[ -]to[ -]action|schluss)\s*(\d+)?\s*:\s*/i, '')
        .trim(),
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Wie lange das Vorlesen dauert, in Sekunden. */
export const readSeconds = (text: string, speed: PrompterSpeed) => (wordCount(text) / PROMPTER_SPEEDS[speed]) * 60;

/** Pixel pro Sekunde, damit der ganze Text in seiner Lesezeit durchläuft. */
export function scrollRate(height: number, text: string, speed: PrompterSpeed): number {
  const seconds = readSeconds(text, speed);
  return seconds > 0 ? height / seconds : 0;
}
