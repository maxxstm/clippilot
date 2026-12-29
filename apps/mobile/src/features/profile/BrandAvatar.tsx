import { Image, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

import type { BrandRow } from './schema';

/** Rundes Bild einer Nische: eigenes Bild, sonst Symbol, sonst Anfangsbuchstabe (D-103). */
export function BrandAvatar({
  brand,
  active,
  size = 44,
}: {
  brand: Pick<BrandRow, 'name' | 'icon' | 'avatar'>;
  active: boolean;
  size?: number;
}) {
  const { colors } = useTheme();
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (brand.avatar) return <Image testID="brand-image" source={{ uri: brand.avatar }} style={round} aria-hidden />;
  return (
    <View aria-hidden style={[styles.box, round, { backgroundColor: active ? colors.field : colors.surfaceRaised }]}>
      {brand.icon ? (
        <Icon name={brand.icon as IconName} size={Math.round(size * 0.52)} tone={active ? 'onField' : 'text'} />
      ) : (
        <AppText variant="heading" tone={active ? 'onField' : 'text'}>
          {brand.name.slice(0, 1).toUpperCase()}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } });
