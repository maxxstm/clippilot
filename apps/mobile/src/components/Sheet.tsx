import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { glass } from '@/theme/colors';
import { layout, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { IconButton } from './Button';

/** Fläche von unten für eine kurze Eingabe, ohne die Seite zu verlassen. */
export function Sheet({
  title,
  subtitle,
  closeLabel,
  onClose,
  children,
  footer,
  testID,
}: {
  title: string;
  subtitle?: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  testID?: string;
}) {
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: glass.backdrop }, web({ backdropFilter: 'blur(6px)' })]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} aria-hidden tabIndex={-1} />
        <View
          testID={testID}
          role="dialog"
          aria-modal
          accessibilityLabel={title}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={styles.head}>
            <View style={styles.text}>
              <AppText variant="heading">{title}</AppText>
              {subtitle ? (
                <AppText variant="muted" numberOfLines={2}>
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <IconButton icon="close" label={closeLabel} onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body} style={styles.scroll}>
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: layout.column, maxHeight: '92%', alignSelf: 'center', paddingTop: 20 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  text: { flex: 1, gap: 4 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 20, paddingHorizontal: 20, paddingBottom: 12 },
  footer: { gap: 4, paddingHorizontal: 20, paddingTop: 12 },
});
