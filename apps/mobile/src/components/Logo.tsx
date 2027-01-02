import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { Icon } from './Icon';
import { Viewfinder } from './Viewfinder';

/** Wortmarke: Sucher im 9:16-Format mit Abspielzeichen. */
export function Logo() {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Viewfinder color={colors.primary} size={9} stroke={2.5} round={5} style={styles.mark}>
        <Icon name="play" size={13} tone="highlight" />
      </Viewfinder>
      <AppText variant="heading">Max Media AI</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  mark: { width: 24, height: 32, alignItems: 'center', justifyContent: 'center', paddingLeft: 2 },
});
