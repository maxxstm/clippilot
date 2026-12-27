import { StyleSheet, View } from 'react-native';

import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon } from './Icon';

/** Nummer eines Schritts: offen (Rahmen), aktiv (Akzent), erledigt (Haken). */
export function StepNumber({ n, state = 'open' }: { n: number; state?: 'open' | 'active' | 'done' }) {
  const { colors } = useTheme();
  return (
    <View
      aria-hidden
      style={[
        styles.circle,
        transition,
        state === 'open' && { borderWidth: 1.5, borderColor: colors.borderStrong },
        state === 'active' && { backgroundColor: colors.contrast },
        state === 'done' && { backgroundColor: colors.successSoft },
      ]}
    >
      {state === 'done' ? (
        <Icon name="checkmark" size={17} tone="success" />
      ) : (
        <AppText variant="caption" tone={state === 'active' ? 'onContrast' : 'textMuted'} style={styles.text}>
          {n}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 14 },
});
