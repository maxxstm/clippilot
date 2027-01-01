import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** Videovorschau im 9:16-Format (iPhone). */
export function VideoPreview({ src, label }: { src: string; label: string }) {
  const { radius } = useTheme();
  const { height } = useWindowDimensions();
  const player = useVideoPlayer(src);
  return (
    <View style={styles.wrap}>
      <VideoView
        player={player}
        accessibilityLabel={label}
        contentFit="contain"
        style={{
          height: Math.min(height * 0.56, 520),
          aspectRatio: 9 / 16,
          backgroundColor: '#000',
          borderRadius: radius.lg,
          overflow: 'hidden',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignItems: 'center' } });
