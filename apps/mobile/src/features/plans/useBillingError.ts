import { useTranslation } from 'react-i18next';

import { FunctionError } from '@/lib/functions';

const KNOWN = [
  'already_subscribed',
  'plan_required',
  'not_configured',
  'live_blocked',
  'sales_closed',
  'no_contract',
  'too_late',
  'too_many',
  'stripe_failed',
] as const;

/** Fehler der Abrechnung in Worten, die weiterhelfen. */
export function useBillingError() {
  const { t } = useTranslation();
  return (err: unknown): string => {
    const code = KNOWN.find((c) => err instanceof FunctionError && err.code === c);
    return code ? t(`billing.errors.${code}`) : t('common.errorGeneric');
  };
}
