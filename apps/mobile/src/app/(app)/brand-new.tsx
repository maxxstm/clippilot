import { router } from 'expo-router';

import { BrandWizard } from '@/features/profile/BrandWizard';

export default function NewBrandScreen() {
  return <BrandWizard onDone={() => router.back()} />;
}
