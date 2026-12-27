import { router } from 'expo-router';

import { Paywall } from '@/features/plans/Paywall';

export default function PlansScreen() {
  return <Paywall onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
