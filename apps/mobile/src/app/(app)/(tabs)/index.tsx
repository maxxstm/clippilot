import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { ProgressBar } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { EmptyState, ErrorState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { DemoToggle } from '@/features/demo/DemoToggle';
import {
  CustomIdeaError,
  useCreateCustomIdea,
  useFirstIdeaIntro,
  useGenerateIdeas,
  useIdeaProjects,
  useMissingCovers,
  usePostingStats,
  useTodayIdeas,
} from '@/features/ideas/api';
import { FirstIdea } from '@/features/ideas/FirstIdea';
import { CARD_RATIO, IdeaHeroCard } from '@/features/ideas/IdeaHeroCard';
import { isDemo, type Idea } from '@/features/ideas/model';
import { ideaProgress, latestProjectByIdea } from '@/features/ideas/progress';
import { useActiveBrand } from '@/features/profile/brands';
import { useSocialAccounts } from '@/features/settings/api';
import { useDailyResearch, useTrends } from '@/features/trends/api';
import { lightFor } from '@/theme/colors';
import { layout, transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const GAP = 14;
const GUTTER = 20;

/** Karten: auf dem Handy wischbar (die nächste schaut hervor), auf breiten Displays alle drei nebeneinander. */
function useCards() {
  const { width } = useWindowDimensions();
  const wide = width >= layout.wide;
  const available = wide
    ? (Math.min(width - layout.rail, layout.max) - 2 * GUTTER - 2 * GAP) / 3
    : Math.min(Math.min(width, layout.column) * 0.82, 340);
  return { wide, cardWidth: Math.round(available) };
}

export default function TodayScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { wide } = useCards();
  const ideas = useTodayIdeas();
  const generate = useGenerateIdeas();
  const triedAuto = useRef(false);
  const { brand, isPending: brandPending } = useActiveBrand();
  const [showFirst, hideFirst] = useFirstIdeaIntro();
  const [active, setActive] = useState(0);

  const daily = useMemo(() => (ideas.data ?? []).filter((i) => i.source === 'daily'), [ideas.data]);
  const custom = useMemo(() => (ideas.data ?? []).filter((i) => i.source === 'custom'), [ideas.data]);

  useMissingCovers(daily);
  useDailyResearch(daily.length > 0 && !brand?.is_demo);

  // Noch keine Tagesideen (z. B. direkt nach dem Onboarding) → einmal automatisch erzeugen.
  useEffect(() => {
    if (ideas.isSuccess && daily.length === 0 && !triedAuto.current && !brand?.is_demo) {
      triedAuto.current = true;
      generate.mutate({});
    }
  }, [ideas.isSuccess, daily.length, generate, brand?.is_demo]);

  // Nur verdecken, was noch fehlt oder gerade ersetzt wird; ein Lauf für eine andere Nische stört nicht
  const generating = generate.isPending && (!daily.length || !!generate.variables?.replaceDemo);
  let content: React.ReactNode;
  if (!brandPending && !brand) {
    // Keine Nische (z. B. alle gelöscht): leer starten, Nische anlegen oder Demo ansehen
    content = (
      <>
        <ScreenHeader title={t('tabs.today')} right={<DemoToggle />} />
        <View style={styles.grow} testID="no-niche">
          <EmptyState
            icon="sunny-outline"
            title={t('today.noNicheTitle')}
            body={t('today.noNicheBody')}
            action={{ label: t('brands.add'), onPress: () => router.push('/brand-new') }}
          />
        </View>
      </>
    );
  } else if (ideas.isPending || generating) {
    content = <Loading label={generating ? t('today.generating') : t('common.loading')} />;
  } else if (ideas.isError) {
    content = <ErrorState onRetry={() => void ideas.refetch()} />;
  } else if (showFirst && daily[0] && !brand?.is_demo) {
    content = <FirstIdea idea={daily[0]} total={daily.length} onDone={hideFirst} />;
  } else {
    content = (
      <>
        <Header />
        <WeekGoal />
        {daily.length ? (
          <Carousel ideas={daily} active={active} onActive={setActive} />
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
            <Notice text={t('today.demoHint')}>
              {brand?.is_demo ? null : (
                <Button
                  size="sm"
                  variant="secondary"
                  icon="refresh"
                  label={t('today.replaceDemo')}
                  onPress={() => generate.mutate({ replaceDemo: true })}
                />
              )}
            </Notice>
          ) : null}
          {brand?.is_demo ? null : <TrendsRow />}
          <CustomIdeas ideas={custom} />
          <InstagramHint />
        </View>
      </>
    );
  }

  return (
    <Screen
      kind="tab"
      wide={wide}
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

function Header() {
  const { t, i18n } = useTranslation();
  const { brand } = useActiveBrand();
  const day = new Date().toLocaleDateString(i18n.language, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <ScreenHeader title={t('tabs.today')} subtitle={brand ? `${day} · ${brand.name}` : day} right={<DemoToggle />} />
  );
}

function Loading({ label }: { label: string }) {
  const { cardWidth, wide } = useCards();
  const height = Math.round(cardWidth * CARD_RATIO);
  return (
    <>
      <Header />
      <Skeleton height={54} radius={20} />
      <View accessibilityRole="progressbar" accessibilityLabel={label} style={styles.loading}>
        <View style={styles.skeletons}>
          <Skeleton width={cardWidth} height={height} radius={28} />
          <Skeleton width={wide ? cardWidth : 60} height={height} radius={28} />
          {wide ? <Skeleton width={cardWidth} height={height} radius={28} /> : null}
        </View>
        <AppText variant="muted" center>
          {label}
        </AppText>
      </View>
    </>
  );
}

/** Wochenziel und Serie in einer Zeile. */
function WeekGoal() {
  const { t } = useTranslation();
  const { brand } = useActiveBrand();
  const stats = usePostingStats();
  const goal = brand?.posting_frequency_per_week ?? 3;
  const done = stats.data?.thisWeek ?? 0;
  const streak = stats.data?.streak ?? 0;
  const text = done >= goal ? t('today.weekDone') : t('today.week', { done, goal });
  return (
    <View style={styles.week} testID="today-stats">
      <View style={styles.weekRow}>
        <AppText variant="caption" tone="text" style={styles.weekText}>
          {text}
        </AppText>
        <View style={styles.streak}>
          <Icon name={streak > 0 ? 'flame' : 'flame-outline'} size={16} tone={streak > 0 ? 'highlight' : 'textMuted'} />
          <AppText variant="caption" tone={streak > 0 ? 'highlight' : 'textMuted'}>
            {streak > 0 ? t('today.streak', { count: streak }) : t('today.streakZero')}
          </AppText>
        </View>
      </View>
      <ProgressBar value={done / goal} label={text} />
    </View>
  );
}

/** Drei Ideen, drei Lichter: wischen auf dem Handy, nebeneinander auf breiten Displays. */
function Carousel({ ideas, active, onActive }: { ideas: Idea[]; active: number; onActive: (i: number) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { wide, cardWidth } = useCards();
  const projects = useIdeaProjects(ideas.map((i) => i.id));
  const byIdea = useMemo(() => latestProjectByIdea(projects.data ?? []), [projects.data]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (cardWidth + GAP));
    const next = Math.max(0, Math.min(ideas.length - 1, i));
    if (next !== active) onActive(next);
  };

  return (
    <View style={styles.carousel}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth + GAP}
        decelerationRate="fast"
        onScroll={onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={styles.track}
        style={styles.bleed}
        accessibilityHint={t('today.swipeHint')}
      >
        {ideas.map((idea, i) => (
          <IdeaHeroCard key={idea.id} idea={idea} index={i} project={byIdea.get(idea.id)} width={cardWidth} />
        ))}
      </ScrollView>
      {wide || ideas.length < 2 ? null : (
        <View style={styles.dots} aria-hidden>
          {ideas.map((idea, i) => {
            const finished = ideaProgress(idea, byIdea.get(idea.id)).count === 4;
            return (
              <View
                key={idea.id}
                style={[
                  styles.dot,
                  transition,
                  {
                    width: i === active ? 22 : 7,
                    backgroundColor: finished
                      ? colors.success
                      : i === active
                        ? lightFor(i + 1).accent
                        : colors.borderStrong,
                  },
                ]}
              />
            );
          })}
        </View>
      )}
    </View>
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
  const limited = create.error instanceof CustomIdeaError && create.error.code === 'limit_reached';
  const error = create.isError ? t(limited ? 'today.customLimit' : 'today.customError') : undefined;
  const open = (id: string) => router.push({ pathname: '/idea/[id]', params: { id } });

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
        <Button
          variant="secondary"
          icon="sparkles-outline"
          label={create.isPending ? t('today.customCreating') : t('today.customCreate')}
          loading={create.isPending}
          disabled={topic.trim().length < 3}
          onPress={() =>
            create.mutate(topic.trim(), {
              onSuccess: (id) => {
                setTopic('');
                open(id);
              },
            })
          }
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
  more: { gap: 24, width: '100%', maxWidth: layout.column },
  loading: { gap: 18 },
  skeletons: { flexDirection: 'row', gap: GAP, overflow: 'hidden', marginRight: -GUTTER },
  week: { gap: 10 },
  weekRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  weekText: { flexShrink: 1 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  carousel: { gap: 16 },
  bleed: { marginHorizontal: -GUTTER, overflow: 'visible' },
  track: { gap: GAP, paddingHorizontal: GUTTER },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { height: 7, borderRadius: 4 },
  customHead: { gap: 4 },
});
