import { useId } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  hint?: string;
  /** Zeichenlimit mit Zähler. Anders als maxLength wird eingefügter Text nicht stillschweigend abgeschnitten. */
  limit?: number;
};

export function TextField({ label, error, hint, multiline, limit, ...rest }: Props) {
  const { colors, radius } = useTheme();
  const id = useId();
  const length = rest.value?.length ?? 0;
  const over = limit !== undefined && length > limit;
  return (
    <View style={styles.wrap}>
      <AppText variant="label" nativeID={id}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        accessibilityHint={error ?? hint}
        aria-invalid={!!error}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error || over ? colors.danger : colors.border,
            borderRadius: radius.sm,
            minHeight: multiline ? (limit ? 160 : 96) : 48,
            textAlignVertical: multiline ? 'top' : 'center',
          },
        ]}
        {...rest}
      />
      {limit !== undefined && length >= limit * 0.8 ? (
        <AppText variant={over ? 'error' : 'muted'} style={styles.counter}>
          {`${length} / ${limit}`}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="error" accessibilityLiveRegion="polite" role="alert">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="muted">{hint}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  counter: { textAlign: 'right' },
  input: {
    borderWidth: 1.5,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
});
