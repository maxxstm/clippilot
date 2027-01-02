import { withCampaignTags, type Campaign } from './campaign.ts';
import { generateWithFallback } from './factory.ts';
import { mirrorReelMedia, type MediaStore, type MirroredMedia } from './reelMedia.ts';
import type { VisualSource } from './nicheVisual.ts';
import { visualQueries } from './visualQueries.ts';
import type { CreatorProfile, IdeaGenerator, SeriesFormat, ViralReference, ViralSource, OwnVideos } from './types.ts';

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
  goal?: string | null;
  content_pillars?: string[];
  camera_style?: string | null;
  audience_groups?: string[];
  audience_region?: string | null;
  extra_notes?: string | null;
  /** Aktives Format der Nische, dessen nächster Part heute dran ist */
  format?: FormatRow | null;
  own_videos?: OwnVideos;
};

export type FormatRow = { id: string; name: string; intro: string; style: string; parts: number; next_part: number };

export type IdeaInsert = {
  user_id: string;
  brand_id: string;
  source: 'daily' | 'custom';
  prompt?: string;
  campaign_id?: string;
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
  visual_query?: string | null;
  cover_video_url?: string | null;
  cover_image_url?: string | null;
  cover_credit?: string | null;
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
  /** Beispiel-Ideen später durch echte ersetzen (D-080) */
  samples?: {
    /** Heutige Tagesideen, wenn alle vom Demo-Generator stammen und unberührt sind; sonst null */
    find(brandId: string, date: string): Promise<SampleIdea[] | null>;
    /** Überschreibt sie an Ort und Stelle, damit eine geöffnete Idee nicht verschwindet */
    replace(rows: (IdeaInsert & { id: string })[]): Promise<void>;
    /** Merkt vor, dass die KI ausgelastet war: der Server versucht es später noch einmal */
    markBusy(ids: string[]): Promise<void>;
  };
}

export type SampleIdea = { id: string; position: number | null; format_id: string | null; format_part: number | null };

export function toCreatorProfile(row: ProfileRow): CreatorProfile | null {
  if (!row.onboarding_completed_at || !row.niche) return null;
  if (!row.audience_description && !row.audience_groups?.length) return null;
  return {
    displayName: row.display_name,
    niche: row.niche,
    audienceDescription: row.audience_description ?? '',
    ageMin: row.audience_age_min,
    ageMax: row.audience_age_max,
    interests: row.audience_interests,
    painPoints: row.audience_pain_points,
    tone: row.tone,
    platforms: row.platforms,
    language: row.language === 'en' ? 'en' : 'de',
    styleNotes: row.style_notes ?? null,
    goal: (row.goal ?? null) as CreatorProfile['goal'],
    contentPillars: row.content_pillars ?? [],
    cameraStyle: (row.camera_style ?? null) as CreatorProfile['cameraStyle'],
    audienceGroups: row.audience_groups ?? [],
    audienceRegion: (row.audience_region ?? null) as CreatorProfile['audienceRegion'],
    extraNotes: row.extra_notes || null,
    ...row.own_videos,
  };
}

export type RunResult = {
  userId: string;
  status: 'created' | 'skipped' | 'busy' | 'incomplete_profile' | 'limit';
  generator?: string;
};

/** Erzeugt die 3 Tagesideen einer Marke. Idempotent: existieren schon Ideen, passiert nichts. */
export async function generateForUser(
  deps: {
    repo: IdeasRepository;
    generator: IdeaGenerator;
    viral: ViralSource;
    log?: (msg: string) => void;
    /** Spiegelt Video + Vorschaubild der Vorlagen in den eigenen Speicher (D-049) */
    media?: MediaStore;
    /** Vorlagen-Videos in den eigenen Speicher kopieren; ohne das nur Link und Player der Plattform (D-097) */
    copyReels?: boolean;
    /** Ersatz-Bild/-Video zur Nische, wenn kein Vorlagen-Video da ist (D-050) */
    visuals?: VisualSource;
    fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
    /** Unberührte Beispiel-Ideen ersetzen, falls die KI jetzt antwortet */
    replaceSamples?: boolean;
    /** Kontingent (D-089): bucht den Tag und sagt, wie viele Ideen es gibt; refund gibt ihn nach einem Fehler zurück */
    allowance?: { start(): Promise<number>; refund(): Promise<void> };
  },
  row: ProfileRow,
  date: string,
): Promise<RunResult> {
  const profile = toCreatorProfile(row);
  if (!profile) return { userId: row.user_id, status: 'incomplete_profile' };
  const samples = deps.replaceSamples ? await deps.repo.samples?.find(row.brand_id, date) : null;
  if (!samples && (await deps.repo.hasIdeas(row.brand_id, date))) return { userId: row.user_id, status: 'skipped' };
  const count = (await deps.allowance?.start()) ?? 3;
  if (count < 1) return { userId: row.user_id, status: 'limit' };
  try {
    return await createIdeas(deps, row, profile, date, samples ?? null, count);
  } catch (err) {
    // Beispiel-Ideen sind noch da, der Tag bleibt also gebucht
    if (!samples) await deps.allowance?.refund();
    throw err;
  }
}

async function createIdeas(
  deps: Parameters<typeof generateForUser>[0],
  row: ProfileRow,
  profile: CreatorProfile,
  date: string,
  samples: SampleIdea[] | null,
  count: number,
): Promise<RunResult> {
  const references = await deps.viral.findForNiche(profile.niche, profile.platforms, 3);
  // Die Beispiel-Idee hat den Part schon verbraucht: denselben noch einmal nehmen, sonst fehlt einer in der Serie
  const usedPart = samples?.find((s) => s.format_id && s.format_id === row.format?.id)?.format_part;
  const fmt = row.format && usedPart ? { ...row.format, next_part: usedPart } : row.format;
  const format: SeriesFormat | undefined = fmt
    ? { name: fmt.name, intro: fmt.intro, style: fmt.style, part: fmt.next_part, parts: fmt.parts }
    : undefined;
  const { generator, ideas: all } = await generateWithFallback(
    deps.generator,
    { profile, date, references, format },
    (err) => deps.log?.(`Generator ${deps.generator.id} fehlgeschlagen für ${row.user_id}: ${String(err)}`),
  );

  const ideas = all.slice(0, count);

  if (samples && generator.startsWith('demo')) {
    await deps.repo.samples?.markBusy(samples.map((s) => s.id));
    return { userId: row.user_id, status: 'busy', generator };
  }
  // Eigener Dateiname beim Ersetzen, sonst zeigt der Zwischenspeicher weiter das Bild der Beispiel-Idee
  const mediaKey = (pos: number) => `${row.brand_id}/${date}-${pos + 1}${samples ? '-ki' : ''}`;

  // Echte virale Vorlagen (mit Kennzahlen): Idee i bekommt Vorlage i als Quell-Video (läuft auf der Kachel)
  const sourced = references.some((r) => r.views != null || r.transcript);
  const sourceMedia: (MirroredMedia | undefined)[] = [];
  const covers: (Cover | null)[] = [];
  const used = new Set<string>();
  for (const [pos, idea] of ideas.entries()) {
    const ref = sourced ? references[pos] : undefined;
    const media = ref?.mirrored
      ? { videoUrl: ref.videoUrl ?? null, thumbnailUrl: ref.thumbnailUrl ?? null }
      : ref && deps.copyReels && deps.media && (ref.videoUrl || ref.thumbnailUrl)
        ? await mirrorReelMedia(ref, mediaKey(pos), deps.media, deps.fetchImpl)
        : undefined;
    sourceMedia.push(media);
    const hasMedia = !!(media?.videoUrl || media?.thumbnailUrl);
    covers.push(
      hasMedia
        ? null
        : await findCover(
            deps,
            visualQueries({ visualQuery: idea.visualQuery, niche: profile.niche, date, position: pos }),
            `${mediaKey(pos)}-cover`,
            used,
          ),
    );
  }

  const rows = ideas.map((idea, i) => ({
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
    visual_query: idea.visualQuery || null,
    cover_video_url: covers[i]?.videoUrl ?? null,
    cover_image_url: covers[i]?.imageUrl ?? null,
    cover_credit: covers[i]?.credit ?? null,
  }));
  let inserted: { id: string; position: number | null }[];
  if (samples) {
    // Bilder suchen dauert: hat inzwischen jemand mit einer Beispiel-Idee angefangen, bleibt alles, wie es ist
    if (!(await deps.repo.samples?.find(row.brand_id, date))) return { userId: row.user_id, status: 'skipped' };
    const withIds = rows.flatMap((r) => {
      const id = samples.find((s) => s.position === r.position)?.id;
      return id ? [{ ...r, id }] : [];
    });
    await deps.repo.samples?.replace(withIds);
    inserted = withIds;
  } else {
    inserted = await deps.repo.insertIdeas(rows);
  }
  if (fmt) await deps.repo.advanceFormat(fmt.id, fmt.next_part >= fmt.parts ? 1 : fmt.next_part + 1);

  const refRows: ReferenceInsert[] = [];
  for (const { id, position } of inserted) {
    const pos = (position ?? 1) - 1;
    const idea = ideas[pos];
    for (const [i, ref] of references.entries()) {
      const isSource = sourced ? i === pos : false;
      if (sourced && !isSource) continue;
      const media = isSource ? sourceMedia[pos] : undefined;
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
  /** Reel, aus dem die Idee entstehen soll (Trends-Seite, D-061) */
  source?: ViralReference,
  /** Bezahlte Kampagne (D-150) */
  campaign?: Campaign,
): Promise<{ id: string; generator: string } | null> {
  const profile = toCreatorProfile(row);
  if (!profile) return null;
  const references = source ? [source] : await deps.viral.findForNiche(profile.niche, profile.platforms, 3);
  const { generator, ideas } = await generateWithFallback(
    deps.generator,
    { profile, date, references, topic, campaign },
    (err) => deps.log?.(`Generator ${deps.generator.id} fehlgeschlagen (eigene Idee): ${String(err)}`),
  );
  const [first] = ideas;
  if (!first) return null;
  const idea = campaign ? withCampaignTags(first, campaign.tags) : first;
  const [inserted] = await deps.repo.insertIdeas([
    {
      user_id: row.user_id,
      brand_id: row.brand_id,
      source: 'custom',
      prompt: topic,
      ...(campaign ? { campaign_id: campaign.id } : {}),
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
      references.map((ref, i) =>
        refRow(
          row.user_id,
          inserted.id,
          ref,
          idea.referenceNotes[i] || ref.notes,
          !!source,
          ref.mirrored ? { videoUrl: ref.videoUrl ?? null, thumbnailUrl: ref.thumbnailUrl ?? null } : undefined,
        ),
      ),
    );
  }
  return { id: inserted.id, generator };
}

export type Cover = { videoUrl: string | null; imageUrl: string | null; credit: string };

/** So viele Treffer pro Suchbegriff werden versucht, falls sich eine Datei nicht laden lässt. */
const COVER_TRIES = 3;

const httpsOnly = (url: string | null) => (url?.startsWith('https://') ? url : null);

/**
 * Sucht ein Ersatz-Bild/-Video zur Idee und spiegelt es in den eigenen Speicher (D-050). `used` verhindert,
 * dass mehrere Karten dasselbe Motiv zeigen. Fehler → null.
 */
export async function findCover(
  deps: {
    visuals?: VisualSource;
    media?: MediaStore;
    fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
    log?: (msg: string) => void;
  },
  queries: string[],
  key: string,
  used: Set<string> = new Set(),
): Promise<Cover | null> {
  if (!deps.visuals) return null;
  try {
    for (const query of queries) {
      const hits = (await deps.visuals.find(query)).filter((h) => !used.has(h.videoUrl ?? h.imageUrl ?? ''));
      for (const hit of hits.slice(0, COVER_TRIES)) {
        used.add(hit.videoUrl ?? hit.imageUrl ?? '');
        if (!deps.media) return { videoUrl: hit.videoUrl, imageUrl: hit.imageUrl, credit: hit.credit };
        const copy = await mirrorReelMedia(
          {
            url: key,
            platform: 'instagram',
            creatorHandle: null,
            notes: null,
            videoUrl: hit.videoUrl,
            thumbnailUrl: hit.imageUrl,
          },
          key,
          deps.media,
          deps.fetchImpl,
          undefined,
          true,
        );
        // Die Datenbank nimmt nur https; eine andere Adresse (lokaler Stack) ließe sonst alle Ideen scheitern
        const videoUrl = httpsOnly(copy.videoUrl);
        const imageUrl = httpsOnly(copy.thumbnailUrl);
        if (videoUrl || imageUrl) return { videoUrl, imageUrl, credit: hit.credit };
      }
    }
  } catch (err) {
    deps.log?.(`Ersatz-Bild fehlgeschlagen: ${String(err)}`);
  }
  return null;
}

/** Ideen ohne Bild nachträglich ausstatten (z. B. Demo-Nische, ältere Ideen). */
export async function fillMissingCovers(
  deps: Parameters<typeof findCover>[0] & { setCover(id: string, cover: Cover): Promise<void> },
  ideas: { id: string; brand_id: string; idea_date: string; position: number | null; visual_query: string | null }[],
  niche: string,
): Promise<number> {
  let filled = 0;
  const used = new Set<string>();
  for (const [i, idea] of ideas.entries()) {
    const key = `${idea.brand_id}/${idea.idea_date}-${idea.position ?? `c-${idea.id.slice(0, 8)}`}-cover`;
    const queries = visualQueries({
      visualQuery: idea.visual_query,
      niche,
      date: idea.idea_date,
      position: idea.position ? idea.position - 1 : i,
    });
    const cover = await findCover(deps, queries, key, used);
    if (!cover) continue;
    await deps.setCover(idea.id, cover);
    filled++;
  }
  return filled;
}
