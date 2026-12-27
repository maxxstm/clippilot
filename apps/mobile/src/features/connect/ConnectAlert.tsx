import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { alertGlass, glass } from '@/theme/colors';
import { layout, touch, transition, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Dringender Hinweis, solange kein Konto verbunden ist (D-081). Schwebt über der Navigation der Hauptseiten. */
export function ConnectAlert({
  onOpen,
  onClose,
  onHeight,
}: {
  onOpen: () => void;
  onClose: () => void;
  onHeight: (height: number) => void;
}) {
  const { t } = useTranslation();
  const { radius } = useTheme();
  return (
    <View
      testID="connect-alert"
      onLayout={(e) => onHeight(e.nativeEvent.layout.height)}
      style={[
        styles.box,
        { borderRadius: radius.lg, backgroundColor: alertGlass.fill, borderColor: alertGlass.edge },
        web({ backdropFilter: glass.blur, WebkitBackdropFilter: glass.blur }),
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('connect.alert.title')}. ${t('connect.alert.body')}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.main, transition, pressed && { opacity: 0.75 }]}
      >
        <Icon name="alert-circle" size={28} tone="onPrimary" />
        <View style={styles.text}>
          <AppText variant="label" tone="onPrimary">
            {t('connect.alert.title')}
          </AppText>
          <AppText variant="caption" tone="onPrimary">
            {t('connect.alert.body')}
          </AppText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('connect.alert.close')}
        onPress={onClose}
        style={({ pressed }) => [styles.close, transition, pressed && { opacity: 0.6 }]}
      >
        <Icon name="close" size={20} tone="onPrimary" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    maxWidth: layout.column,
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 16px 40px -8px rgba(0, 0, 0, 0.6)',
  },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingLeft: 16,
    paddingRight: touch,
    paddingVertical: 12,
  },
  text: { flex: 1, gap: 2 },
  close: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: touch,
    height: touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
