import { Stack, router, type Href, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ErrorState } from '@/components/StateViews';
import { CHECKED_ON, programOf } from '@/features/earn/programs';
import { useTheme } from '@/theme/useTheme';

/** Ein Programm: was es zahlt, was man braucht und wie man anfängt. */
export default function ProgramScreen() {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const program = programOf(id);
  if (!program) return <ErrorState message={t('earn.gone')} />;
  const key = `earn.programs.${program.id}` as const;
  const lines = (part: 'needs' | 'rules') => t(`${key}.${part}`, { returnObjects: true }) as string[];
  return (
    <Screen
      kind="stack"
      footer={
        <>
          <Button
            testID="open-program"
            external
            label={t('earn.open', { name: t(`${key}.name`) })}
            onPress={() => void Linking.openURL(program.url)}
          />
          {program.campaign ? (
            <Button
              testID="take-campaign"
              variant="ghost"
              label={t('earn.take')}
              onPress={() => router.push(`/earn/form?program=${program.id}` as Href)}
            />
          ) : null}
        </>
      }
    >
      <Stack.Screen options={{ title: t(`${key}.name`) }} />
      <AppText>{t(`${key}.about`)}</AppText>
      <View style={[styles.pay, { backgroundColor: colors.surface, borderRadius: radius.lg }]}>
        <AppText variant="caption">{t('earn.pay')}</AppText>
        <AppText variant="heading">{t(`${key}.pay`)}</AppText>
        <AppText variant="muted">{t(`${key}.payNote`)}</AppText>
      </View>
      {(['needs', 'rules'] as const).map((part) => (
        <View key={part} style={styles.section}>
          <AppText variant="label">{t(`earn.${part}`)}</AppText>
          {lines(part).map((line) => (
            <View key={line} style={styles.line}>
              <Icon name={part === 'needs' ? 'checkmark' : 'alert-circle-outline'} size={18} tone="textMuted" />
              <AppText style={styles.flex}>{line}</AppText>
            </View>
          ))}
        </View>
      ))}
      {program.campaign ? (
        <View style={styles.section}>
          <AppText variant="label">{t('earn.how')}</AppText>
          <AppText>{t('earn.howText')}</AppText>
        </View>
      ) : null}
      <AppText variant="caption">
        {t('earn.checked', { date: new Date(CHECKED_ON).toLocaleDateString(i18n.language) })}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pay: { padding: 18, gap: 6 },
  section: { gap: 10 },
  line: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
