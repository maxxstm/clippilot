import { useTranslation } from 'react-i18next';

import { Segmented } from '@/components/Segmented';

import { pickTemplate, useSeriesTemplates } from './api';
import type { SeriesTemplateId } from './model';

/** Wechselt zwischen den Vorlagen; unsichtbar, solange es nur eine gibt */
export function TemplateSwitch({ value }: { value: SeriesTemplateId }) {
  const { t } = useTranslation();
  const templates = useSeriesTemplates();
  if ((templates.data?.length ?? 0) < 2) return null;
  return (
    <Segmented
      options={templates.data!.map((x) => ({ value: x.id, label: t(`series.templates.${x.id}.short`) }))}
      value={value}
      onChange={pickTemplate}
    />
  );
}
