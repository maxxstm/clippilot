import { router, Stack, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { StepProgress } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TimeField } from '@/components/TimeField';
import { Toggle } from '@/components/Toggle';
import { platformIcon } from '@/features/platformIcons';
import { useActiveBrand } from '@/features/profile/brands';
import type { BrandRow } from '@/features/profile/schema';
import { useEpisodes, useSaveSeries, useSeries, useSeriesTemplate } from '@/features/series/api';
import {
  accountsFor,
  APPROVALS_FOR_AUTO,
  defaultWeekdays,
  SERIES_LANGUAGES,
  toggleAccount,
  type SeriesLanguage,
} from '@/features/series/model';
import { SampleAudio } from '@/features/series/SampleAudio';
import { useSeriesTexts } from '@/features/series/useTexts';
import { useSocialAccounts } from '@/features/settings/api';
import { touch, transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const STEPS = ['accounts', 'when', 'voices'] as const;

type Template = NonNullable<ReturnType<typeof useSeriesTemplate>['data']>;
type Series = NonNullable<ReturnType<typeof useSeries>['data']>;
type Accounts = NonNullable<ReturnType<typeof useSocialAccounts>['data']>;
type Channel = { on: boolean; accounts: string[]; voice: string };

/** Autopilot in drei Schritten einrichten oder ändern (D-082) */
export default function SeriesSetupScreen() {
  const template = useSeriesTemplate();
  const series = useSeries();
  const accounts = useSocialAccounts();
  const { brand } = useActiveBrand();
  if (template.isError || series.isError || accounts.isError || template.data === null) return <ErrorState />;
  if (!template.data || series.isPending || accounts.isPending || !brand) return <LoadingState />;
  return <Setup template={template.data} series={series.data ?? null} accounts={accounts.data} brand={brand} />;
}

function Setup({
  template,
  series,
  accounts,
  brand,
}: {
  template: Template;
  series: Series | null;
  accounts: Accounts;
  brand: BrandRow;
}) {
  const { t } = useTranslation();
  const save = useSaveSeries();
  const episodes = useEpisodes(series?.id);
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [days, setDays] = useState(() => series?.weekdays ?? defaultWeekdays(brand.posting_frequency_per_week));
  const [time, setTime] = useState(series?.post_time.slice(0, 5) ?? '18:00');
  const [mode, setMode] = useState<'review' | 'auto'>(series?.mode === 'auto' ? 'auto' : 'review');
  const [channels, setChannels] = useState(
    () =>
      Object.fromEntries(
        SERIES_LANGUAGES.map((l): [SeriesLanguage, Channel] => {
          const saved = series?.series_channels.find((c) => c.language === l);
          // Beim ersten Mal: je Plattform das eine Konto, das eindeutig zur Sprache gehört
          const own = accountsFor(accounts, l).filter((a) => a.language === l);
          const single = own.filter((a) => own.filter((b) => b.platform === a.platform).length === 1);
          return [
            l,
            {
              on: series ? Boolean(saved) : true,
              accounts: saved?.series_accounts.map((a) => a.social_account_id) ?? single.map((a) => a.id),
              voice: saved?.voice_id ?? template.voices[0]?.id ?? '',
            },
          ];
        }),
      ) as Record<SeriesLanguage, Channel>,
  );
  const setChannel = (l: SeriesLanguage, change: Partial<Channel>) =>
    setChannels((c) => ({ ...c, [l]: { ...c[l], ...change } }));

  const step = STEPS[index] ?? 'accounts';
  const active = SERIES_LANGUAGES.filter((l) => channels[l].on);
  const approvals = (episodes.data ?? []).filter((e) => e.approved_at).length;
  const isLast = index === STEPS.length - 1;

  const onNext = () => {
    if (step === 'accounts' && !active.length) return setError(t('series.needLanguage'));
    if (step === 'when' && !days.length) return setError(t('series.needDay'));
    setError(null);
    if (!isLast) return setIndex(index + 1);
    save.mutate(
      {
        brandId: brand.id,
        templateId: template.id,
        weekdays: days,
        time,
        mode,
        channels: active.map((language) => ({
          language,
          voice: channels[language].voice,
          accounts: channels[language].accounts,
        })),
      },
      { onSuccess: () => router.dismissTo('/series' as Href) },
    );
  };

  return (
    <Screen
      key={step}
      kind="stack"
      footer={
        <>
          <Button
            testID="series-next"
            label={t(!isLast ? 'common.next' : series ? 'common.save' : 'series.start')}
            loading={save.isPending}
            onPress={onNext}
          />
          {index > 0 ? <Button variant="ghost" label={t('common.back')} onPress={() => setIndex(index - 1)} /> : null}
        </>
      }
    >
      <Stack.Screen options={{ title: t(series ? 'series.edit' : 'series.setup') }} />
      <StepProgress index={index} total={STEPS.length} />
      {step === 'accounts' ? (
        <>
          <PageHead title={t('series.accounts')} body={t('series.accountsBody')} />
          {SERIES_LANGUAGES.map((l) => (
            <View key={l} style={styles.section}>
              <List>
                <ListRow
                  title={t(`profile.languages.${l}`)}
                  right={
                    <Toggle
                      testID={`series-lang-${l}`}
                      label={t(`profile.languages.${l}`)}
                      value={channels[l].on}
                      onChange={(on) => setChannel(l, { on })}
                    />
                  }
                />
              </List>
              {channels[l].on ? (
                <AccountPicker
                  accounts={accountsFor(accounts, l)}
                  selected={channels[l].accounts}
                  onChange={(next) => setChannel(l, { accounts: next })}
                />
              ) : null}
            </View>
          ))}
        </>
      ) : null}
      {step === 'when' ? (
        <>
          <PageHead title={t('series.when')} />
          <Weekdays value={days} onChange={setDays} />
          <TimeField label={t('series.time')} value={time} onChange={(v) => v && setTime(v)} />
          <View style={styles.section} accessibilityRole="radiogroup" accessibilityLabel={t('series.approval')}>
            <AppText variant="label">{t('series.approval')}</AppText>
            <ChoiceRow
              title={t('series.review')}
              subtitle={t('series.reviewBody')}
              selected={mode === 'review'}
              onPress={() => setMode('review')}
            />
            <ChoiceRow
              title={t('series.auto')}
              subtitle={
                approvals >= APPROVALS_FOR_AUTO || series?.mode === 'auto'
                  ? t('series.autoBody')
                  : t('series.autoLocked', { count: approvals })
              }
              disabled={approvals < APPROVALS_FOR_AUTO && series?.mode !== 'auto'}
              selected={mode === 'auto'}
              onPress={() => setMode('auto')}
            />
          </View>
          <AppText variant="muted">{t('series.leadTime')}</AppText>
        </>
      ) : null}
      {step === 'voices' ? (
        <>
          <PageHead title={t('series.voices')} body={t(`series.templates.${template.id}.voices`)} />
          {active.map((l) => (
            <View
              key={l}
              style={styles.section}
              accessibilityRole="radiogroup"
              accessibilityLabel={t(`profile.languages.${l}`)}
            >
              <AppText variant="label">{t(`profile.languages.${l}`)}</AppText>
              {template.voices.map((v) => (
                <ChoiceRow
                  key={v.id}
                  icon="mic-outline"
                  title={t('series.voiceName', { letter: v.id.toUpperCase() })}
                  selected={channels[l].voice === v.id}
                  onPress={() => setChannel(l, { voice: v.id })}
                />
              ))}
              {template.samples[l] ? (
                <SampleAudio
                  path={template.samples[l]}
                  label={t('series.sampleLabel', { language: t(`profile.languages.${l}`) })}
                />
              ) : null}
            </View>
          ))}
        </>
      ) : null}
      {error || save.isError ? <Notice tone="danger" text={error ?? t('common.errorGeneric')} /> : null}
    </Screen>
  );
}

function AccountPicker({
  accounts,
  selected,
  onChange,
}: {
  accounts: Accounts;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  if (!accounts.length)
    return (
      <Notice text={t('series.accountsEmpty')}>
        <Button size="sm" variant="secondary" label={t('series.connect')} onPress={() => router.push('/connections')} />
      </Notice>
    );
  return (
    <>
      {accounts.map((a) => (
        <ChoiceRow
          key={a.id}
          multiple
          icon={platformIcon(a.platform)}
          title={a.display_name || t(`platforms.${a.platform as 'instagram'}`)}
          subtitle={t(`platforms.${a.platform as 'instagram'}`)}
          selected={selected.includes(a.id)}
          onPress={() => onChange(toggleAccount(selected, a, accounts))}
        />
      ))}
    </>
  );
}

function Weekdays({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { weekdays } = useSeriesTexts();
  return (
    <View style={styles.section} accessibilityLabel={t('series.days')}>
      <AppText variant="label">{t('series.days')}</AppText>
      <View style={styles.days}>
        {weekdays.map((label, i) => {
          const day = i + 1;
          const on = value.includes(day);
          return (
            <Pressable
              key={label}
              accessibilityRole="checkbox"
              aria-checked={on}
              accessibilityLabel={label}
              onPress={() => onChange(on ? value.filter((d) => d !== day) : [...value, day].sort((a, b) => a - b))}
              style={[
                styles.day,
                transition,
                {
                  borderRadius: radius.md,
                  borderColor: on ? colors.primary : 'transparent',
                  backgroundColor: on ? colors.primarySoft : colors.surface,
                },
              ]}
            >
              <AppText variant="label" tone={on ? 'text' : 'textMuted'} style={styles.dayText}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: touch, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 15 },
});
