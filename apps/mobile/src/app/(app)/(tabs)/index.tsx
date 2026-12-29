import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { phoneCorner } from '@/components/PhoneFrame';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import {
  CustomIdeaError,
  useCreateCustomIdea,
  useFirstIdeaIntro,
  useGenerateIdeas,
  useMissingCovers,
  usePostingStats,
  useTodayIdeas,
} from '@/features/ideas/api';
import { FormatSheet } from '@/features/formats/FormatSheet';
import { ExamplePlatformButton, ExamplePlatformHint } from '@/features/ideas/ExamplePlatform';
import { FirstIdea } from '@/features/ideas/FirstIdea';
import { phoneSize } from '@/features/ideas/carousel';
import { IdeaCarousel } from '@/features/ideas/IdeaCarousel';
import { isAiBusy, isDemo, type Idea } from '@/features/ideas/model';
import { ReelTextToggle } from '@/features/ideas/ReelTextToggle';
import { useReelText } from '@/features/ideas/useReelText';
import { useBilling } from '@/features/plans/billing';
import { useActiveBrand } from '@/features/profile/brands';
import { ReminderHint } from '@/features/reminders/ReminderHint';
import { useSocialAccounts } from '@/features/settings/api';
import { useDailyResearch, useTrends } from '@/features/trends/api';
import { lightFor } from '@/theme/colors';
import { useTheme } from '@/theme/useTheme';

export default function TodayScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ideas = useTodayIdeas();
  const generate = useGenerateIdeas();
  const billing = useBilling();
  const ideaUsage = billing.data?.enforced ? billing.data.usage.ideas : undefined;
  // Wochenidee schon vergeben: „Jetzt erstellen“ würde nichts bringen
  const usedUp = !!ideaUsage && ideaUsage.limit !== null && ideaUsage.used >= ideaUsage.limit;
  const triedAuto = useRef(false);
  const { brand, isPending: brandPending } = useActiveBrand();
  const [showFirst, hideFirst] = useFirstIdeaIntro();
  const [active, setActive] = useState(0);
  const [showText, toggleText] = useReelText();
  const [adding, setAdding] = useState(false);

  const daily = useMemo(() => (ideas.data ?? []).filter((i) => i.source === 'daily'), [ideas.data]);
  const custom = useMemo(() => (ideas.data ?? []).filter((i) => i.source === 'custom'), [ideas.data]);

  useMissingCovers(daily);
  useDailyResearch(daily.length > 0);

  // Noch keine Tagesideen (z. B. direkt nach dem Onboarding) → einmal automatisch erzeugen.
  useEffect(() => {
    if (ideas.isSuccess && daily.length === 0 && !triedAuto.current) {
      triedAuto.current = true;
      generate.mutate({});
    }
  }, [ideas.isSuccess, daily.length, generate]);

  // Nur verdecken, was noch fehlt oder gerade ersetzt wird; ein Lauf für eine andere Nische stört nicht
  const generating = generate.isPending && (!daily.length || !!generate.variables?.replaceDemo);
  let content: React.ReactNode;
  if (!brandPending && !brand) {
    // Keine Nische (z. B. alle gelöscht): leer starten, Nische anlegen
    content = (
      <>
        <ScreenHeader title={t('tabs.today')} />
        <View style={styles.grow} testID="no-niche">
          <EmptyState
            icon="sunny-outline"
            title={t('today.noNicheTitle')}
            body={t('today.noNicheBody')}
            action={{ label: t('brands.add'), onPress: () => setAdding(true) }}
          />
          {adding ? <FormatSheet onClose={() => setAdding(false)} /> : null}
        </View>
      </>
    );
  } else if (ideas.isPending || generating) {
    content = <Loading label={generating ? t('today.generating') : t('common.loading')} />;
  } else if (ideas.isError) {
    content = <ErrorState onRetry={() => void ideas.refetch()} />;
  } else if (showFirst && daily[0]) {
    content = <FirstIdea idea={daily[0]} total={daily.length} onDone={hideFirst} />;
  } else {
    content = (
      <>
        <Header
          right={
            daily.length ? (
              <View style={styles.headActions}>
                <ExamplePlatformButton />
                <ReelTextToggle on={showText} onToggle={toggleText} />
              </View>
            ) : undefined
          }
        />
        {daily.length ? (
          <IdeaCarousel ideas={daily} active={active} onActive={setActive} showText={showText} />
        ) : usedUp ? (
          <EmptyState
            icon="sunny-outline"
            title={t('today.limitTitle')}
            body={t('today.limitBody')}
            action={{ label: t('billing.showPlans'), onPress: () => router.push('/subscription' as Href) }}
          />
        ) : (
          <EmptyState
            icon="sunny-outline"
            title={t('today.emptyTitle')}
            body={generate.isError ? t('today.generateError') : t('today.emptyBody')}
            action={{ label: t('today.generate'), onPress: () => generate.mutate({}) }}
          />
        )}
        <View style={styles.more}>
          {isDemo(daily) ? (
            <Notice text={t(isAiBusy(daily) ? 'today.busyHint' : 'today.demoHint')}>
              <Button
                size="sm"
                variant="secondary"
                icon="refresh"
                label={t(isAiBusy(daily) ? 'today.retryNow' : 'today.replaceDemo')}
                onPress={() => generate.mutate({ replaceDemo: true })}
              />
            </Notice>
          ) : null}
          <ExamplePlatformHint ideas={daily} />
          <ReminderHint />
          <TrendsRow />
          <CustomIdeas ideas={custom} />
          <InstagramHint />
        </View>
      </>
    );
  }

  return (
    <Screen
      kind="tab"
      glow={lightFor(active + 1).scene[0]}
      refreshControl={
        <RefreshControl
          refreshing={ideas.isRefetching}
          onRefresh={() => void ideas.refetch()}
          tintColor={colors.primary}
        />
      }
    >
      {content}
    </Screen>
  );
}

/** Kopf mit Wochenziel; rechts der Knopf für den Text zum Reel. */
function Header({ right }: { right?: React.ReactNode }) {
  const { t } = useTranslation();
  const { brand } = useActiveBrand();
  const stats = usePostingStats();
  const goal = brand?.posting_frequency_per_week ?? 3;
  const done = stats.data?.thisWeek ?? 0;
  const streak = stats.data?.streak ?? 0;
  const week = done >= goal ? t('today.weekDone') : t('today.week', { done, goal });
  return (
    <View testID="today-stats">
      <ScreenHeader
        title={t('tabs.today')}
        subtitle={streak > 0 ? `${week} · ${t('today.streak', { count: streak })}` : week}
        right={right}
      />
    </View>
  );
}

function Loading({ label }: { label: string }) {
  const size = phoneSize(useWindowDimensions(), true);
  return (
    <>
      <Header />
      <View accessibilityRole="progressbar" accessibilityLabel={label} style={styles.loading}>
        <Skeleton width={size.width} height={size.height} radius={phoneCorner(size.width)} />
        <AppText variant="muted" center>
          {label}
        </AppText>
      </View>
    </>
  );
}

function TrendsRow() {
  const { t } = useTranslation();
  const trends = useTrends();
  const count = trends.data?.length ?? 0;
  return (
    <List>
      <ListRow
        testID="today-trends"
        icon="trending-up-outline"
        title={t('trends.title')}
        subtitle={count ? t('trends.count', { count }) : t('trends.teaser')}
        onPress={() => router.push('/trends' as Href)}
      />
    </List>
  );
}

function InstagramHint() {
  const { t } = useTranslation();
  const accounts = useSocialAccounts();
  const connected = accounts.data?.some((a) => a.platform === 'instagram' && a.status === 'connected');
  if (accounts.isPending || connected) return null;
  return (
    <List>
      <ListRow
        testID="ig-style-banner"
        icon="logo-instagram"
        title={t('today.igBannerAction')}
        subtitle={t('today.igBannerBody')}
        onPress={() => router.push('/connections')}
      />
    </List>
  );
}

function CustomIdeas({ ideas }: { ideas: Idea[] }) {
  const { t } = useTranslation();
  const [topic, setTopic] = useState('');
  const create = useCreateCustomIdea();
  const limit = create.error instanceof CustomIdeaError && create.error.code === 'limit_reached' ? create.error : null;
  const price = limit?.info?.coinPrice ?? null;
  const canPay = price !== null && (limit?.info?.coins ?? 0) >= price;
  const error = create.isError ? t(limit ? 'today.customLimit' : 'today.customError') : undefined;
  const open = (id: string) => router.push({ pathname: '/idea/[id]', params: { id } });
  const done = (id: string) => {
    setTopic('');
    open(id);
  };

  return (
    <>
      <Card>
        <View style={styles.customHead}>
          <AppText variant="heading">{t('today.customTitle')}</AppText>
          <AppText variant="muted">{t('today.customBody')}</AppText>
        </View>
        <TextField
          hideLabel
          label={t('today.customTitle')}
          placeholder={t('today.customPlaceholder')}
          value={topic}
          onChangeText={setTopic}
          maxLength={500}
          error={error}
        />
        {canPay ? (
          <Button
            testID="custom-coins"
            variant="secondary"
            label={t('today.customCoins', { count: price })}
            onPress={() => create.mutate({ topic: topic.trim(), coins: true }, { onSuccess: done })}
          />
        ) : price !== null ? (
          <Button variant="ghost" label={t('billing.showPlans')} onPress={() => router.push('/subscription' as Href)} />
        ) : null}
        <Button
          variant="secondary"
          icon="sparkles-outline"
          label={create.isPending ? t('today.customCreating') : t('today.customCreate')}
          loading={create.isPending}
          disabled={topic.trim().length < 3}
          onPress={() => create.mutate(topic.trim(), { onSuccess: done })}
        />
      </Card>
      {ideas.length ? (
        <List title={t('today.customList')}>
          {ideas.map((idea) => (
            <ListRow key={idea.id} icon="bulb-outline" title={idea.title} onPress={() => open(idea.id)} />
          ))}
        </List>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  more: { gap: 24 },
  loading: { gap: 18, alignItems: 'center' },
  customHead: { gap: 4 },
});
