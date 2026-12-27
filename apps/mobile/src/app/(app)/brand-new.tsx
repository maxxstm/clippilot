import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { parseFormat, presetValues } from '@/features/formats/formats';
import { BrandWizard } from '@/features/profile/BrandWizard';

export default function NewBrandScreen() {
  const { t, i18n } = useTranslation();
  const { format } = useLocalSearchParams<{ format?: string }>();
  return (
    <BrandWizard
      preset={presetValues(parseFormat(format), t('formats.presets', { returnObjects: true }), i18n.language)}
      onDone={() => router.back()}
    />
  );
}
