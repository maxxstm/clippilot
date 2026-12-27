import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { List, ListRow } from '@/components/List';

import { useSeries, useSeriesTemplate } from './api';

/** Einstieg unter „Formate“; unsichtbar ohne freigeschaltete Vorlage */
export function SeriesTeaser() {
  const { t } = useTranslation();
  const template = useSeriesTemplate();
  const series = useSeries();
  if (!template.data) return null;
  return (
    <List>
      <ListRow
        icon="play-circle-outline"
        iconTone={series.data?.active ? 'success' : 'accent'}
        title={t(`series.templates.${template.data.id}.name`)}
        subtitle={
          series.data
            ? t(series.data.active ? 'series.running' : 'series.paused')
            : t(`series.templates.${template.data.id}.body`)
        }
        onPress={() => router.push('/series' as Href)}
        testID="series-teaser"
      />
    </List>
  );
}
