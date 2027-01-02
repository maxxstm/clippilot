import { describe, expect, it } from 'vitest';

import { de } from '@/i18n/de';
import { buildCampaigns, dayText, estimate, parseAmount, parseDay, type Campaign } from './model';
import { PROGRAM_IDS, PROGRAMS, programsFor } from './programs';

const campaign = (more: Partial<Campaign> = {}): Campaign => ({
  id: 'c',
  user_id: 'u',
  brand_id: 'b',
  program: 'contentrewards',
  name: 'App',
  url: null,
  brief: '',
  tags: '',
  currency: 'EUR',
  per_thousand: 2,
  per_video: null,
  max_per_video: 50,
  ends_on: null,
  archived_at: null,
  created_at: '',
  updated_at: '',
  ...more,
});

describe('Kampagnen (D-150)', () => {
  it('schätzt nach Aufrufen, festem Betrag und Deckel', () => {
    expect(estimate(campaign(), 12_340)).toBe(24.68);
    expect(estimate(campaign(), 90_000)).toBe(50);
    expect(estimate(campaign(), null)).toBeNull();
    expect(estimate(campaign({ per_video: 30 }), null)).toBe(30);
    expect(estimate(campaign({ per_video: 30, max_per_video: null }), 1000)).toBe(32);
    expect(estimate(campaign({ per_thousand: null }), 1000)).toBeNull();
  });

  it('trennt Schätzung und Auszahlung und zählt nur Veröffentlichtes', () => {
    const post = (id: string, status = 'published') => ({ id, platform: 'instagram', status, permalink: null });
    const project = (id: string, posts: ReturnType<typeof post>[], more = {}) => ({
      id,
      title: id,
      status: 'ready',
      output_path: 'x',
      idea_id: null,
      campaign_id: 'c',
      posts,
      ...more,
    });
    const [view] = buildCampaigns(
      {
        campaigns: [campaign({ ends_on: '2027-01-10' })],
        ideas: [
          { id: 'i1', title: 'offen', campaign_id: 'c' },
          { id: 'i2', title: 'schon im Studio', campaign_id: 'c' },
        ],
        projects: [
          project('eins', [post('p1'), post('p2')]),
          project('zwei', [post('p3', 'planned')], { idea_id: 'i2' }),
          project('weg', [], { status: 'archived' }),
          project('fremd', [post('p4')], { campaign_id: null }),
        ],
        entries: [{ post_id: 'p1', submitted_at: '2027-01-02', paid: 18 }],
        views: [
          { post_id: 'p1', views: 10_000 },
          { post_id: 'p2', views: 5_000 },
        ],
      },
      '2027-01-10',
    );
    expect(view).toMatchObject({ estimate: 10, paid: 18, toSubmit: 1, ended: false });
    expect(view?.videos.map((v) => v.post.id)).toEqual(['p1', 'p2']);
    expect(view?.ideas.map((i) => i.id)).toEqual(['i1']);
    expect(view?.drafts.map((p) => p.id)).toEqual(['zwei']);
  });

  it('liest Beträge und Tage, wie man sie tippt', () => {
    expect([parseAmount('1,50 €'), parseAmount('0.25'), parseAmount(' ')]).toEqual([1.5, 0.25, null]);
    expect([parseAmount('viel'), parseAmount('0'), parseAmount('1.000,00')]).toEqual([undefined, undefined, undefined]);
    expect(parseAmount('0', true)).toBe(0);
    expect([parseDay('31.1.2027'), parseDay(''), parseDay('31.02.2027'), parseDay('morgen')]).toEqual([
      '2027-01-31',
      null,
      undefined,
      undefined,
    ]);
    expect(dayText('2027-01-31')).toBe('31.01.2027');
  });

  it('hat zu jedem Programm Texte und zeigt Passendes zuerst', () => {
    expect(PROGRAMS.map((p) => p.id)).toEqual([...PROGRAM_IDS]);
    expect(Object.keys(de.earn.programs).sort()).toEqual([...PROGRAM_IDS].sort());
    expect(programsFor('platform', ['tiktok']).map((p) => p.id)).toEqual(['tiktok', 'youtube']);
  });
});
