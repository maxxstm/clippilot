import { berlinDate } from './date';

/** Die 4 Schritte einer Idee im geführten Ablauf (Plan 2026-12-16). */
export const IDEA_STEPS = ['prepare', 'shoot', 'cut', 'post'] as const;
export type IdeaStep = (typeof IDEA_STEPS)[number];

export type IdeaProject = {
  id: string;
  idea_id: string | null;
  output_path: string | null;
  timeline_json: unknown;
  created_at: string;
  posts: { status: string }[];
};

/** Was ist erledigt? Vorbereitet = angenommen; gedreht = Clips im Projekt; geschnitten = Video fertig; gepostet = Post live. */
export function ideaProgress(
  idea: { status: string },
  project: IdeaProject | undefined,
): { done: Record<IdeaStep, boolean>; current: IdeaStep; count: number } {
  const clips = (project?.timeline_json as { clips?: unknown[] } | null)?.clips ?? [];
  const done: Record<IdeaStep, boolean> = {
    prepare: idea.status === 'accepted' || idea.status === 'produced' || Boolean(project),
    shoot: clips.length > 0,
    cut: Boolean(project?.output_path),
    post: Boolean(project?.posts.some((p) => p.status === 'published')),
  };
  const current = IDEA_STEPS.find((s) => !done[s]) ?? 'post';
  return { done, current, count: IDEA_STEPS.filter((s) => done[s]).length };
}

/** Neuestes Projekt je Idee. */
export function latestProjectByIdea(projects: IdeaProject[]): Map<string, IdeaProject> {
  const map = new Map<string, IdeaProject>();
  for (const p of projects) {
    if (!p.idea_id) continue;
    const prev = map.get(p.idea_id);
    if (!prev || prev.created_at < p.created_at) map.set(p.idea_id, p);
  }
  return map;
}

const DAY = 86_400_000;
const dayIndex = (ymd: string) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / DAY);

/**
 * Streak = Tage in Folge mit mindestens einem Post, bis heute oder gestern (heute darf noch offen sein).
 * Woche = Posts seit Montag (deutsche Zeit).
 */
export function postingStats(publishedAt: string[], now: Date = new Date()): { streak: number; thisWeek: number } {
  const today = dayIndex(berlinDate(now));
  const days = new Set(publishedAt.map((iso) => dayIndex(berlinDate(new Date(iso)))));
  let start = days.has(today) ? today : today - 1;
  let streak = 0;
  while (days.has(start)) {
    streak += 1;
    start -= 1;
  }
  // 1970-01-01 war ein Donnerstag → Montag = (index + 3) % 7 === 0
  const monday = today - ((today + 3) % 7);
  const thisWeek = publishedAt.filter((iso) => dayIndex(berlinDate(new Date(iso))) >= monday).length;
  return { streak, thisWeek };
}
