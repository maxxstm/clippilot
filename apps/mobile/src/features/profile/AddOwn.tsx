import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';

import { PROFILE_LIMITS } from './schema';

/** „+ Eigenes hinzufügen“: klappt ein Eingabefeld auf und meldet den fertigen Eintrag. */
export function AddOwn({ label, onAdd }: { label: string; onAdd: (value: string) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const tooLong = value.trim().length > PROFILE_LIMITS.listItemLength;
  const submit = () => {
    const v = value.trim();
    if (tooLong) return;
    if (v) onAdd(v);
    setValue('');
    setOpen(false);
  };
  if (!open)
    return (
      <View style={{ alignItems: 'flex-start' }}>
        <Button size="sm" variant="ghost" icon="add" label={label} onPress={() => setOpen(true)} />
      </View>
    );
  return (
    <View style={{ gap: 8 }}>
      <TextField
        label={label}
        value={value}
        onChangeText={setValue}
        limit={PROFILE_LIMITS.listItemLength}
        onSubmitEditing={submit}
        autoFocus
      />
      <Button size="sm" variant="secondary" label={t('setup.add')} onPress={submit} disabled={tooLong} />
    </View>
  );
}
