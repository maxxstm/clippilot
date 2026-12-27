import { z } from 'zod';

import { dialogueSchema, type Dialogue } from './dialogue.ts';

/** Eine Fassung, wie `claim_series_voice` sie übergibt. Die Engine prüft das ganze Skript später noch einmal streng. */
export const claimSchema = z.object({
  variant_id: z.uuid(),
  owner_id: z.uuid(),
  language: z.enum(['de', 'en']),
  take: z.number().int().min(1),
  script: z.object({ zeilen: z.array(z.object({ sprecher: z.string(), text: z.string() })).min(1) }),
  voices: z.object({
    roles: z.record(z.string(), z.object({ voice: z.string(), style: z.record(z.string(), z.string()).optional() })),
  }),
});
export type Claim = z.infer<typeof claimSchema>;

/** Skriptzeilen → Dialog mit den gewählten Stimmen und dem Sprechstil der Rolle in dieser Sprache */
export function toDialogue({ script, voices, language }: Pick<Claim, 'script' | 'voices' | 'language'>): Dialogue {
  return dialogueSchema.parse({
    voices: Object.fromEntries(Object.entries(voices.roles).map(([role, r]) => [role, r.voice])),
    lines: script.zeilen.map((z) => {
      const style = voices.roles[z.sprecher]?.style?.[language];
      return { speaker: z.sprecher, text: z.text, ...(style ? { style } : {}) };
    }),
  });
}
