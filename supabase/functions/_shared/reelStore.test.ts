import { describe, expect, it } from 'vitest';

import { pruneReelMedia } from './reelStore.ts';

type Admin = Parameters<typeof pruneReelMedia>[0];

/** Nachgestellter Bucket und Tabellen: merkt sich, was gelöscht und geleert wird. */
function fakeAdmin(files: string[]) {
  const removed: string[] = [];
  const cleared: string[] = [];
  const admin = {
    storage: {
      from: () => ({
        list: async () => ({ data: files.map((name) => ({ name })) }),
        remove: async (paths: string[]) => void removed.push(...paths),
      }),
    },
    from: (table: string) => ({
      update: (values: Record<string, null>) => ({
        like: async (column: string, pattern: string) => {
          cleared.push(`${table}.${Object.keys(values).join()} ${column} ${pattern}`);
          return { error: null };
        },
      }),
    }),
  } as unknown as Admin;
  return { admin, removed, cleared };
}

const FILES = ['2026-12-01-1.mp4', '2026-12-27-t1.mp4', '2026-12-27-2.jpg', '2026-12-27-1-cover.mp4'];

describe('pruneReelMedia', () => {
  it('löscht ohne Kopien alle fremden Reels und lässt lizenzierte Ersatzbilder', async () => {
    const { admin, removed, cleared } = fakeAdmin(FILES);
    await pruneReelMedia(admin, 'b1', '2026-12-28');
    expect(removed).toEqual(['b1/2026-12-01-1.mp4', 'b1/2026-12-27-t1.mp4', 'b1/2026-12-27-2.jpg']);
    expect(cleared).toHaveLength(4);
    expect(cleared).toContain('trend_reels.video_url video_url %/reel-media/b1/%');
  });

  it('löscht mit Kopien nur, was älter als 14 Tage ist', async () => {
    const { admin, removed, cleared } = fakeAdmin(FILES);
    await pruneReelMedia(admin, 'b1', '2026-12-28', true);
    expect(removed).toEqual(['b1/2026-12-01-1.mp4']);
    expect(cleared).toEqual([]);
  });
});
