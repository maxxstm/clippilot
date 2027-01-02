import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

import { judge, MIN_VIEWS, type HookTest, type Side } from './hookTest';

/** Ergebnis in einem Satz, auch für die Liste in den Insights. */
export function useTestResult() {
  const { t, i18n } = useTranslation();
  return (test: HookTest) => {
    const verdict = judge(test);
    if (verdict.state === 'running')
      return t('insights.test.running', {
        when: new Date(verdict.until).toLocaleString(i18n.language, {
          weekday: 'long',
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    if (verdict.state === 'winner') return t('insights.test.winner', { name: verdict.winner.name });
    return t(`insights.test.${verdict.state}`, { min: MIN_VIEWS });
  };
}

/** Beide Einstiege eines Hook-Tests nebeneinander (D-148). */
export function HookTestCard({ test }: { test: HookTest }) {
  const { t } = useTranslation();
  const result = useTestResult();
  const verdict = judge(test);
  const winner = verdict.state === 'winner' ? verdict.winner : null;
  const link = winner ? (winner.video?.permalink ?? winner.post.permalink) : null;
  return (
    <Card testID="hook-test">
      <AppText variant="heading">{t('insights.test.title')}</AppText>
      <View style={styles.text}>
        <AppText variant="label" testID="hook-test-result">
          {result(test)}
        </AppText>
        {verdict.state === 'winner' ? (
          <AppText variant="muted">
            {t(verdict.by === 'skip' ? 'insights.test.bySkip' : 'insights.test.byWatch')}
          </AppText>
        ) : null}
      </View>
      <View style={styles.sides}>
        {[test.a, test.b].map((side) => (
          <Column key={side.name} side={side} won={winner?.name === side.name} />
        ))}
      </View>
      {winner && link ? (
        <View style={styles.text}>
          <Button external label={t('insights.test.share')} onPress={() => void Linking.openURL(link)} />
          <AppText variant="caption">{t('insights.test.shareHint')}</AppText>
        </View>
      ) : null}
    </Card>
  );
}

function Column({ side, won }: { side: Side; won: boolean }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { video, post } = side;
  const number = (n: number | null | undefined, digits = 0) =>
    n == null ? null : n.toLocaleString(i18n.language, { maximumFractionDigits: digits });
  const skip = number(video?.skip_rate);
  const watch = number(video?.avg_watch_ms == null ? null : video.avg_watch_ms / 1000, 1);
  const rows = [
    ['skip', skip && `${skip} %`],
    ['watch', watch && t('insights.seconds', { value: watch })],
    ['views', number(video?.views)],
  ] as const;
  return (
    <View
      testID={`hook-test-${side.name}`}
      style={[
        styles.side,
        {
          backgroundColor: colors.surfaceRaised,
          borderRadius: radius.md,
          borderColor: won ? colors.success : 'transparent',
        },
      ]}
    >
      <View style={styles.name}>
        <AppText variant="caption">{t(side.name === 'A' ? 'publish.test.a' : 'publish.test.b')}</AppText>
        {won ? <Icon name="checkmark-circle" size={18} tone="success" /> : null}
      </View>
      <AppText variant="label" style={styles.hook}>
        {post.hook || '–'}
      </AppText>
      {rows.map(([key, value]) => (
        <View key={key}>
          <AppText variant="label">{value ?? '–'}</AppText>
          <AppText variant="caption">{t(`insights.test.${key}`)}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { gap: 6 },
  sides: { flexDirection: 'row', gap: 12 },
  side: { flex: 1, padding: 14, gap: 12, borderWidth: 2 },
  name: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 20 },
  hook: { flexGrow: 1 },
});
