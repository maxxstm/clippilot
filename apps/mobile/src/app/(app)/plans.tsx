import { Redirect, router } from 'expo-router';

import { Paywall } from '@/features/plans/Paywall';
import { STORE_APP } from '@/lib/storeApp';

export default function PlansScreen() {
  // Kein Verkauf in der Store-Ausgabe (D-086)
  if (STORE_APP) return <Redirect href="/" />;
  return <Paywall onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}
