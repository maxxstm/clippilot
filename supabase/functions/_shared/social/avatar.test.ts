import { describe, expect, it } from 'vitest';

import { imageDataUrl } from './avatar.ts';

const respond = (type: string, body: Uint8Array<ArrayBuffer>) => async () =>
  new Response(body, { headers: { 'content-type': type } });

describe('imageDataUrl', () => {
  it('macht aus einem Profilbild eine Data-URL', async () => {
    const url = await imageDataUrl('https://cdn.test/a.jpg', respond('image/jpeg', new Uint8Array([1, 2, 3])));
    expect(url).toBe('data:image/jpeg;base64,AQID');
  });

  it('lehnt anderes als Bilder, zu große Dateien und unverschlüsselte Adressen ab', async () => {
    await expect(imageDataUrl('https://cdn.test/a', respond('text/html', new Uint8Array([1])))).rejects.toThrow();
    await expect(imageDataUrl('https://cdn.test/a', respond('image/png', new Uint8Array(2_000_001)))).rejects.toThrow();
    await expect(imageDataUrl('http://cdn.test/a', respond('image/png', new Uint8Array([1])))).rejects.toThrow();
  });
});
