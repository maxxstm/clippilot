import { router, type Href, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { parseFormat, presetValues } from '@/features/formats/formats';
import { BrandWizard } from '@/features/profile/BrandWizard';
import { useSeriesTemplate } from '@/features/series/api';

export default function NewBrandScreen() {
  const { t, i18n } = useTranslation();
  const { format } = useLocalSearchParams<{ format?: string }>();
  const template = useSeriesTemplate();
  // Gibt es zur Vorlage einen Autopiloten, geht es direkt dort weiter
  const autopilot = format !== undefined && template.data?.id === format;
  return (
    <BrandWizard
      preset={presetValues(parseFormat(format), t('formats.presets', { returnObjects: true }), i18n.language)}
      onDone={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
      onCreated={autopilot ? () => router.replace('/series' as Href) : undefined}
    />
  );
}
