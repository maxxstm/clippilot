import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { invokeFunction } from '@/lib/functions';

export type CaptionPlatform = 'instagram' | 'tiktok' | 'youtube' | 'snapchat';
export type Captions = Partial<Record<CaptionPlatform, string>>;

/** Caption je Plattform (D-085): die KI schlägt vor, der Nutzer ändert, gepostet wird genau dieser Text. */
export function useAdaptedCaptions() {
  const [captions, setCaptions] = useState<Captions>({});
  const adapt = useMutation({
    mutationFn: (input: { caption: string; platforms: CaptionPlatform[]; language: 'de' | 'en' }) =>
      invokeFunction<{ captions: Captions }>('post-assistant', { action: 'captions', ...input }),
    onSuccess: (data) => setCaptions(data.captions),
  });
  return {
    captions,
    adapt,
    change: (platform: CaptionPlatform, text: string) => setCaptions((c) => ({ ...c, [platform]: text })),
    reset: () => setCaptions({}),
  };
}

/** Passende Meldung zu einem Fehler des Helfers */
export const assistantError = (code: string | undefined) =>
  code === 'limit_reached' ? 'limit' : code === 'no_ai' ? 'noAi' : code === 'ai_busy' ? 'busy' : 'failed';
