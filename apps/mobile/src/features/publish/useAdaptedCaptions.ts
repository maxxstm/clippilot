import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { invokeFunction } from '@/lib/functions';

export type CaptionPlatform = 'instagram' | 'tiktok' | 'youtube' | 'snapchat';
export type Captions = Partial<Record<CaptionPlatform, string>>;

/** Caption je Plattform (D-085): die KI schlägt vor, der Nutzer ändert, gepostet wird genau dieser Text. */
export function useAdaptedCaptions(initial: Captions = {}) {
  // Captions der eigenen Fassungen (D-146) gelten, bis hier etwas geändert wird
  const [changed, setChanged] = useState<Captions | null>(null);
  const captions = changed ?? initial;
  const adapt = useMutation({
    mutationFn: (input: { caption: string; platforms: CaptionPlatform[]; language: 'de' | 'en' }) =>
      invokeFunction<{ captions: Captions }>('post-assistant', { action: 'captions', ...input }),
    onSuccess: (data) => setChanged(data.captions),
  });
  return {
    captions,
    adapt,
    change: (platform: CaptionPlatform, text: string) => setChanged((c) => ({ ...(c ?? initial), [platform]: text })),
    reset: () => setChanged({}),
  };
}

/** Passende Meldung zu einem Fehler des Helfers */
export const assistantError = (code: string | undefined) =>
  code === 'limit_reached' ? 'limit' : code === 'no_ai' ? 'noAi' : code === 'ai_busy' ? 'busy' : 'failed';
