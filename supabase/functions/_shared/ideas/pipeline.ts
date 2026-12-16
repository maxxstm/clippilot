import { generateWithFallback } from './factory.ts';
import { mirrorReelMedia, type MediaStore, type MirroredMedia } from './reelMedia.ts';
import type { CreatorProfile, IdeaGenerator, SeriesFormat, ViralReference, ViralSource } from './types.ts';

/** Eine Marke samt Kontodaten (brands ⨝ profiles); Ideen entstehen pro Marke (D-039). */
export type ProfileRow = {
  brand_id: string;
  user_id: string;
  display_name: string | null;
  niche: string | null;
  audience_description: string | null;
  audience_age_min: number | null;
  audience_age_max: number | null;
  audience_interests: string[];
  audience_pain_points: string[];
  tone: string | null;
  platforms: string[];
  language: string;
  onboarding_completed_at: string | null;
  style_notes?: string | null;
  /** Aktives Format der Nische, dessen nächster Part heute dran ist */
  format?: FormatRow | null;
};

export type FormatRow = { id: string; name: string; intro: string; style: string; parts: number; next_part: number };

export type IdeaInsert = {
  user_id: string;
  brand_id: string;
  source: 'daily' | 'custom';
  prompt?: string;
  idea_date: string;
  position: number | null;
  title: string;
  hook: string;
  script: string;
  shot_list: unknown;
  environment: string;
  caption: string;
  hashtags: string[];
  platforms: string[];
  best_time: string;
  generator: string;
  format_id?: string | null;
  format_part?: number | null;
};

export function refRow(
  userId: string,
  ideaId: string,
  ref: ViralReference,
  why: string | null,
  isSource: boolean,
  media?: MirroredMedia,
): ReferenceInsert {
  return {
    user_id: userId,
    idea_id: ideaId,
    url: ref.url,
    platform: ref.platform,
    creator_handle: ref.creatorHandle,
    why_it_works: why,
    is_source: isSource,
    title: ref.title ?? null,
    view_count: ref.views ?? null,
    like_count: ref.likes ?? null,
    comment_count: ref.comments ?? null,
    share_count: ref.shares ?? null,
    video_url: media?.videoUrl ?? null,
    thumbnail_url: media?.thumbnailUrl ?? null,
  };
}

export type ReferenceInsert = {
  user_id: string;
  idea_id: string;
  url: string;
  platform: string;
  creator_handle: string | null;
  why_it_works: string | null;
  is_source?: boolean;
  title?: string | null;
  view_count?: number | null;
  like_count?: number | null;
  comment_count?: number | null;
  share_count?: number | null;
  video_url?: string | null;
  thumbnail_url?: string | null;
};

/** Datenzugriff, den die Pipeline braucht (in der Edge Function per service_role umgesetzt). */
export interface IdeasRepository {
  hasIdeas(brandId: string, date: string): Promise<boolean>;
  insertIdeas(rows: IdeaInsert[]): Promise<{ id: string; position: number | null }[]>;
  insertReferences(rows: ReferenceInsert[]): Promise<void>;
  /** Format weiterschalten: nächster Part, nach dem letzten Part wieder von vorn */
  advanceFormat(formatId: string, nextPart: number): Promise<void>;
}

export function toCreatorProfile(row: ProfileRow): CreatorProfile | null {
  if (!row.onboarding_completed_at || !row.niche || !row.audience_description) return null;
  return {
    displayName: row.display_name,
    niche: row.niche,
    audienceDescription: row.audience_description,
    ageMin: row.audience_age_min,
    ageMax: row.audience_age_max,
    interests: row.audience_interests,
    painPoints: row.audience_pain_points,
    tone: row.tone,
    platforms: row.platforms,
    language: row.language === 'en' ? 'en' : 'de',
    styleNotes: row.style_notes ?? null,
  };
}

export type RunResult = { userId: string; status: 'created' | 'skipped' | 'incomplete_profile'; generator?: string };

/** Erzeugt die 3 Tagesideen einer Marke. Idempotent: existieren schon Ideen, passiert nichts. */
export async function generateForUser(
  deps: {
    repo: IdeasRepository;
    generator: IdeaGenerator;
    viral: ViralSource;
    log?: (msg: string) => void;
    /** Spiegelt Video + Vorschaubild der Vorlagen in den eigenen Speicher (D-049) */
    media?: MediaStore;
    fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  },
  row: ProfileRow,
  date: string,
): Promise<RunResult> {
  const profile = toCreatorProfile(row);
  if (!profile) return { userId: row.user_id, status: 'incomplete_profile' };
  if (await deps.repo.hasIdeas(row.brand_id, date)) return { userId: row.user_id, status: 'skipped' };

  const references = await deps.viral.findForNiche(profile.niche, profile.platforms, 3);
  const fmt = row.format;
  const format: SeriesFormat | undefined = fmt
    ? { name: fmt.name, intro: fmt.intro, style: fmt.style, part: fmt.next_part, parts: fmt.parts }
    : undefined;
  const { generator, ideas } = await generateWithFallback(
    deps.generator,
    { profile, date, references, format },
    (err) => deps.log?.(`Generator ${deps.generator.id} fehlgeschlagen für ${row.user_id}: ${String(err)}`),
  );

  const inserted = await deps.repo.insertIdeas(
    ideas.map((idea, i) => ({
      user_id: row.user_id,
      brand_id: row.brand_id,
      source: 'daily' as const,
      idea_date: date,
      position: i + 1,
      title: idea.title,
      hook: idea.hook,
      script: idea.script,
      shot_list: idea.shotList,
      environment: idea.environment,
      caption: idea.caption,
      hashtags: idea.hashtags,
      platforms: idea.platforms,
      best_time: idea.bestTime,
      generator,
      format_id: fmt && i === 0 ? fmt.id : null,
      format_part: fmt && i === 0 ? fmt.next_part : null,
    })),
  );
  if (fmt) await deps.repo.advanceFormat(fmt.id, fmt.next_part >= fmt.parts ? 1 : fmt.next_part + 1);

  const refRows: ReferenceInsert[] = [];
  // Echte virale Vorlagen (mit Kennzahlen): Idee i bekommt Vorlage i als Quell-Video (läuft auf der Kachel)
  const sourced = references.some((r) => r.views != null || r.transcript);
  for (const { id, position } of inserted) {
    const pos = (position ?? 1) - 1;
    const idea = ideas[pos];
    for (const [i, ref] of references.entries()) {
      const isSource = sourced ? i === pos : false;
      if (sourced && !isSource) continue;
      const media =
        isSource && deps.media && (ref.videoUrl || ref.thumbnailUrl)
          ? await mirrorReelMedia(ref, `${row.brand_id}/${date}-${pos + 1}`, deps.media, deps.fetchImpl)
          : undefined;
      refRows.push(refRow(row.user_id, id, ref, idea?.referenceNotes[i] || ref.notes, isSource, media));
    }
  }
  if (refRows.length) await deps.repo.insertReferences(refRows);
  return { userId: row.user_id, status: 'created', generator };
}

/** Eigene Idee: der Nutzer gibt ein Thema vor, gespeichert wird die stärkste von 3 Varianten. */
export async function generateCustomIdea(
  deps: { repo: IdeasRepository; generator: IdeaGenerator; viral: ViralSource; log?: (msg: string) => void },
  row: ProfileRow,
  date: string,
  topic: string,
): Promise<{ id: string; generator: string } | null> {
  const profile = toCreatorProfile(row);
  if (!profile) return null;
  const references = await deps.viral.findForNiche(profile.niche, profile.platforms, 3);
  const { generator, ideas } = await generateWithFallback(deps.generator, { profile, date, references, topic }, (err) =>
    deps.log?.(`Generator ${deps.generator.id} fehlgeschlagen (eigene Idee): ${String(err)}`),
  );
  const idea = ideas[0];
  if (!idea) return null;
  const [inserted] = await deps.repo.insertIdeas([
    {
      user_id: row.user_id,
      brand_id: row.brand_id,
      source: 'custom',
      prompt: topic,
      idea_date: date,
      position: null,
      title: idea.title,
      hook: idea.hook,
      script: idea.script,
      shot_list: idea.shotList,
      environment: idea.environment,
      caption: idea.caption,
      hashtags: idea.hashtags,
      platforms: idea.platforms,
      best_time: idea.bestTime,
      generator,
    },
  ]);
  if (!inserted) return null;
  if (references.length) {
    await deps.repo.insertReferences(
      references.map((ref, i) => ({
        user_id: row.user_id,
        idea_id: inserted.id,
        url: ref.url,
        platform: ref.platform,
        creator_handle: ref.creatorHandle,
        why_it_works: idea.referenceNotes[i] || ref.notes,
      })),
    );
  }
  return { id: inserted.id, generator };
}
