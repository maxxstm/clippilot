import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';

import { useBilling, useCheckout, type PurchaseItem } from './billing';
import { COINS, formatPrice, PRICES } from './model';
import { useBillingError } from './useBillingError';

/** Letzter Schritt vor der Kasse: was es kostet, wie lange es läuft und die Zustimmung zum sofortigen Start. */
export function CheckoutSheet({ item, onClose }: { item: PurchaseItem; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const billing = useBilling();
  const checkout = useCheckout();
  const errorText = useBillingError();
  const [consent, setConsent] = useState(false);

  const isPlan = 'plan' in item;
  const cents = isPlan ? PRICES[item.plan][item.billing] : (COINS.find((c) => c.coins === item.coins)?.cents ?? 0);
  const price = formatPrice(cents, i18n.language);
  const lines = isPlan
    ? [t(`billing.checkout.renews.${item.billing}`, { price }), t('billing.checkout.cancel')]
    : [t('billing.checkout.once'), t('billing.checkout.keep')];
  return (
    <Sheet
      testID="checkout"
      title={isPlan ? `ClipPilot ${t(`plans.${item.plan}.name`)}` : t('billing.coins', { count: item.coins })}
      subtitle={isPlan ? `${price} ${t(`plans.per.${item.billing}`)}` : price}
      closeLabel={t('plans.close')}
      onClose={onClose}
      footer={
        <>
          {checkout.isError ? <Notice tone="danger" text={errorText(checkout.error)} /> : null}
          <Button
            testID="checkout-go"
            label={t('billing.checkout.go')}
            external
            disabled={!consent}
            loading={checkout.isPending}
            onPress={() => checkout.mutate(item)}
          />
        </>
      }
    >
      <View style={styles.lines}>
        {[...lines, t('billing.checkout.tax')].map((line) => (
          <AppText key={line} variant="muted">
            {line}
          </AppText>
        ))}
      </View>
      <ChoiceRow
        multiple
        title={t('billing.checkout.consent')}
        subtitle={t(isPlan ? 'billing.checkout.consentPlan' : 'billing.checkout.consentCoins')}
        selected={consent}
        onPress={() => setConsent(!consent)}
      />
      {billing.data?.test ? <Notice text={t('billing.testCard')} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({ lines: { gap: 6 } });
