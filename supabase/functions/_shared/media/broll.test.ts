import { describe, expect, it } from 'vitest';

import { pickFile, searchStock } from './broll.ts';

const file = (width: number, host = 'videos.pexels.com') => ({
  link: `https://${host}/${width}.mp4`,
  file_type: 'video/mp4',
  width,
  height: (width * 16) / 9,
});

describe('pickFile', () => {
  it('nimmt die kleinste Datei ab 1080, sonst die größte', () => {
    expect(pickFile({ video_files: [file(2160), file(720), file(1080)] })).toContain('/1080.mp4');
    expect(pickFile({ video_files: [file(540), file(720), file(360)] })).toContain('/720.mp4');
  });

  it('nimmt nur Dateien von Pexels', () => {
    expect(pickFile({ video_files: [file(1080, 'example.com')] })).toBeNull();
  });
});

describe('searchStock', () => {
  const videos = [
    { id: 1, duration: 90, video_files: [file(1080)] },
    { id: 2, duration: 8, user: { name: 'Ana' }, video_files: [file(1080)] },
    { id: 3, duration: 9, video_files: [file(1080)] },
  ];
  const fetchImpl = async () => new Response(JSON.stringify({ videos }));

  it('überspringt zu lange und schon benutzte Videos', async () => {
    const used = new Set<number>();
    expect(await searchStock('key', 'laptop', used, fetchImpl)).toMatchObject({ id: 2, credit: 'Ana / Pexels' });
    expect(await searchStock('key', 'laptop', used, fetchImpl)).toMatchObject({ id: 3 });
    expect(await searchStock('key', 'laptop', used, fetchImpl)).toBeNull();
  });
});
