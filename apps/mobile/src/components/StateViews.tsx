import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Button } from './Button';

export function LoadingState({ label }: { label?: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const text = label ?? t('common.loading');
  return (
    <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel={text}>
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText variant="muted">{text}</AppText>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={styles.center} role="alert">
      <Ionicons name="alert-circle-outline" size={40} color={colors.danger} accessibilityElementsHidden />
      <AppText variant="heading" style={styles.text}>
        {t('common.errorTitle')}
      </AppText>
      <AppText variant="muted" style={styles.text}>
        {message ?? t('common.errorGeneric')}
      </AppText>
      {onRetry ? <Button label={t('common.retry')} onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={48} color={colors.textMuted} accessibilityElementsHidden />
      <AppText variant="heading" style={styles.text}>
        {title}
      </AppText>
      <AppText variant="muted" style={styles.text}>
        {body}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  text: { textAlign: 'center' },
});
