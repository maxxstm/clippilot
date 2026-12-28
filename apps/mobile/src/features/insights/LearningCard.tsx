import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';

import {
  learn,
  MIN_VIDEOS,
  type LearnedVideo,
  type LearningRow,
} from '../../../../../supabase/functions/_shared/ideas/learning';

/** Zeigt, was neue Ideen aus den eigenen Zahlen übernehmen (D-096). Gleiche Bewertung wie auf dem Server. */
export function LearningCard({ videos }: { videos: LearningRow[] }) {
  const { t, i18n } = useTranslation();
  const { count, best, weak } = learn(videos);
  const list = (title: string, items: LearnedVideo[]) =>
    items.length ? (
      <View style={{ gap: 10 }}>
        <AppText variant="label">{title}</AppText>
        {items.map((v) => (
          <View key={v.groupId}>
            <AppText numberOfLines={2}>{v.title}</AppText>
            <AppText variant="caption">
              {[
                t('insights.viewsCount', { value: v.views.toLocaleString(i18n.language) }),
                v.strength ? t(`insights.learning.strength.${v.strength}`) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </AppText>
          </View>
        ))}
      </View>
    ) : null;

  return (
    <Card testID="insights-learning">
      <View>
        <AppText variant="heading">{t('insights.learning.title')}</AppText>
        <AppText variant="muted">
          {best.length ? t('insights.learning.body') : t('insights.learning.waiting', { count: MIN_VIDEOS - count })}
        </AppText>
      </View>
      {list(t('insights.learning.best'), best)}
      {list(t('insights.learning.weak'), weak)}
    </Card>
  );
}
