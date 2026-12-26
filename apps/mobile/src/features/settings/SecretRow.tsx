import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';

import { useDeleteAppSecret, useSetAppSecret, type AppSecretName } from './api';

/** Kennungen ohne Geheimnis: im Klartext eingeben, damit man Tippfehler sieht */
const NOT_SECRET: AppSecretName[] = ['instagram_app_id', 'google_client_id', 'tiktok_client_key'];

export function SecretRow({ name, hint }: { name: AppSecretName; hint: string | undefined }) {
  const { t } = useTranslation();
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
        onError: () => setError(t('common.errorGeneric')),
      },
    );
  };

  return (
    <View style={styles.row} testID={`secret-${name}`}>
      <View style={styles.head}>
        <AppText variant="label">{t(`settings.keys.names.${name}`)}</AppText>
        <Badge
          label={hint ? t('settings.keys.set', { hint }) : t('settings.keys.notSet')}
          tone={hint ? 'success' : 'muted'}
        />
      </View>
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
        <Button label={t('settings.keys.save')} onPress={onSave} loading={save.isPending} disabled={!value.trim()} />
        {hint ? (
          <Button
            label={t('settings.keys.remove')}
            variant="ghost"
            onPress={() => remove.mutate(name)}
            loading={remove.isPending}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: 8, paddingVertical: 8 },
  head: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
