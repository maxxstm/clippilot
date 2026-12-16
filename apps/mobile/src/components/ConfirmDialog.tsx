import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Button } from './Button';

/** Einfache Sicherheitsabfrage (funktioniert auch im Web, anders als Alert). */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel,
  loading,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={cancelLabel}>
        <Pressable
          role="alertdialog"
          aria-modal
          accessibilityLabel={title}
          onPress={() => undefined}
          style={[
            styles.box,
            { backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderRadius: radius.lg },
          ]}
        >
          <AppText variant="heading">{title}</AppText>
          {body ? <AppText variant="muted">{body}</AppText> : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button variant="secondary" label={cancelLabel} onPress={onCancel} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label={confirmLabel} onPress={onConfirm} loading={loading} />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  box: { borderWidth: 1, padding: 20, gap: 12, maxWidth: 420, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', gap: 12, marginTop: 4 },
});
