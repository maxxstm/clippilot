import { router, type NativeStackHeaderProps } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { AppText } from './AppText';
import { IconButton } from './Button';

/** Kopfzeile der Unterseiten. Ohne Verlauf (z. B. nach der Rückkehr von Instagram) führt Zurück ins Profil. */
export function AppHeader({ options, navigation }: NativeStackHeaderProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const back = () => (navigation.canGoBack() ? navigation.goBack() : router.replace('/settings'));
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: colors.background }}>
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label={t('common.back')} onPress={back} />
        <AppText variant="label" numberOfLines={1} accessibilityRole="header" aria-level={1} style={styles.title}>
          {options.title ?? ''}
        </AppText>
        <View style={styles.side}>{options.headerRight?.({ canGoBack: true })}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    maxWidth: layout.column,
    alignSelf: 'center',
    paddingHorizontal: 14,
    height: 60,
  },
  title: { flex: 1, textAlign: 'center' },
  side: { width: 44 },
});
