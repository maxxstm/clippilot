import { describe, expect, it } from 'vitest';

import {
  creatorStats,
  parseTags,
  profileHandle,
  sortTrends,
  suggestedCreators,
  topHashtags,
  topSounds,
  toResearchHint,
} from './model';

describe('Trends', () => {
  it('zeigt Hashtags, die sich wiederholen, häufigste zuerst', () => {
    const t = [{ hashtags: ['a', 'b', 'c'] }, { hashtags: ['a', 'b', 'c'] }, { hashtags: ['a', 'd'] }];
    expect(topHashtags(t)).toEqual(['#a', '#b', '#c']);
    expect(topHashtags([{ hashtags: ['x', 'y'] }])).toEqual(['#x', '#y']);
  });
  it('zählt Sounds und lässt Originalton weg', () => {
    expect(topSounds([{ sound: 'S' }, { sound: null }, { sound: 'S' }])).toEqual([{ value: 'S', count: 2 }]);
  });
  it('macht aus der Eingabe höchstens drei Suchbegriffe', () => {
    expect(parseTags('#KI Tools, coding\n Coding,  , a, startup, vierter')).toEqual(['ki tools', 'coding', 'startup']);
  });
  it('kennt nur Hinweise mit eigenem Text', () => {
    expect(toResearchHint('budget')).toBe('budget');
    expect(toResearchHint('done')).toBeNull();
    expect(toResearchHint(undefined)).toBeNull();
  });
});

describe('Vorbild-Creator aus den Trends', () => {
  const trends = [
    { creator_handle: 'Anna.Fit', view_count: 200_000 },
    { creator_handle: 'anna.fit', view_count: 900_000 },
    { creator_handle: 'ben', view_count: null },
    { creator_handle: null, view_count: 5 },
  ];

  it('fasst Reels je Creator zusammen', () => {
    expect(creatorStats(trends).get('anna.fit')).toEqual({ handle: 'Anna.Fit', reels: 2, bestViews: 900_000 });
    expect(creatorStats(trends).get('ben')?.bestViews).toBeNull();
  });

  it('schlägt nur vor, wer noch kein Vorbild ist', () => {
    const saved = ['https://www.instagram.com/anna.fit/', 'https://www.instagram.com/reel/C9abc123/'];
    expect(suggestedCreators(trends, saved).map((c) => c.handle)).toEqual(['ben']);
  });

  it('liest den Namen nur aus Profil-Links', () => {
    expect(profileHandle('https://www.instagram.com/anna.fit/')).toBe('anna.fit');
    expect(profileHandle('https://www.instagram.com/reel/C9abc123/')).toBeNull();
  });

  it('sortiert nach Zahlen, Unbekanntes ans Ende', () => {
    const list = [
      { view_count: null, like_count: 3 },
      { view_count: 10, like_count: 1 },
    ];
    expect(sortTrends(list, 'views')[0]?.view_count).toBe(10);
    expect(sortTrends(list, 'likes')[0]?.like_count).toBe(3);
    expect(sortTrends(list, 'new')).toBe(list);
  });
});
