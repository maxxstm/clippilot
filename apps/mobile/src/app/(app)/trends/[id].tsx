import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Disclosure } from '@/components/Disclosure';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { CustomIdeaError, useCreateCustomIdea } from '@/features/ideas/api';
import { KpiRow } from '@/features/ideas/KpiRow';
import { openReference } from '@/features/ideas/ReferenceLink';
import { kpis } from '@/features/ideas/reel';
import { ReelBackground } from '@/features/ideas/ReelBackground';
import { useActiveBrand } from '@/features/profile/brands';
import { toModelUrl, useAddModelReel, useModelReels } from '@/features/profile/niche';
import { useTrend } from '@/features/trends/api';
import type { Trend } from '@/features/trends/model';
import { useTheme } from '@/theme/useTheme';

export default function TrendScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trend = useTrend(id);
  if (trend.isPending) return <LoadingState />;
  if (trend.isError) return <ErrorState onRetry={() => void trend.refetch()} />;
  if (!trend.data) return <ErrorState message={t('trends.gone')} />;
  return <Detail trend={trend.data} />;
}

/** Ein virales Reel: ansehen, eigene Idee daraus machen oder den Creator als Vorbild merken. */
function Detail({ trend }: { trend: Trend }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const { brand } = useActiveBrand();
  const create = useCreateCustomIdea();
  const models = useModelReels(brand?.id);
  const add = useAddModelReel(brand?.id, brand?.niche);
  const model = trend.creator_handle ? toModelUrl(`@${trend.creator_handle}`) : null;
  const saved = !!models.data?.some((m) => m.url === model);
  const limited = create.error instanceof CustomIdeaError && create.error.code === 'limit_reached';
  return (
    <Screen
      kind="stack"
      footer={
        <Button
          testID="trend-idea"
          icon="sparkles-outline"
          label={t(create.isPending ? 'trends.creating' : 'trends.makeIdea')}
          loading={create.isPending}
          onPress={() =>
            create.mutate(
              { trendId: trend.id },
              { onSuccess: (id) => router.replace({ pathname: '/idea/[id]', params: { id } }) },
            )
          }
        />
      }
    >
      {create.isError ? <Notice tone="danger" text={t(limited ? 'today.customLimit' : 'today.customError')} /> : null}
      {trend.video_url || trend.thumbnail_url ? (
        <View style={[styles.media, { borderRadius: radius.xl, backgroundColor: colors.surface }]}>
          <ReelBackground video={trend.video_url} poster={trend.thumbnail_url} />
        </View>
      ) : null}
      <View style={styles.head}>
        {trend.creator_handle ? <AppText variant="title">@{trend.creator_handle}</AppText> : null}
        <KpiRow items={kpis(trend)} testID="trend-kpis" />
        {trend.title ? <AppText>{trend.title}</AppText> : null}
        {trend.sound ? <AppText variant="muted">{t('trends.sound', { sound: trend.sound })}</AppText> : null}
      </View>
      {trend.transcript ? (
        <Disclosure title={t('trends.transcript')}>
          <AppText variant="muted" selectable>
            {trend.transcript}
          </AppText>
        </Disclosure>
      ) : null}
      <View style={styles.actions}>
        <Button
          variant="secondary"
          icon="logo-instagram"
          label={t('ideas.openOn', { platform: t('platforms.instagram') })}
          onPress={() => openReference(trend.url, trend.platform)}
        />
        {model ? (
          <Button
            testID="trend-model"
            variant="ghost"
            icon={saved ? 'checkmark' : 'add'}
            label={t(saved ? 'trends.modelSaved' : 'trends.modelAdd')}
            loading={add.isPending}
            disabled={saved || !models.isSuccess}
            onPress={() => add.mutate(model)}
          />
        ) : null}
        {add.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  media: { width: '100%', maxWidth: 300, aspectRatio: 0.66, alignSelf: 'center', overflow: 'hidden' },
  head: { gap: 10 },
  actions: { gap: 8 },
});
