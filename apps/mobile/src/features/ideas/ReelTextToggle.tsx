import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Oben rechts auf Heute: Text zum Reel ein- oder ausblenden. */
export function ReelTextToggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <Pressable
      testID="reel-text-toggle"
      accessibilityRole="switch"
      aria-checked={on}
      accessibilityLabel={t('today.reelText')}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.pill,
        transition,
        {
          borderRadius: radius.pill,
          borderColor: on ? colors.primary : colors.borderStrong,
          backgroundColor: on ? colors.primaryMuted : colors.surface,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <Icon name={on ? 'eye-outline' : 'eye-off-outline'} size={18} tone={on ? 'text' : 'textMuted'} />
      <AppText variant="caption" tone={on ? 'text' : 'textMuted'}>
        {t(on ? 'today.reelTextOn' : 'today.reelTextOff')}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 15,
  },
});
