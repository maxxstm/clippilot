import { describe, expect, it } from 'vitest';

import type { Dialogue } from './dialogue.ts';
import { claimSchema, toDialogue } from './seriesVoice.ts';
import { isComplete, recordTake, type TakeBucket } from './take.ts';

const dialogue: Dialogue = {
  voices: { a: 'A', b: 'B' },
  lines: [
    { speaker: 'a', text: 'Am Ende bleiben neun Prozent übrig.' },
    { speaker: 'b', text: '[gasps] So wenig?' },
  ],
};

function silence(): Uint8Array {
  const v = new DataView(new ArrayBuffer(144));
  const put = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF');
  put(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint32(28, 48_000, true);
  put(36, 'data');
  v.setUint32(40, 100, true);
  return new Uint8Array(v.buffer);
}

describe('recordTake', () => {
  it('erzeugt denselben Dialog nur einmal, eine neue Aufnahme aber wirklich neu', async () => {
    const files = new Map<string, Uint8Array>();
    const bucket: TakeBucket = {
      download: async (path) => ({ data: files.has(path) ? new Blob([files.get(path)!.slice().buffer]) : null }),
      upload: async (path, body) => {
        files.set(path, body);
        return { error: null };
      },
    };
    let spoken = 0;
    const voice = { id: 'v', speak: async () => (spoken++, silence()) };
    const first = await recordTake(bucket, voice, 'u', dialogue);
    const again = await recordTake(bucket, voice, 'u', dialogue);
    expect([first.reused, again.reused, spoken]).toEqual([false, true, 1]);
    const second = await recordTake(bucket, voice, 'u', dialogue, 2);
    expect(second.path).toBe(first.path.replace('.wav', '-2.wav'));
    expect(spoken).toBe(2);
  });
});

describe('isComplete', () => {
  it('akzeptiert Ziffern statt Wörtern, aber keine fehlenden oder zusätzlichen Sätze', () => {
    expect(isComplete(dialogue, [{ text: 'Am Ende bleiben 9 % übrig.' }, { text: 'So wenig?' }])).toBe(true);
    expect(isComplete(dialogue, [{ text: 'Am Ende bleiben' }])).toBe(false);
    expect(isComplete(dialogue, [...dialogue.lines, ...dialogue.lines])).toBe(false);
  });
});

describe('toDialogue', () => {
  const claim = {
    variant_id: '7d2fbdb3-0000-4000-8000-000000000001',
    owner_id: '7d2fbdb3-0000-4000-8000-000000000002',
    language: 'de',
    take: 1,
    script: { caption: 'x', zeilen: [{ sprecher: 'b', text: 'Hallo', szene: 's' }] },
    voices: { id: 'a', roles: { a: { voice: 'A' }, b: { voice: 'B', style: { de: 'fröhlich', en: 'cheerful' } } } },
  };
  it('nimmt Stimme und Sprechstil der Rolle', () => {
    expect(toDialogue(claimSchema.parse(claim))).toEqual({
      voices: { a: 'A', b: 'B' },
      lines: [{ speaker: 'b', text: 'Hallo', style: 'fröhlich' }],
    });
  });
  it('lehnt eine Rolle ohne Stimme ab', () => {
    const unknown = { ...claim, script: { zeilen: [{ sprecher: 'c', text: 'Hallo' }] } };
    expect(() => toDialogue(claimSchema.parse(unknown))).toThrow();
  });
});
