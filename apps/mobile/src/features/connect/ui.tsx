import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { StepNumber } from '@/components/StepNumber';
import { TextField } from '@/components/TextField';
import { CopyButton } from '@/features/ideas/CopyButton';
import { useTheme } from '@/theme/useTheme';

export type Instruction = { title: string; body?: string; content?: ReactNode };

/**
 * Anweisungen für eine Seite außerhalb der App. Nur die aktuelle zeigt Erklärung und Knopf,
 * die anderen bleiben als Überschrift sichtbar und lassen sich antippen.
 */
export function Instructions({
  items,
  current,
  onSelect,
}: {
  items: Instruction[];
  current: number;
  onSelect: (index: number) => void;
}) {
  const { colors, radius } = useTheme();
  const active = useRef<ComponentRef<typeof View>>(null);
  // Auf kleinen Handys läge die nächste Anweisung sonst unter dem unteren Rand
  useEffect(() => {
    const el = active.current as unknown as Partial<HTMLElement> | null;
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [current]);
  return (
    <View style={styles.list}>
      {items.map((item, i) => {
        const open = i === current;
        return (
          <View
            key={item.title}
            ref={open ? active : undefined}
            style={[styles.item, { borderRadius: radius.lg, backgroundColor: open ? colors.surface : 'transparent' }]}
          >
            <Pressable
              accessibilityRole="button"
              aria-expanded={open}
              accessibilityLabel={`${i + 1}. ${item.title}`}
              onPress={() => onSelect(i)}
              style={styles.head}
            >
              <StepNumber n={i + 1} state={open ? 'active' : i < current ? 'done' : 'open'} />
              <AppText variant="label" tone={open ? 'text' : 'textMuted'} style={styles.flex}>
                {item.title}
              </AppText>
            </Pressable>
            {open ? (
              <Appear style={styles.body}>
                {item.body ? <AppText variant="muted">{item.body}</AppText> : null}
                {item.content}
              </Appear>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Link zu einer fremden Seite. Auf dem Handy fangen Apps wie Facebook manche Links ab; „Link kopieren“ ist der
 * sichere Ausweg, weil im Browser eingefügte Adressen dort bleiben.
 */
export function LinkButton({ label, url, help }: { label: string; url: string; help?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.copy}>
      <View style={styles.links}>
        <Button size="sm" variant="secondary" external label={label} onPress={() => void Linking.openURL(url)} />
        <CopyButton size="sm" variant="ghost" text={url} label={t('connect.copyLink')} />
      </View>
      {help ? <AppText variant="caption">{help}</AppText> : null}
    </View>
  );
}

/** Nachgezeichneter Knopf der fremden Seite, bewusst in deren neutralem Stil und nicht antippbar. */
export function ButtonLook({ name }: { name: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.look} accessible accessibilityLabel={t('connect.lookFor', { name })}>
      <AppText variant="caption">{t('connect.look')}</AppText>
      <View style={[styles.lookButton, { borderColor: colors.borderStrong, borderRadius: radius.sm }]}>
        <AppText variant="label" style={styles.lookText}>
          {name}
        </AppText>
      </View>
    </View>
  );
}

/** Wert zum Kopieren (z. B. Weiterleitungs-Adresse), damit niemand abtippen muss. */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.copy}>
      <View style={[styles.value, { backgroundColor: colors.background, borderRadius: radius.md }]}>
        <AppText variant="caption" tone="text" selectable>
          {value}
        </AppText>
      </View>
      <View style={styles.start}>
        <CopyButton size="sm" text={value} label={label} />
      </View>
    </View>
  );
}

/** Schlüsselfeld mit Einfügen-Knopf. */
export function KeyField({
  label,
  value,
  onChange,
  error,
  secret = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  secret?: boolean;
}) {
  const { t } = useTranslation();
  const paste = async () => {
    // Manche Browser verweigern den Zugriff; dann bleibt das normale Einfügen im Feld
    const text = await Clipboard.getStringAsync().catch(() => '');
    if (text) onChange(text.replace(/\s+/g, ''));
  };
  return (
    <View style={styles.key}>
      <View style={styles.flex}>
        <TextField
          label={label}
          value={value}
          onChangeText={(v) => onChange(v.replace(/\s+/g, ''))}
          secureTextEntry={secret}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          error={error}
        />
      </View>
      <View style={styles.paste}>
        <IconButton icon="clipboard-outline" label={t('connect.paste')} onPress={() => void paste()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  start: { alignItems: 'flex-start' },
  links: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 22, rowGap: 4 },
  list: { gap: 4, marginHorizontal: -4 },
  item: { paddingHorizontal: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60 },
  body: { gap: 14, paddingLeft: 44, paddingBottom: 18 },
  copy: { gap: 10 },
  look: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6 },
  lookButton: { borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 7, flexShrink: 1 },
  lookText: { fontSize: 15 },
  value: { padding: 14 },
  key: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // Beschriftung (21) + Abstand (8) + halbe Differenz zur Feldhöhe
  paste: { paddingTop: 33 },
});
