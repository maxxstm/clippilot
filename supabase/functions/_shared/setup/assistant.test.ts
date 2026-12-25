import { describe, expect, it, vi } from 'vitest';

import { GeminiSetupAssistant, setupImportSchema } from './assistant.ts';

const reply = (value: unknown) =>
  vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] }),
  );

describe('GeminiSetupAssistant', () => {
  it('liefert höchstens 6 Vorschläge ohne Dopplungen', async () => {
    const fetchImpl = reply({ painPoints: ['Keine Zeit', 'Keine Zeit', 'b12', 'c12', 'd12', 'e12', 'f12', 'g12'] });
    const list = await new GeminiSetupAssistant('k', 'm', fetchImpl).suggestPainPoints({ niche: 'Yoga', audience: '' });
    expect(list).toEqual(['Keine Zeit', 'b12', 'c12', 'd12', 'e12', 'f12']);
    expect(String(fetchImpl.mock.calls[0]?.[1].body)).toContain('Yoga');
  });

  it('übernimmt gültige Felder und verwirft unbrauchbare', async () => {
    const r = await new GeminiSetupAssistant(
      'k',
      'm',
      reply({
        goal: 'sales',
        niche: ' Kochen ',
        ageMin: 5,
        ageMax: 30,
        platforms: ['tiktok', 'myspace'],
        language: 'fr',
      }),
    ).importText('…');
    expect(r).toMatchObject({
      goal: 'sales',
      niche: 'Kochen',
      ageMin: null,
      ageMax: 30,
      platforms: ['tiktok'],
      language: null,
      painPoints: [],
    });
  });

  it('kürzt auf die Limits der Datenbank', () => {
    expect(setupImportSchema.parse({ niche: 'x'.repeat(900) }).niche).toHaveLength(500);
  });

  it('meldet HTTP-Fehler', async () => {
    const fail = async () => new Response('', { status: 500 });
    await expect(new GeminiSetupAssistant('k', 'm', fail).importText('…')).rejects.toThrow('Gemini HTTP 500');
  });
});
