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
import { KpiTiles } from '@/features/ideas/KpiRow';
import { openReference } from '@/features/ideas/openReference';
import { ReelPlayer } from '@/features/ideas/ReelPlayer';
import { CreatorLink } from '@/features/ideas/ReelViewer';
import { PlanActions } from '@/features/plan/PlanActions';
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
      <View style={[styles.media, { borderRadius: radius.xl, backgroundColor: colors.surface }]}>
        <ReelPlayer reel={trend} />
      </View>
      <View style={styles.head}>
        <CreatorLink reel={trend} />
        <KpiTiles reel={trend} />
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
        <PlanActions
          source={{
            title: trend.title || t('trends.reel'),
            reel: { url: trend.url, creator: trend.creator_handle },
          }}
        />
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
  media: { width: '100%', maxWidth: 330, aspectRatio: 9 / 16, alignSelf: 'center', overflow: 'hidden' },
  head: { gap: 10 },
  actions: { gap: 8 },
});
