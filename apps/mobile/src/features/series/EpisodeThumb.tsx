import { createElement } from 'react';
import { Platform, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { useVideoUrl } from './api';

/** Standbild aus dem Video einer Folge, ohne eigenes Vorschaubild */
export function EpisodeThumb({ path }: { path: string | null | undefined }) {
  const { colors, radius } = useTheme();
  const url = useVideoUrl(path);
  return (
    <View
      aria-hidden
      style={{
        width: 112,
        aspectRatio: 9 / 16,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: colors.surfaceRaised,
      }}
    >
      {url.data && Platform.OS === 'web'
        ? createElement('video', {
            src: `${url.data}#t=4`,
            muted: true,
            playsInline: true,
            preload: 'metadata',
            tabIndex: -1,
            style: { width: '100%', height: '100%', objectFit: 'cover' },
          })
        : null}
    </View>
  );
}
