import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { List, ListRow } from '@/components/List';

import type { Overview } from './billing';
import { LOYALTY_MILESTONES, loyaltyCoins, type PaidPlan } from './model';

/** Treue-Münzen (D-145): wo man steht, wann die nächsten kommen und was das Bleiben noch bringt. */
export function LoyaltyList({
  plan,
  loyalty,
  cancels,
}: {
  plan: PaidPlan;
  loyalty: NonNullable<Overview['loyalty']>;
  cancels: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { level, nextAt, nextCoins } = loyalty;
  const date = new Date(nextAt).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' });
  const here = [...LOYALTY_MILESTONES].reverse().find((month) => month <= Math.max(1, level));
  return (
    <>
      <List title={t('billing.loyalty.title')} testID="loyalty">
        {LOYALTY_MILESTONES.map((month) => (
          <ListRow
            key={month}
            title={t(month === LOYALTY_MILESTONES.at(-1) ? 'billing.loyalty.from' : 'billing.loyalty.month', { month })}
            subtitle={t('billing.coins', { count: loyaltyCoins(plan, month) })}
            right={level > 0 && month === here ? <Badge tone="primary" label={t('billing.loyalty.now')} /> : undefined}
          />
        ))}
      </List>
      <AppText variant="muted">
        {cancels
          ? t('billing.loyalty.ends')
          : t(level === 0 ? 'billing.loyalty.first' : 'billing.loyalty.next', { count: nextCoins, date })}
      </AppText>
    </>
  );
}
