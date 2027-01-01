import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Sheet } from '@/components/Sheet';
import { useMainAccount } from '@/features/connect/mainAccount';
import { invokeFunction } from '@/lib/functions';
import { useTheme } from '@/theme/useTheme';

import { useSetBrandLook } from './brands';
import { pickPicture, squarePicture } from './picture';
import type { BrandRow } from './schema';

const ICONS: IconName[] = [
  'rocket',
  'bulb',
  'code-slash',
  'sparkles',
  'cash',
  'trending-up',
  'barbell',
  'restaurant',
  'airplane',
  'camera',
  'videocam',
  'mic',
  'musical-notes',
  'game-controller',
  'book',
  'school',
  'briefcase',
  'cart',
  'heart',
  'leaf',
  'paw',
  'car-sport',
  'home',
  'flame',
];

/** Symbol, eigenes Bild oder das Profilbild eines verbundenen Kontos für eine Nische wählen (D-103). */
export function BrandLookSheet({ brand, onClose }: { brand: BrandRow; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const save = useSetBrandLook();
  const { mainId, connected } = useMainAccount();
  // Web und iPhone haben eine Bildauswahl (`picture.ts`, `picture.ios.ts`), Android noch nicht
  const canPick = Platform.OS !== 'android';
  // Main-Account zuerst
  const accounts = canPick ? [...connected].sort((a, b) => Number(b.id === mainId) - Number(a.id === mainId)) : [];

  const set = (icon: string | null, avatar: string | null) =>
    save.mutate({ id: brand.id, icon, avatar }, { onSuccess: onClose });
  const picture = useMutation({
    mutationFn: async (accountId?: string) => {
      if (!accountId) {
        const file = await pickPicture();
        return file ? squarePicture(file) : undefined;
      }
      const { image } = await invokeFunction<{ image: string | null }>('social-connect', {
        action: 'avatar',
        accountId,
      });
      return image ? squarePicture(image) : null;
    },
    onSuccess: (image) => {
      if (image) set(null, image);
    },
  });
  const busy = picture.isPending || save.isPending;
  const chosen = brand.avatar ? '' : (brand.icon ?? null);

  return (
    <Sheet
      title={t('brands.look.title')}
      closeLabel={t('brands.look.close')}
      onClose={onClose}
      testID="brand-look-sheet"
    >
      {picture.isError || save.isError ? (
        <AppText variant="error" role="alert">
          {t('brands.look.error')}
        </AppText>
      ) : picture.data === null ? (
        <AppText variant="muted" role="status">
          {t('brands.look.noPicture')}
        </AppText>
      ) : null}
      <View style={styles.group}>
        <AppText variant="label">{t('brands.look.icons')}</AppText>
        <View style={styles.grid}>
          {[null, ...ICONS].map((icon, i) => {
            const selected = chosen === icon;
            return (
              <Pressable
                key={icon ?? 'initial'}
                testID={`brand-icon-${icon ?? 'initial'}`}
                accessibilityRole="button"
                accessibilityLabel={icon ? t('brands.look.iconLabel', { number: i }) : t('brands.look.initial')}
                aria-pressed={selected}
                disabled={busy}
                onPress={() => set(icon, null)}
                style={({ pressed }) => [
                  styles.cell,
                  {
                    borderRadius: radius.md,
                    backgroundColor: selected ? colors.primary : colors.surfaceRaised,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                {icon ? (
                  <Icon name={icon} size={24} tone="text" />
                ) : (
                  <AppText variant="heading">{brand.name.slice(0, 1).toUpperCase()}</AppText>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>
      {canPick ? (
        <Button
          label={t('brands.look.upload')}
          icon="image-outline"
          variant="secondary"
          disabled={busy}
          onPress={() => picture.mutate(undefined)}
        />
      ) : null}
      {accounts.length ? (
        <View style={styles.group}>
          <AppText variant="label">{t('brands.look.fromAccount')}</AppText>
          {accounts.map((a) => (
            <Button
              key={a.id}
              testID={`brand-account-${a.platform}`}
              label={[
                t(`platforms.${a.platform as 'instagram'}`),
                a.display_name,
                a.id === mainId ? t('mainAccount.name') : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              icon="person-circle-outline"
              variant="secondary"
              loading={picture.isPending && picture.variables === a.id}
              disabled={busy}
              onPress={() => picture.mutate(a.id)}
            />
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
});
