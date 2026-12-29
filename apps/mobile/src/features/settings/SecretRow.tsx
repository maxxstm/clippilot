import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { ListRow } from '@/components/List';
import { TextField } from '@/components/TextField';

import { useDeleteAppSecret, useSetAppSecret, type AppSecretName } from './api';

/** Kennungen ohne Geheimnis: im Klartext eingeben, damit man Tippfehler sieht */
const NOT_SECRET: AppSecretName[] = [
  'instagram_app_id',
  'instagram_config_id',
  'google_client_id',
  'tiktok_client_key',
];

/** Ein App-Schlüssel: Status in der Zeile, Feld und Erklärung erst beim Öffnen. */
export function SecretRow({ name, hint }: { name: AppSecretName; hint: string | undefined }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [saved, setSaved] = useState(false);
  const save = useSetAppSecret();
  const remove = useDeleteAppSecret();

  const onSave = () => {
    const v = value.trim();
    if (v.length < 4) return setError(t('settings.keys.invalid'));
    setError(undefined);
    save.mutate(
      { name, value: v },
      {
        onSuccess: () => {
          setValue('');
          setSaved(true);
        },
        // Der häufigste Fehler beim Stripe-Schlüssel braucht einen eigenen Hinweis
        onError: (e) =>
          setError(t(e.message === 'stripe_test_only' ? 'settings.keys.stripeTestOnly' : 'common.errorGeneric')),
      },
    );
  };

  return (
    <View testID={`secret-${name}`}>
      <ListRow
        title={t(`settings.keys.names.${name}`)}
        subtitle={hint ? t('settings.keys.set', { hint }) : t('settings.keys.notSet')}
        subtitleTone={hint ? 'success' : undefined}
        onPress={() => setOpen(!open)}
        right={<Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} tone="textMuted" />}
      />
      {open ? (
        <Appear style={styles.body}>
          <AppText variant="muted">{t(`settings.keys.help.${name}`)}</AppText>
          <TextField
            label={t('settings.keys.placeholder')}
            value={value}
            onChangeText={(v) => {
              setValue(v);
              setSaved(false);
            }}
            secureTextEntry={!NOT_SECRET.includes(name)}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            error={error}
            hint={saved ? t('settings.keys.saved') : undefined}
          />
          <View style={styles.actions}>
            <Button
              size="sm"
              label={t('settings.keys.save')}
              onPress={onSave}
              loading={save.isPending}
              disabled={!value.trim()}
            />
            {hint ? (
              <Button
                size="sm"
                label={t('settings.keys.remove')}
                variant="danger"
                onPress={() => remove.mutate(name)}
                loading={remove.isPending}
              />
            ) : null}
          </View>
        </Appear>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingHorizontal: 16, paddingBottom: 18 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
