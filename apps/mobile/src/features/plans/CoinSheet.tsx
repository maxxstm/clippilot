import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';

import { useBilling, useCheckout } from './billing';
import { Checks } from './Checks';
import { COINS, formatPrice } from './model';
import { useBillingError } from './useBillingError';

const COIN = require('../../../assets/coins/muenze.png');

/**
 * Münzen kaufen. Nur hier braucht es die Zustimmung zum sofortigen Start: beim Widerruf gibt es
 * die unbenutzten Münzen zurück, beim Abo dagegen alles (D-084).
 */
export function CoinSheet({ coins, onClose }: { coins: number; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const billing = useBilling();
  const checkout = useCheckout();
  const errorText = useBillingError();
  const [consent, setConsent] = useState(false);
  const price = formatPrice(COINS.find((c) => c.coins === coins)?.cents ?? 0, i18n.language);

  return (
    <Sheet
      testID="checkout"
      title={t('billing.coins', { count: coins })}
      closeLabel={t('plans.close')}
      onClose={onClose}
      footer={
        <>
          {checkout.isError ? <Notice tone="danger" text={errorText(checkout.error)} /> : null}
          <Button
            testID="checkout-go"
            label={t('billing.checkout.go')}
            disabled={!consent}
            loading={checkout.isPending}
            onPress={() => checkout.mutate({ coins })}
          />
          {billing.data?.test ? (
            <AppText variant="caption" center>
              {t('billing.testCard')}
            </AppText>
          ) : null}
        </>
      }
    >
      <View style={styles.price}>
        <Image aria-hidden source={COIN} style={styles.coin} />
        <View>
          <AppText variant="display">{price}</AppText>
          <AppText variant="muted">{t('billing.checkout.tax')}</AppText>
        </View>
      </View>
      <Checks items={[t('billing.checkout.once'), t('billing.checkout.keep')]} />
      <ChoiceRow
        multiple
        title={t('billing.checkout.consent')}
        subtitle={t('billing.checkout.consentCoins')}
        selected={consent}
        onPress={() => setConsent(!consent)}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  price: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  coin: { width: 62, height: 58 },
});
