import { describe, expect, it } from 'vitest';

import { parseTags, topHashtags, topSounds, toResearchHint } from './model';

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
