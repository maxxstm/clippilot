import { describe, expect, it } from 'vitest';

import { dialogueSchema, GeminiDialogueVoice, takeName, wavStats } from './dialogue.ts';

const dialogue = {
  voices: { narrator: 'Achird', character: 'Leda' },
  lines: [
    { speaker: 'narrator', text: 'Hallo.', style: 'ruhig' },
    { speaker: 'character', text: '[gasps] Echt?' },
  ],
};

/** Eine Sekunde 24 kHz mono mit konstantem Pegel */
function wav(level: number): Uint8Array {
  const data = 48_000;
  const v = new DataView(new ArrayBuffer(44 + data));
  const put = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF');
  put(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint32(28, 48_000, true);
  put(36, 'data');
  v.setUint32(40, data, true);
  for (let i = 0; i < data / 2; i++) v.setInt16(44 + i * 2, level, true);
  return new Uint8Array(v.buffer);
}

describe('GeminiDialogueVoice', () => {
  it('schickt den Dialog als Ganzes, mit Stimme je Rolle und Regieangaben als Tags', async () => {
    let sent: unknown;
    const audio = btoa(String.fromCharCode(1, 2, 3));
    const voice = new GeminiDialogueVoice('key', 'm', async (_url, init) => {
      sent = JSON.parse(String(init.body));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { data: audio } }] } }] }));
    });
    expect([...(await voice.speak(dialogue))]).toEqual([1, 2, 3]);
    expect(sent).toMatchObject({
      contents: [
        {
          parts: [
            { text: 'Hallo.', speech_metadata: { speaker: 'narrator', style: 'ruhig' } },
            { text: '<gasp> Echt?', speech_metadata: { speaker: 'character' } },
          ],
        },
      ],
      generationConfig: {
        speechConfig: {
          multiSpeakerVoiceConfig: {
            speakerVoiceConfigs: [
              { speaker: 'narrator', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Achird' } } },
              { speaker: 'character', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Leda' } } },
            ],
          },
        },
      },
    });
  });

  it('meldet Fehler und fehlenden Ton, statt still weiterzumachen', async () => {
    const reply = (res: Response) => new GeminiDialogueVoice('key', 'm', async () => res).speak(dialogue);
    await expect(reply(new Response('quota', { status: 429 }))).rejects.toThrow('429');
    await expect(reply(new Response('{}'))).rejects.toThrow('keinen Ton');
  });
});

describe('dialogueSchema', () => {
  it('verlangt eine Stimme je Rolle und begrenzt die Länge', () => {
    expect(dialogueSchema.safeParse(dialogue).success).toBe(true);
    expect(dialogueSchema.safeParse({ ...dialogue, voices: { narrator: 'Achird' } }).success).toBe(false);
    const long = Array.from({ length: 5 }, () => ({ speaker: 'narrator', text: 'a'.repeat(450) }));
    expect(dialogueSchema.safeParse({ ...dialogue, lines: long }).success).toBe(false);
  });
});

describe('wavStats und takeName', () => {
  it('misst Dauer und Pegel', () => {
    expect(wavStats(wav(16384))).toEqual({ seconds: 1, peakDb: -6, rmsDb: -6 });
    expect(() => wavStats(new Uint8Array(50))).toThrow('Keine WAV-Datei');
  });
  it('gibt demselben Dialog denselben Namen, anderen Stimmen einen neuen', async () => {
    const name = await takeName('x', dialogue);
    const swapped = { ...dialogue, voices: { character: 'Leda', narrator: 'Achird' } };
    expect(await takeName('x', swapped)).toBe(name);
    expect(await takeName('x', { ...dialogue, voices: { narrator: 'Puck', character: 'Leda' } })).not.toBe(name);
  });
});
