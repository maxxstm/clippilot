import { useTranslation } from 'react-i18next';

import { useStart } from '@/features/formats/useStart';
import { requireSupabase } from '@/lib/supabase';

import { useCheckout } from './billing';
import { TrialOffer } from './TrialOffer';
import { useBillingError } from './useBillingError';

export function TrialGate({ trial }: { trial: boolean }) {
  const { t } = useTranslation();
  const { start } = useStart();
  const checkout = useCheckout();
  const errorText = useBillingError();
  return (
    <TrialOffer
      initial={start.pick}
      check={start.check}
      trial={trial}
      loading={checkout.isPending}
      error={checkout.isError ? errorText(checkout.error) : undefined}
      onContinue={(pick) => checkout.mutate(pick)}
      secondary={{ label: t('trial.signOut'), onPress: () => void requireSupabase().auth.signOut() }}
    />
  );
}
