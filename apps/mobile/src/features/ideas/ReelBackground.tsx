import { Image, StyleSheet } from 'react-native';

// TODO(phase-9): native App spielt das Video per expo-video ab (D-049); bis dahin Vorschaubild.
export function ReelBackground({
  poster,
}: {
  video: string | null;
  poster: string | null;
  embed?: string | null;
  frame?: { width: number; height: number };
}) {
  if (!poster) return null;
  return (
    <Image
      source={{ uri: poster }}
      style={StyleSheet.absoluteFill}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
    />
  );
}
