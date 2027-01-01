import { describe, expect, it } from 'vitest';

import { GeminiTranscriber, normalizeSegments } from './transcribe.ts';

describe('normalizeSegments', () => {
  it('sortiert, kappt an der Dauer und entfernt Überlappungen', () => {
    const out = normalizeSegments(
      [
        { start: 2, end: 4.5, text: ' zweiter ' },
        { start: 0, end: 2.5, text: 'erster' },
        { start: 9, end: 12, text: 'zu lang' },
        { start: 11, end: 13, text: 'nach dem Ende' },
      ],
      10,
    );
    expect(out).toEqual([
      { start: 0, end: 2, text: 'erster' },
      { start: 2, end: 4.5, text: 'zweiter' },
      { start: 9, end: 10, text: 'zu lang' },
    ]);
  });

  it('verwirft leere und sehr kurze Abschnitte', () => {
    expect(normalizeSegments([{ start: 1, end: 1.1, text: 'x' }], 5)).toEqual([]);
  });
});

describe('GeminiTranscriber', () => {
  it('schickt Audio inline und liefert normalisierte Abschnitte', async () => {
    let sent: { contents: { parts: { inline_data?: { mime_type: string } }[] }[] } | undefined;
    const t = new GeminiTranscriber('key', 'm', async (_url, init) => {
      sent = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: '{"segments":[{"start":0,"end":1.5,"text":"Hallo zusammen"}]}' }] } },
          ],
        }),
      );
    });
    const out = await t.transcribe({ audioBase64: 'AAAA', mimeType: 'audio/wav', duration: 3, language: 'de' });
    expect(out).toEqual([{ start: 0, end: 1.5, text: 'Hallo zusammen' }]);
    expect(sent?.contents[0]?.parts[0]?.inline_data?.mime_type).toBe('audio/wav');
  });

  it('wirft bei HTTP-Fehlern', async () => {
    const t = new GeminiTranscriber('key', 'm', async () => new Response('x', { status: 429 }));
    await expect(
      t.transcribe({ audioBase64: 'A', mimeType: 'audio/wav', duration: 1, language: 'de' }),
    ).rejects.toThrow('429');
  });

  it('weicht bei Überlastung auf ein Ersatzmodell aus', async () => {
    const asked: string[] = [];
    const t = new GeminiTranscriber(
      'key',
      'm',
      async (url) => {
        asked.push(url);
        if (url.includes('/models/m:')) return new Response('x', { status: 503 });
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"segments":[]}' }] } }] }));
      },
      async () => {},
    );
    await expect(
      t.transcribe({ audioBase64: 'A', mimeType: 'audio/wav', duration: 1, language: 'de' }),
    ).resolves.toEqual([]);
    expect(asked.filter((url) => url.includes('/models/m:'))).toHaveLength(3);
    expect(asked.at(-1)).not.toContain('/models/m:');
  });
});
