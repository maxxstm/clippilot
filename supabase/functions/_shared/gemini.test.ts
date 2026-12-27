import { describe, expect, it } from 'vitest';

import { askGemini, GeminiBusyError } from './gemini.ts';

const ok = (value: unknown) =>
  Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });

/** Antworten der Reihe nach; merkt sich Modelle und Pausen. */
function setup(replies: (() => Response | Promise<Response>)[]) {
  const models: string[] = [];
  const pauses: number[] = [];
  let i = 0;
  const run = (extra: object = {}) =>
    askGemini({
      apiKey: 'k',
      model: 'haupt',
      fallbacks: ['ersatz', 'klein'],
      request: {},
      parse: (json) => {
        if ((json as { bad?: boolean }).bad) throw new Error('ungültig');
        return json;
      },
      fetchImpl: async (url) => {
        models.push(/models\/([^:]+):/.exec(url)?.[1] ?? '');
        return (replies[i++] ?? (() => new Response('', { status: 503 })))();
      },
      sleep: async (ms) => {
        pauses.push(ms);
      },
      ...extra,
    });
  return { run, models, pauses };
}
const status = (code: number) => () => new Response('', { status: code });

describe('askGemini', () => {
  it('versucht es bei Überlastung noch einmal, mit wachsender Pause', async () => {
    const s = setup([status(503), status(500), () => ok({ a: 1 })]);
    expect(await s.run()).toEqual({ value: { a: 1 }, model: 'haupt' });
    expect(s.models).toEqual(['haupt', 'haupt', 'haupt']);
    expect(s.pauses[0]).toBeGreaterThanOrEqual(1000);
    expect(s.pauses[1]).toBeGreaterThanOrEqual(2000);
  });

  it('weicht danach auf die Ersatzmodelle aus', async () => {
    const s = setup([status(503), status(503), status(503), status(404), () => ok('x')]);
    expect(await s.run()).toEqual({ value: 'x', model: 'klein' });
    expect(s.models).toEqual(['haupt', 'haupt', 'haupt', 'ersatz', 'klein']);
  });

  it('wartet bei erschöpftem Kontingent nicht, sondern wechselt sofort', async () => {
    const s = setup([status(429), () => ok('x')]);
    expect((await s.run()).model).toBe('ersatz');
    expect(s.pauses).toEqual([]);
  });

  it('wechselt bei Zeitüberschreitung und unbrauchbarer Antwort das Modell', async () => {
    const s = setup([
      () => Promise.reject(new DOMException('zu lang', 'TimeoutError')),
      () => ok({ bad: true }),
      () => ok('x'),
    ]);
    expect((await s.run()).model).toBe('klein');
  });

  it('meldet Überlastung, wenn kein Modell antwortet', async () => {
    const s = setup([]);
    await expect(s.run()).rejects.toBeInstanceOf(GeminiBusyError);
    expect(s.models).toHaveLength(5);
  });

  it('hört bei falschem Schlüssel oder ungültiger Anfrage sofort auf', async () => {
    const s = setup([status(400)]);
    await expect(s.run()).rejects.not.toBeInstanceOf(GeminiBusyError);
    expect(s.models).toEqual(['haupt']);
  });

  it('hält das Zeitbudget ein', async () => {
    let clock = 0;
    const s = setup([]);
    await expect(
      s.run({ budgetMs: 10_000, now: () => clock, sleep: async () => void (clock += 8000) }),
    ).rejects.toThrow('503');
    expect(s.models).toEqual(['haupt']);
  });

  describe('langsames Hauptmodell', () => {
    /** Antwortet nach `ms`, bricht wie fetch ab */
    const slow = (ms: number, reply: () => Response) => (init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        const timer = setTimeout(() => resolve(reply()), ms);
        init.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(init.signal?.reason);
        });
      });
    const run = (replies: Record<string, (init: RequestInit) => Promise<Response>>, aborted: string[] = []) =>
      askGemini({
        apiKey: 'k',
        model: 'haupt',
        fallbacks: ['ersatz', 'klein'],
        request: {},
        parse: (json) => json,
        hedgeMs: 10,
        sleep: async () => {},
        fetchImpl: (url, init) => {
          const model = /models\/([^:]+):/.exec(url)?.[1] ?? '';
          init.signal?.addEventListener('abort', () => aborted.push(model));
          return replies[model]!(init);
        },
      });

    it('nimmt die schnellere Antwort eines Ersatzmodells und bricht das Hauptmodell ab', async () => {
      const aborted: string[] = [];
      const answer = await run({ haupt: slow(5000, () => ok(1)), ersatz: slow(5, () => ok(2)) }, aborted);
      expect(answer).toEqual({ value: 2, model: 'ersatz' });
      expect(aborted).toContain('haupt');
    });

    it('wartet weiter auf das Hauptmodell, wenn alle Ersatzmodelle überlastet sind', async () => {
      const busy = slow(1, () => new Response('', { status: 503 }));
      expect(await run({ haupt: slow(80, () => ok(1)), ersatz: busy, klein: busy })).toEqual({
        value: 1,
        model: 'haupt',
      });
    });
  });
});
