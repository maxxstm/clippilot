import { describe, expect, it } from 'vitest';

import { ideaProgress, latestProjectByIdea, postingStats, type IdeaProject } from './progress';

const project = (over: Partial<IdeaProject> = {}): IdeaProject => ({
  id: 'p1',
  idea_id: 'i1',
  output_path: null,
  timeline_json: { clips: [] },
  created_at: '2026-12-16T08:00:00Z',
  posts: [],
  ...over,
});

describe('ideaProgress', () => {
  it('startet bei Vorbereiten', () => {
    expect(ideaProgress({ status: 'new' }, undefined)).toMatchObject({ current: 'prepare', count: 0 });
  });
  it('zählt angenommen, gedreht, geschnitten, gepostet', () => {
    expect(ideaProgress({ status: 'accepted' }, undefined).current).toBe('shoot');
    expect(ideaProgress({ status: 'accepted' }, project({ timeline_json: { clips: [{}] } })).current).toBe('cut');
    const cut = project({ timeline_json: { clips: [{}] }, output_path: 'x.mp4' });
    expect(ideaProgress({ status: 'accepted' }, cut).current).toBe('post');
    const posted = { ...cut, posts: [{ status: 'published' }] };
    expect(ideaProgress({ status: 'accepted' }, posted)).toMatchObject({ count: 4 });
  });
  it('nimmt das neueste Projekt je Idee', () => {
    const map = latestProjectByIdea([
      project({ id: 'alt' }),
      project({ id: 'neu', created_at: '2026-12-16T09:00:00Z' }),
      project({ id: 'ohne', idea_id: null }),
    ]);
    expect(map.get('i1')?.id).toBe('neu');
    expect(map.size).toBe(1);
  });
});

describe('postingStats', () => {
  const now = new Date('2026-12-16T12:00:00Z'); // Mittwoch
  it('zählt Streak bis heute oder gestern', () => {
    expect(postingStats(['2026-12-16T08:00:00Z', '2026-12-15T08:00:00Z', '2026-12-14T08:00:00Z'], now).streak).toBe(3);
    expect(postingStats(['2026-12-15T08:00:00Z', '2026-12-14T08:00:00Z'], now).streak).toBe(2);
    expect(postingStats(['2026-12-13T08:00:00Z'], now).streak).toBe(0);
    expect(postingStats([], now)).toEqual({ streak: 0, thisWeek: 0 });
  });
  it('zählt Posts seit Montag in deutscher Zeit', () => {
    // Sonntag 23:30 UTC = Montag 00:30 in Berlin → zählt zur Woche
    expect(postingStats(['2026-12-13T23:30:00Z', '2026-12-13T12:00:00Z', '2026-12-16T08:00:00Z'], now).thisWeek).toBe(
      2,
    );
  });
});
