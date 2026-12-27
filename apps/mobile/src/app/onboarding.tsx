import { useTranslation } from 'react-i18next';

import { presetValues } from '@/features/formats/formats';
import { FormatWelcome } from '@/features/formats/FormatWelcome';
import { useStart } from '@/features/formats/useStart';
import { BrandWizard } from '@/features/profile/BrandWizard';

export default function OnboardingScreen() {
  const { t, i18n } = useTranslation();
  const { start, save } = useStart();
  // Login-Link in einem anderen Browser geöffnet: dort fehlt die Auswahl noch
  if (!start.format) return <FormatWelcome signedIn />;
  return (
    <BrandWizard
      completeOnboarding
      preset={presetValues(start.format, t('formats.presets', { returnObjects: true }), i18n.language)}
      onBack={() => save({ seen: true, format: null })}
    />
  );
}
