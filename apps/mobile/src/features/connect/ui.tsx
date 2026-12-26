import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { useTheme } from '@/theme/useTheme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export const PLATFORM_ICONS = {
  instagram: 'logo-instagram',
  tiktok: 'logo-tiktok',
  youtube: 'logo-youtube',
  snapchat: 'logo-snapchat',
  gemini: 'sparkles-outline',
} as const satisfies Record<string, IconName>;

/** Zeile mit Plattform-Symbol, Titel und Status; rechts steht die Aktion. */
export function PlatformRow({
  icon,
  title,
  subtitle,
  right,
  done,
  onPress,
  testID,
  children,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  right?: ReactNode;
  done?: boolean;
  onPress?: () => void;
  testID?: string;
  children?: ReactNode;
}) {
  const { colors, radius } = useTheme();
  const body = (
    <>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceRaised, borderRadius: radius.sm }]}>
          <Ionicons name={icon} size={23} color={colors.text} accessible={false} />
        </View>
        <View style={styles.flex}>
          <AppText variant="label">{title}</AppText>
          <AppText variant="muted">{subtitle}</AppText>
        </View>
        {right}
      </View>
      {children}
    </>
  );
  const box = {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderColor: done ? `${colors.success}66` : colors.border,
  };
  return onPress ? (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      onPress={onPress}
      style={[styles.card, box]}
    >
      {body}
    </Pressable>
  ) : (
    <View testID={testID} style={[styles.card, box]}>
      {body}
    </View>
  );
}

export function Pill({ label }: { label: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.primary, borderRadius: radius.pill }]}>
      <AppText style={[styles.pillText, { color: colors.onPrimary }]}>{label}</AppText>
    </View>
  );
}

export function StatusIcon({ name, tone }: { name: IconName; tone: 'success' | 'textMuted' | 'danger' }) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={24} color={colors[tone]} accessible={false} />;
}

/** Fortschrittsbalken: Schritt x von y. */
export function StepBars({ index, total }: { index: number; total: number }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  if (total < 2) return null;
  return (
    <View
      accessibilityRole="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      accessibilityLabel={t('onboarding.stepOf', { current: index + 1, total })}
      style={styles.bars}
    >
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[styles.bar, { backgroundColor: i <= index ? colors.primary : colors.border }]} />
      ))}
      <AppText variant="muted">{`${index + 1}/${total}`}</AppText>
    </View>
  );
}

/** Nummerierte Anweisung, optional mit Knopf oder Eingabefeld darunter. */
export function GuideStep({
  n,
  title,
  body,
  children,
}: {
  n: number;
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.guide}>
      <View style={[styles.number, { backgroundColor: colors.primary }]}>
        <AppText style={[styles.numberText, { color: colors.onPrimary }]}>{n}</AppText>
      </View>
      <View style={[styles.flex, styles.guideBody]}>
        <AppText variant="label" style={styles.guideTitle}>
          {title}
        </AppText>
        {body ? <AppText variant="muted">{body}</AppText> : null}
        {children}
      </View>
    </View>
  );
}

export function LinkButton({ label, url }: { label: string; url: string }) {
  return <Button size="sm" variant="secondary" label={`${label} ↗`} onPress={() => void Linking.openURL(url)} />;
}

/** Wert zum Kopieren (z. B. Weiterleitungs-Adresse), damit niemand abtippen muss. */
export function CopyValue({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  return (
    <View style={styles.copy}>
      <AppText variant="muted" selectable>
        {value}
      </AppText>
      <Button
        size="sm"
        variant="secondary"
        label={copied ? t('connect.copied') : label}
        onPress={() => void Clipboard.setStringAsync(value).then(() => setCopied(true))}
      />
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
    if (text) onChange(text.trim());
  };
  return (
    <View style={styles.copy}>
      <TextField
        label={label}
        value={value}
        onChangeText={(v) => onChange(v.trim())}
        secureTextEntry={secret}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        error={error}
      />
      <Button size="sm" variant="secondary" label={t('connect.paste')} onPress={() => void paste()} />
    </View>
  );
}

export function Notice({ icon, text }: { icon: IconName; text: string }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.notice, { backgroundColor: colors.surfaceRaised, borderRadius: radius.md }]}>
      <Ionicons name={icon} size={20} color={colors.accentCyan} accessible={false} />
      <AppText variant="muted" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

export function HeroIcon({ name, tone }: { name: IconName; tone: 'text' | 'success' | 'danger' }) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.hero, { backgroundColor: colors.surfaceRaised, borderRadius: radius.xl }]}>
      <Ionicons name={name} size={46} color={colors[tone]} accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1.5, padding: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 14, paddingVertical: 8 },
  pillText: { fontSize: 14, fontWeight: '700', lineHeight: 18 },
  bars: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  guide: { flexDirection: 'row', gap: 12 },
  guideBody: { gap: 6, alignItems: 'stretch' },
  guideTitle: { paddingTop: 4, fontSize: 16 },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 14, fontWeight: '700', lineHeight: 18 },
  copy: { gap: 8 },
  notice: { flexDirection: 'row', gap: 10, padding: 14 },
  hero: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginVertical: 16,
  },
});
