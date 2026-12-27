import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { paper, type Palette } from '@/theme/colors';
import { Paper } from '@/theme/Paper';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Viewfinder } from './Viewfinder';

/** Ganzseitiges Warten ohne bekannte Form. Für Listen und Karten gibt es Skeletons. */
export function LoadingState({ label }: { label?: string }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const text = label ?? t('common.loading');
  return (
    <View
      style={[styles.center, { backgroundColor: colors.background }]}
      accessibilityRole="progressbar"
      accessibilityLabel={text}
    >
      <ActivityIndicator size="large" color={colors.primary} />
      <AppText variant="muted">{text}</AppText>
    </View>
  );
}

/** Symbol im Sucherrahmen: gemeinsames Bild für leere, fertige und fehlerhafte Zustände. */
export function StateIcon({ name, tone = 'highlight' }: { name: IconName; tone?: keyof Palette }) {
  const { colors } = useTheme();
  return (
    <Viewfinder color={colors[tone]} size={18} stroke={2.5} round={9} style={styles.icon}>
      <Icon name={name} size={32} tone={tone} />
    </Viewfinder>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.center} role="alert">
      <StateIcon name="alert" tone="danger" />
      <View style={styles.text}>
        <AppText variant="heading" center>
          {t('common.errorTitle')}
        </AppText>
        <AppText variant="muted" center>
          {message ?? t('common.errorGeneric')}
        </AppText>
      </View>
      {onRetry ? <Button label={t('common.retry')} icon="refresh" onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

/** Noch nichts da: weiße Karte mit einem Satz und der nächsten Handlung. */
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
  const { radius } = useTheme();
  return (
    <View style={styles.center}>
      <Paper>
        <View style={[styles.card, { backgroundColor: paper.surface, borderRadius: radius.xl }]}>
          <StateIcon name={icon} />
          <View style={styles.text}>
            <AppText variant="heading" center>
              {title}
            </AppText>
            <AppText variant="muted" center>
              {body}
            </AppText>
          </View>
          {action ? <Button label={action.label} onPress={action.onPress} testID={action.testID} /> : null}
        </View>
      </Paper>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingVertical: 40 },
  card: { width: '100%', alignItems: 'center', gap: 22, paddingHorizontal: 24, paddingVertical: 36 },
  text: { gap: 6, maxWidth: 300 },
  icon: { width: 78, height: 104, alignItems: 'center', justifyContent: 'center' },
});
