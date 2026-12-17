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

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void; testID?: string };
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.border,
            boxShadow: `0 0 40px ${colors.primary}33`,
          },
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        <Ionicons name={icon} size={34} color={colors.primary} />
      </View>
      <AppText variant="heading" style={styles.text}>
        {title}
      </AppText>
      <AppText variant="muted" style={[styles.text, styles.body]}>
        {body}
      </AppText>
      {action ? <Button label={action.label} onPress={action.onPress} testID={action.testID} /> : null}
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
  body: { maxWidth: 320, marginBottom: 4 },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});
