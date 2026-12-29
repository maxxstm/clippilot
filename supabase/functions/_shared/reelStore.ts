import type { SupabaseClient } from '@supabase/supabase-js';

import type { MediaStore } from './ideas/reelMedia.ts';

const REEL_MEDIA_DAYS = 14;

/** Kopien der Vorlagen-Videos im öffentlichen Bucket `reel-media` (D-049). */
export function reelStore(admin: SupabaseClient): MediaStore {
  return {
    async save(path, bytes, contentType) {
      const bucket = admin.storage.from('reel-media');
      const { error } = await bucket.upload(path, bytes, { contentType, upsert: true });
      if (error) throw error;
      return bucket.getPublicUrl(path).data.publicUrl;
    },
  };
}

/**
 * Löscht Kopien, die älter als 14 Tage sind. Sind Kopien aus (D-097), fallen alle Kopien fremder Reels samt ihren
 * Verweisen weg; lizenzierte Ersatzbilder (`-cover`) bleiben. Fehler halten die Ideen nicht auf.
 */
export async function pruneReelMedia(
  admin: SupabaseClient,
  brandId: string,
  today: string,
  /** Kopien fremder Reels sind eingeschaltet (REEL_LOOPS=on) */
  copies = false,
): Promise<string> {
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - REEL_MEDIA_DAYS);
  const keep = cutoff.toISOString().slice(0, 10);
  try {
    const bucket = admin.storage.from('reel-media');
    const { data } = await bucket.list(brandId, { limit: 1000 });
    const old = (data ?? [])
      .filter((f) => f.name.slice(0, 10) < keep || (!copies && !f.name.includes('-cover')))
      .map((f) => `${brandId}/${f.name}`);
    if (!copies) await forgetCopies(admin, brandId);
    if (old.length) await bucket.remove(old);
  } catch (err) {
    console.warn('Aufräumen reel-media fehlgeschlagen', err);
  }
  return keep;
}

/** Verweise auf die Kopien leeren, damit die App den Player der Plattform zeigt statt einer toten Adresse. */
async function forgetCopies(admin: SupabaseClient, brandId: string): Promise<void> {
  for (const table of ['idea_references', 'trend_reels'])
    for (const column of ['video_url', 'thumbnail_url']) {
      const { error } = await admin
        .from(table)
        .update({ [column]: null })
        .like(column, `%/reel-media/${brandId}/%`);
      if (error) throw error;
    }
}
