import type { Tables } from '@/lib/database.types';
import { localDay } from '../plan/model';

export type Campaign = Tables<'campaigns'>;
export type Entry = Pick<Tables<'campaign_entries'>, 'post_id' | 'submitted_at' | 'paid'>;
export type CampaignPost = { id: string; platform: string; status: string; permalink: string | null };
export type CampaignProject = {
  id: string;
  title: string;
  status: string;
  output_path: string | null;
  idea_id: string | null;
  campaign_id: string | null;
  posts: CampaignPost[];
};
export type CampaignIdea = { id: string; title: string; campaign_id: string | null };
type Views = { post_id: string | null; views: number | null };

export type PostedVideo = {
  post: CampaignPost;
  title: string;
  views: number | null;
  submitted: boolean;
  /** Was wirklich ausgezahlt wurde */
  paid: number | null;
  /** Geschätzt nach den eingetragenen Sätzen; null = noch keine Zahlen oder keine Sätze */
  estimate: number | null;
};
export type CampaignView = {
  campaign: Campaign;
  /** Skripte, aus denen noch kein Projekt wurde */
  ideas: CampaignIdea[];
  /** Projekte, die noch nirgends veröffentlicht sind */
  drafts: CampaignProject[];
  videos: PostedVideo[];
  estimate: number;
  paid: number;
  toSubmit: number;
  ended: boolean;
};

const cents = (n: number) => Math.round(n * 100) / 100;

/** Schätzung für ein Video: fester Betrag plus Aufrufe, höchstens der Deckel der Kampagne. */
export function estimate(
  c: Pick<Campaign, 'per_thousand' | 'per_video' | 'max_per_video'>,
  views: number | null,
): number | null {
  const byViews = c.per_thousand !== null && views !== null ? (views / 1000) * c.per_thousand : null;
  if (byViews === null && c.per_video === null) return null;
  return cents(Math.min(c.max_per_video ?? Infinity, (c.per_video ?? 0) + (byViews ?? 0)));
}

export function buildCampaigns(
  input: {
    campaigns: Campaign[];
    ideas: CampaignIdea[];
    projects: CampaignProject[];
    entries: Entry[];
    views: Views[];
  },
  today = localDay(new Date()),
): CampaignView[] {
  return input.campaigns.map((campaign) => {
    const projects = input.projects.filter((p) => p.campaign_id === campaign.id);
    const videos = projects.flatMap((p) =>
      p.posts
        .filter((x) => x.status === 'published')
        .map((post): PostedVideo => {
          const entry = input.entries.find((e) => e.post_id === post.id);
          const views = input.views.find((v) => v.post_id === post.id)?.views ?? null;
          return {
            post,
            title: p.title,
            views,
            submitted: !!entry?.submitted_at,
            paid: entry?.paid ?? null,
            estimate: estimate(campaign, views),
          };
        }),
    );
    const used = new Set(projects.map((p) => p.idea_id));
    return {
      campaign,
      ideas: input.ideas.filter((i) => i.campaign_id === campaign.id && !used.has(i.id)),
      drafts: projects.filter((p) => p.status !== 'archived' && !p.posts.some((x) => x.status === 'published')),
      videos,
      // Ausgezahltes zählt nicht noch einmal als Schätzung
      estimate: cents(videos.reduce((sum, v) => sum + (v.paid === null ? (v.estimate ?? 0) : 0), 0)),
      paid: cents(videos.reduce((sum, v) => sum + (v.paid ?? 0), 0)),
      toSubmit: videos.filter((v) => !v.submitted).length,
      ended: !!campaign.archived_at || (!!campaign.ends_on && campaign.ends_on < today),
    };
  });
}

/** „1,50" oder „1.50" → 1.5; leer = null, unlesbar oder zu groß = undefined */
export function parseAmount(text: string, allowZero = false): number | null | undefined {
  const value = text.trim().replace(/[€$\s]/g, '');
  if (!value) return null;
  if (!/^\d{1,6}([.,]\d{1,2})?$/.test(value)) return undefined;
  const n = Number(value.replace(',', '.'));
  return n > 0 || allowZero ? n : undefined;
}

/** „31.1.2027" → „2027-01-31"; leer = null, kein echter Tag = undefined */
export function parseDay(text: string): string | null | undefined {
  if (!text.trim()) return null;
  const m = /^(\d{1,2})\.(\d{1,2})\.(20\d{2})$/.exec(text.trim());
  if (!m) return undefined;
  const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : undefined;
}

export const dayText = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : '');
export const amountText = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));
