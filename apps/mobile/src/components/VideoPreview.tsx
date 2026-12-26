import { createElement } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** Videovorschau im 9:16-Format (Web: natives <video>, spielt inline auf iOS). */
export function VideoPreview({ src, label }: { src: string; label: string }) {
  const { radius } = useTheme();
  if (Platform.OS !== 'web') return null;
  return (
    <View style={styles.wrap}>
      {createElement('video', {
        src,
        controls: true,
        playsInline: true,
        preload: 'metadata',
        'aria-label': label,
        style: {
          // Höchstens gut die halbe Bildschirmhöhe, damit die nächsten Schritte sichtbar bleiben
          height: 'min(56vh, 520px)',
          maxWidth: '100%',
          aspectRatio: '9 / 16',
          background: '#000',
          borderRadius: radius.lg,
          boxShadow: '0 24px 48px -20px rgba(0, 0, 0, 0.8)',
        },
      })}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignItems: 'center' } });
