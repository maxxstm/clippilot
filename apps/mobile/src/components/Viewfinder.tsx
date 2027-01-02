import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Sucherrahmen: vier offene Ecken. Das Erkennungszeichen von Max Media AI, genutzt im Logo, in leeren Zuständen
 * und auf den Ideenkarten.
 */
export function Viewfinder({
  children,
  color,
  size = 22,
  stroke = 3,
  round = 9,
  style,
}: {
  children?: ReactNode;
  color: string;
  size?: number;
  stroke?: number;
  round?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const corner = { width: size, height: size, borderColor: color };
  return (
    <View style={style}>
      <View aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View
          style={[
            styles.corner,
            corner,
            { top: 0, left: 0, borderTopWidth: stroke, borderLeftWidth: stroke, borderTopLeftRadius: round },
          ]}
        />
        <View
          style={[
            styles.corner,
            corner,
            { top: 0, right: 0, borderTopWidth: stroke, borderRightWidth: stroke, borderTopRightRadius: round },
          ]}
        />
        <View
          style={[
            styles.corner,
            corner,
            { bottom: 0, left: 0, borderBottomWidth: stroke, borderLeftWidth: stroke, borderBottomLeftRadius: round },
          ]}
        />
        <View
          style={[
            styles.corner,
            corner,
            {
              bottom: 0,
              right: 0,
              borderBottomWidth: stroke,
              borderRightWidth: stroke,
              borderBottomRightRadius: round,
            },
          ]}
        />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ corner: { position: 'absolute' } });
