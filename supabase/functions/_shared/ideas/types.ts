import type { Campaign } from './campaign.ts';
import { z } from 'zod';

export const PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook', 'linkedin', 'x'] as const;
export const REFERENCE_PLATFORMS = ['instagram', 'tiktok', 'youtube', 'snapchat'] as const;
export type ReferencePlatform = (typeof REFERENCE_PLATFORMS)[number];

/** Profil-Ausschnitt, den ein IdeaGenerator bekommt. */
export type CreatorProfile = {
  displayName: string | null;
  niche: string;
  audienceDescription: string;
  ageMin: number | null;
  ageMax: number | null;
  interests: string[];
  painPoints: string[];
  tone: string | null;
  platforms: string[];
  language: 'de' | 'en';
  /** Angaben aus dem geführten Setup (D-054) */
  goal?: 'followers' | 'customers' | 'sales' | 'authority' | null;
  contentPillars?: string[];
  cameraStyle?: 'face' | 'faceless' | 'both' | null;
  audienceGroups?: string[];
  audienceRegion?: 'dach' | 'international' | 'both' | null;
  extraNotes?: string | null;
  /** Die stärksten und schwächsten eigenen Videos der verbundenen Konten (D-096) */
  ownBest?: OwnVideo[];
  ownWeak?: OwnVideo[];
  /** Stil aus der Konto-Analyse (optional) */
  styleNotes?: string | null;
};

export type OwnVideo = {
  title: string;
  views: number;
  /** Womit das Video auffiel */
  strength: 'saves' | 'shares' | 'comments' | null;
  /** Hook der Idee, aus der es entstanden ist (nur bei Videos aus ClipPilot) */
  hook: string | null;
};
export type OwnVideos = { ownBest: OwnVideo[]; ownWeak: OwnVideo[] };

/** Wiederkehrendes Format einer Nische (gleicher Einstieg, Stil, mehrere Parts). */
export type SeriesFormat = {
  name: string;
  intro: string;
  style: string;
  part: number;
  parts: number;
};

export type ViralReference = {
  url: string;
  platform: ReferencePlatform;
  creatorHandle: string | null;
  notes: string | null;
  /** Kennzahlen echter viraler Videos (z. B. über Apify, D-048); fehlen bei kuratierten Links */
  title?: string | null;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  /** Gesprochener Text des Videos, Grundlage für Skript und Schnitt */
  transcript?: string | null;
  /** Direkte Medien-Links (Instagram-CDN, laufen ab) – werden vor dem Speichern gespiegelt (D-049) */
  videoUrl?: string | null;
  thumbnailUrl?: string | null;
  /** true = videoUrl/thumbnailUrl liegen schon im eigenen Speicher (Trend-Suche, D-061) */
  mirrored?: boolean;
  hashtags?: string[];
  /** Verwendeter Song, falls kein Originalton */
  sound?: string | null;
  durationSeconds?: number | null;
  postedAt?: string | null;
};

/** Strukturierte Ausgabe pro Idee – jede Implementierung muss genau das liefern (Zod-geprüft). */
export const shotSchema = z.object({
  shot: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  durationSeconds: z.number().int().min(1).max(60).nullable(),
});

export const ideaSchema = z.object({
  title: z.string().min(3).max(200),
  hook: z.string().min(3).max(300),
  script: z.string().min(20).max(4000),
  shotList: z.array(shotSchema).min(2).max(12),
  environment: z.string().min(3).max(600),
  caption: z.string().min(3).max(2200),
  hashtags: z
    .array(z.string().regex(/^#?[\p{L}\p{N}_]{1,60}$/u))
    .min(3)
    .max(15)
    // Höchstens 5: mehr erlauben Instagram und TikTok nicht (D-088)
    .transform((tags) => [...new Set(tags.map((t) => (t.startsWith('#') ? t : `#${t}`)))].slice(0, 5)),
  platforms: z.array(z.enum(PLATFORMS)).min(1).max(7),
  bestTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  referenceNotes: z.array(z.string().max(500)).max(3),
  /** 2–4 englische Stichwörter für ein passendes Stock-Bild/-Video (Kachel-Hintergrund ohne Vorlagen-Video, D-050) */
  visualQuery: z.string().max(80).default(''),
});

export const ideaBatchSchema = z.object({ ideas: z.array(ideaSchema).length(3) });

export type GeneratedIdea = z.output<typeof ideaSchema>;

export interface IdeaGenerator {
  /** Kennung, landet in daily_ideas.generator */
  readonly id: string;
  generate(input: {
    profile: CreatorProfile;
    date: string;
    references: ViralReference[];
    /** Eigenes Thema des Nutzers ("Eigene Idee"); ohne = Tagesideen */
    topic?: string;
    /** Bezahlte Kampagne, für die das Video entsteht (D-150) */
    campaign?: Campaign;
    /** Idee 1 wird der nächste Part dieses Formats (Plan: 1 von 3 Tagesideen) */
    format?: SeriesFormat;
  }): Promise<GeneratedIdea[]>;
}

export interface ViralSource {
  /** 1–3 passende Beispiel-Links für eine Nische (beste Treffer zuerst). */
  findForNiche(niche: string, platforms: string[], limit: number): Promise<ViralReference[]>;
}
