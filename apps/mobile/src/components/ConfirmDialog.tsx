import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { glass, paper } from '@/theme/colors';
import { web } from '@/theme/tokens';
import { Paper } from '@/theme/Paper';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Button } from './Button';

/** Sicherheitsabfrage in der Mitte. */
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
  const { radius } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { backgroundColor: glass.backdrop }, web({ backdropFilter: 'blur(6px)' })]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} aria-hidden tabIndex={-1} />
        <Paper>
          <View
            role="alertdialog"
            aria-modal
            accessibilityLabel={title}
            style={[styles.box, { backgroundColor: paper.surface, borderRadius: radius.xl }]}
          >
            <View style={styles.text}>
              <AppText variant="heading">{title}</AppText>
              {body ? <AppText variant="muted">{body}</AppText> : null}
            </View>
            <View style={styles.actions}>
              <Button label={confirmLabel} onPress={onConfirm} loading={loading} />
              <Button variant="ghost" label={cancelLabel} onPress={onCancel} />
            </View>
          </View>
        </Paper>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  box: { padding: 24, paddingBottom: 14, gap: 22, maxWidth: 400, width: '100%', alignSelf: 'center' },
  text: { gap: 8 },
  actions: { gap: 4 },
});
