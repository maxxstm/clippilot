import { createElement } from 'react';
import { Platform, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** Videovorschau im 9:16-Format (Web: natives <video>, spielt inline auf iOS). */
export function VideoPreview({ src, label }: { src: string; label: string }) {
  const { colors, radius } = useTheme();
  if (Platform.OS !== 'web') return null;
  return (
    <View style={{ alignItems: 'center' }}>
      {createElement('video', {
        src,
        controls: true,
        playsInline: true,
        preload: 'metadata',
        'aria-label': label,
        style: {
          width: '100%',
          maxWidth: 360,
          aspectRatio: '9 / 16',
          background: '#000',
          borderRadius: radius.lg,
          border: `1px solid ${colors.border}`,
        },
      })}
    </View>
  );
}
