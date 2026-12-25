import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { useTheme } from '@/theme/useTheme';

import { PROFILE_LIMITS } from './schema';

/** Zeile zum Antippen mit Häkchen (einzeln oder mehrfach wählbar). */
export function PickRow({
  title,
  subtitle,
  icon,
  active,
  single,
  onPress,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  active: boolean;
  single?: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole={single ? 'radio' : 'checkbox'}
      aria-checked={active}
      accessibilityLabel={title}
      onPress={onPress}
      style={[
        styles.row,
        {
          borderRadius: radius.md,
          borderColor: active ? colors.primary : colors.border,
          backgroundColor: active ? colors.surfaceRaised : colors.surface,
        },
      ]}
    >
      {icon ? (
        <View style={[styles.icon, { backgroundColor: `${colors.primary}22`, borderRadius: radius.sm }]}>
          <Ionicons name={icon} size={20} color={colors.primary} accessible={false} />
        </View>
      ) : null}
      <View style={styles.text}>
        <AppText variant={subtitle ? 'label' : 'body'}>{title}</AppText>
        {subtitle ? <AppText variant="muted">{subtitle}</AppText> : null}
      </View>
      <View
        style={[
          styles.check,
          {
            borderColor: active ? colors.primary : colors.border,
            backgroundColor: active ? colors.primary : 'transparent',
          },
        ]}
      >
        {active ? <Ionicons name="checkmark" size={16} color={colors.onPrimary} accessible={false} /> : null}
      </View>
    </Pressable>
  );
}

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
  if (!open) return <Button size="sm" variant="ghost" label={`+ ${label}`} onPress={() => setOpen(true)} />;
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

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 52,
  },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
