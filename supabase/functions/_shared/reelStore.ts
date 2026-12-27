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

/** Löscht Kopien, die älter als 14 Tage sind. Fehler halten die Ideen nicht auf. */
export async function pruneReelMedia(admin: SupabaseClient, brandId: string, today: string): Promise<string> {
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - REEL_MEDIA_DAYS);
  const keep = cutoff.toISOString().slice(0, 10);
  try {
    const bucket = admin.storage.from('reel-media');
    const { data } = await bucket.list(brandId, { limit: 1000 });
    const old = (data ?? []).filter((f) => f.name.slice(0, 10) < keep).map((f) => `${brandId}/${f.name}`);
    if (old.length) await bucket.remove(old);
  } catch (err) {
    console.warn('Aufräumen reel-media fehlgeschlagen', err);
  }
  return keep;
}
