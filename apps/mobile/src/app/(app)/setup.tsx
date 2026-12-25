import { router } from 'expo-router';

import { LoadingState } from '@/components/StateViews';
import { BrandWizard } from '@/features/profile/BrandWizard';
import { useActiveBrand } from '@/features/profile/brands';

/** Setup der aktiven Nische noch einmal durchgehen (vorausgefüllt). */
export default function SetupScreen() {
  const { brand } = useActiveBrand();
  if (!brand) return <LoadingState />;
  return (
    <BrandWizard
      key={brand.id}
      brand={brand}
      onDone={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
    />
  );
}
