import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';
import type { BrandRow } from '@/features/profile/schema';

import { useAssignAccount, type SocialAccount } from './api';
import type { PostPlatform } from './steps';

/** Ein verbundenes Konto: für welche Nische es postet, weiteres Konto verbinden, trennen (D-072). */
export function AccountSheet({
  account,
  brands,
  onAddAnother,
  onDisconnect,
  onClose,
}: {
  account: SocialAccount;
  brands: BrandRow[];
  onAddAnother: () => void;
  onDisconnect: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const assign = useAssignAccount();
  const platform = t(`platforms.${account.platform as PostPlatform}`);
  // Sofort markieren, der Server bestätigt gleich danach
  const current = assign.isPending ? assign.variables.brandId : account.brand_id;
  const choose = (brandId: string | null) => {
    if (brandId !== account.brand_id && !assign.isPending) assign.mutate({ accountId: account.id, brandId });
  };
  return (
    <Sheet
      testID="account-sheet"
      title={account.display_name || platform}
      subtitle={platform}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={
        <>
          <Button label={t('common.done')} onPress={onClose} />
          <Button variant="ghost" label={t('connect.disconnect')} onPress={onDisconnect} />
        </>
      }
    >
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('connect.assign.title')}>
        <AppText variant="label">{t('connect.assign.title')}</AppText>
        {brands.map((b) => (
          <ChoiceRow key={b.id} title={b.name} selected={current === b.id} onPress={() => choose(b.id)} />
        ))}
        <ChoiceRow
          title={t('connect.assign.none')}
          subtitle={t('connect.assign.noneHint')}
          selected={current === null}
          onPress={() => choose(null)}
        />
      </View>
      {assign.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      <AppText variant="caption">{t('connect.assign.hint')}</AppText>
      <Button
        testID="add-account"
        variant="secondary"
        icon="add"
        label={t('connect.assign.another', { platform })}
        onPress={onAddAnother}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({ list: { gap: 10 } });
