import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Dropdown } from '@/components/Dropdown';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';
import { CONTENT_LANGUAGES, type ContentLanguage } from '@/features/profile/schema';

import { useSetAccountLanguage, type SocialAccount } from './api';
import { useMainAccount, useSetMainAccount } from './mainAccount';
import type { PostPlatform } from './steps';

/** Ein verbundenes Konto: in welcher Sprache es postet, weiteres Konto verbinden, trennen (D-072). */
export function AccountSheet({
  account,
  onAddAnother,
  onDisconnect,
  onClose,
}: {
  account: SocialAccount;
  onAddAnother: () => void;
  onDisconnect: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSetAccountLanguage();
  const { mainId, connected } = useMainAccount();
  const setMain = useSetMainAccount();
  const platform = t(`platforms.${account.platform as PostPlatform}`);
  // Sofort anzeigen, der Server bestätigt gleich danach
  const language = save.isPending ? save.variables.language : (account.language as ContentLanguage | null);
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
      <View style={styles.list}>
        <AppText variant="label">{t('connect.assign.title')}</AppText>
        <Dropdown
          testID="account-language"
          label={t('connect.assign.title')}
          placeholder={t('connect.assign.placeholder')}
          value={language}
          options={CONTENT_LANGUAGES.map((l) => ({ value: l, label: t(`profile.languages.${l}`) }))}
          disabled={save.isPending}
          onChange={(l) => save.mutate({ accountId: account.id, language: l })}
        />
      </View>
      {connected.length > 1 && account.status === 'connected' && mainId !== undefined ? (
        account.id === mainId ? (
          <Notice tone="success" text={t('mainAccount.isMain')} />
        ) : (
          <Button
            testID="set-main"
            variant="secondary"
            icon="star-outline"
            label={t('mainAccount.check')}
            loading={setMain.isPending}
            onPress={() => setMain.mutate(account.id)}
          />
        )
      ) : null}
      {setMain.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      {save.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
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
