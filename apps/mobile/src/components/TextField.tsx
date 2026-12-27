import { useId, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { touch, transition, type, web } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  hint?: string;
  /** Beschriftung nur für Screenreader, wenn die Überschrift darüber schon dasselbe sagt */
  hideLabel?: boolean;
  /** Zeichenlimit mit Zähler. Anders als maxLength wird eingefügter Text nicht stillschweigend abgeschnitten. */
  limit?: number;
  /** Mindesthöhe mehrzeiliger Felder; das Feld wächst im Browser mit dem Text. */
  minHeight?: number;
};

/** Eingabefeld. Als einziges Element der App weiß, damit sofort klar ist, wo man etwas ausfüllt (D-059). */
export function TextField({
  label,
  error,
  hint,
  hideLabel,
  multiline,
  limit,
  minHeight = 92,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const { colors, radius } = useTheme();
  const id = useId();
  const [focused, setFocused] = useState(false);
  const length = rest.value?.length ?? 0;
  const over = limit !== undefined && length > limit;
  return (
    <View style={styles.wrap}>
      {hideLabel ? null : (
        <AppText variant="label" nativeID={id} style={styles.label}>
          {label}
        </AppText>
      )}
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={hideLabel ? undefined : id}
        accessibilityHint={error ?? hint}
        aria-invalid={!!error}
        placeholderTextColor={colors.onFieldMuted}
        selectionColor={colors.primary}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          type.body,
          styles.input,
          transition,
          multiline ? web({ fieldSizing: 'content', maxHeight: 360 }) : null,
          web({ outlineStyle: 'none' }),
          {
            color: colors.onField,
            backgroundColor: colors.field,
            borderColor: error || over ? colors.danger : focused ? colors.primary : colors.field,
            borderRadius: radius.md,
            minHeight: multiline ? minHeight : touch + 4,
            textAlignVertical: multiline ? 'top' : 'center',
          },
        ]}
        {...rest}
      />
      {limit !== undefined && length >= limit * 0.8 ? (
        <AppText variant={over ? 'error' : 'caption'} style={styles.counter}>
          {`${length} / ${limit}`}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="error" accessibilityLiveRegion="polite" role="alert">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption">{hint}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 15 },
  counter: { textAlign: 'right' },
  input: { borderWidth: 2, paddingHorizontal: 16, paddingVertical: 13 },
});
