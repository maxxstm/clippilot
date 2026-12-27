import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { glass } from '@/theme/colors';
import { web } from '@/theme/tokens';

/** Milchglas für Ebenen, die über Inhalt schweben: Navigation, Fußleisten, Marken auf Bildern. Sonst nirgends. */
export function Glass({
  children,
  onImage,
  style,
}: {
  children?: ReactNode;
  onImage?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.glass,
        { backgroundColor: onImage ? glass.onImage : glass.fill, borderColor: glass.edge },
        web({ backdropFilter: glass.blur, WebkitBackdropFilter: glass.blur }),
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ glass: { borderWidth: StyleSheet.hairlineWidth } });
