import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useActiveBrand } from '@/features/profile/brands';
import { useTheme } from '@/theme/useTheme';

import { useToggleDemo } from './api';

/** DEMO-Schalter im Heute-Tab (Max, 2026-12-16: nur für ihn und die Entwicklung). */
export function DemoToggle() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { brand } = useActiveBrand();
  const toggle = useToggleDemo();
  const [asking, setAsking] = useState(false);
  const on = brand?.is_demo === true;

  return (
    <>
      <Pressable
        testID="demo-toggle"
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel={t('demo.label')}
        onPress={() => setAsking(true)}
        style={[
          styles.pill,
          {
            borderColor: on ? colors.accentPink : colors.border,
            backgroundColor: on ? 'rgba(244,114,182,0.18)' : colors.surface,
          },
        ]}
      >
        <AppText variant="label" style={{ color: on ? colors.accentPink : colors.textMuted, letterSpacing: 1 }}>
          {on ? t('demo.on') : t('demo.off')}
        </AppText>
      </Pressable>
      <ConfirmDialog
        visible={asking}
        title={t('demo.confirmTitle')}
        body={on ? t('demo.confirmOff') : t('demo.confirmOn')}
        confirmLabel={on ? t('demo.turnOff') : t('demo.turnOn')}
        cancelLabel={t('common.cancel')}
        loading={toggle.isPending}
        onCancel={() => setAsking(false)}
        onConfirm={() => toggle.mutate(!on, { onSettled: () => setAsking(false) })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pill: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center' },
});
