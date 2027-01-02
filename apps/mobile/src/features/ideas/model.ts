import { z } from 'zod';

import type { Tables } from '@/lib/database.types';
import { withAdLabel } from '../publish/adLabel';
import { limitHashtags } from '../publish/hashtags';

export const shotSchema = z.object({
  shot: z.string(),
  description: z.string(),
  durationSeconds: z.number().nullable().optional(),
});
export type Shot = z.infer<typeof shotSchema>;

export type IdeaStatus = 'new' | 'accepted' | 'dismissed' | 'produced';
export type IdeaReference = Pick<
  Tables<'idea_references'>,
  | 'id'
  | 'url'
  | 'platform'
  | 'creator_handle'
  | 'why_it_works'
  | 'is_source'
  | 'title'
  | 'view_count'
  | 'like_count'
  | 'comment_count'
  | 'share_count'
  | 'video_url'
  | 'thumbnail_url'
>;
export type Idea = Tables<'daily_ideas'> & { idea_references: IdeaReference[] };

/** shot_list kommt als JSON aus der DB – ungültige Einträge werden still verworfen. */
export function parseShotList(value: unknown): Shot[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const r = shotSchema.safeParse(v);
    return r.success ? [r.data] : [];
  });
}

export function captionWithHashtags(
  idea: Pick<Idea, 'caption' | 'hashtags'> & { campaign_id?: string | null },
): string {
  // Instagram und TikTok erlauben nur 5 Hashtags, auch bei Ideen von früher (D-088)
  const text = limitHashtags(idea.hashtags.length ? `${idea.caption}\n\n${idea.hashtags.join(' ')}` : idea.caption);
  return idea.campaign_id ? withAdLabel(text) : text;
}

/** Beispiel-Ideen, weil die KI überlastet war; der Server ersetzt sie von selbst (D-080). */
export function isAiBusy(ideas: Pick<Idea, 'generator'>[]): boolean {
  return ideas.length > 0 && ideas.every((i) => i.generator === 'demo-fallback');
}

export function isDemo(ideas: Pick<Idea, 'generator'>[]): boolean {
  return ideas.length > 0 && ideas.every((i) => i.generator.startsWith('demo'));
}
