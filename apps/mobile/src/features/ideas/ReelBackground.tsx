import { Image, StyleSheet } from 'react-native';

// TODO(phase-9): native App spielt den Hintergrund per expo-video ab (D-049); bis dahin Vorschaubild.
export function ReelBackground({
  poster,
  whole = false,
}: {
  video: string | null;
  poster: string | null;
  embed?: string | null;
  frame?: { width: number; height: number };
  whole?: boolean;
  shown?: boolean;
  sound?: boolean;
  onBlocked?: (blocked: boolean) => void;
  tappable?: boolean;
  playing?: boolean;
}) {
  if (!poster) return null;
  return (
    <Image
      source={{ uri: poster }}
      style={StyleSheet.absoluteFill}
      resizeMode={whole ? 'contain' : 'cover'}
      accessibilityIgnoresInvertColors
    />
  );
}
