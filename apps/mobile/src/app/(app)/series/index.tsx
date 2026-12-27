import { useTranslation } from 'react-i18next';

import { ErrorState, LoadingState } from '@/components/StateViews';
import { useSeries, useSeriesTemplate } from '@/features/series/api';
import { SeriesIntro } from '@/features/series/SeriesIntro';
import { SeriesOverview } from '@/features/series/SeriesOverview';

/** Autopilot der aktiven Nische (D-078): erst die Vorlage, nach dem Einrichten die Übersicht. */
export default function SeriesScreen() {
  const { t } = useTranslation();
  const template = useSeriesTemplate();
  const series = useSeries();
  if (template.isError || series.isError)
    return <ErrorState onRetry={() => void Promise.all([template.refetch(), series.refetch()])} />;
  if (template.isSuccess && !template.data) return <ErrorState message={t('ideas.notFound')} />;
  if (!template.data || series.isPending) return <LoadingState />;
  return series.data ? (
    <SeriesOverview series={series.data} templateId={template.data.id} />
  ) : (
    <SeriesIntro template={template.data} />
  );
}
