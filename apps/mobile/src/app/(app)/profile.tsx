import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { LoadingState } from '@/components/StateViews';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useActiveBrand, useDeleteBrand, useUpdateBrand } from '@/features/profile/brands';
import { SECTIONS } from '@/features/profile/ProfileSections';
import { fromBrandRow, type BrandRow } from '@/features/profile/schema';
import { useProfileForm } from '@/features/profile/useProfileForm';

/** Marke bearbeiten (Nische, Zielgruppe, Stil). Ideen richten sich nach der aktiven Marke. */
export default function ProfileScreen() {
  const { brand, isPending } = useActiveBrand();
  const gone = !isPending && !brand;
  // Keine Nische mehr (z. B. gerade gelöscht): Seite schließen, im Heute-Tab kann man eine neue anlegen
  useEffect(() => {
    if (!gone) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [gone]);
  if (!brand) return <LoadingState />;
  return <ProfileForm key={brand.id} row={brand} />;
}

function ProfileForm({ row }: { row: BrandRow }) {
  const { t } = useTranslation();
  const save = useUpdateBrand();
  const form = useProfileForm(fromBrandRow(row));
  const [showSaved, setShowSaved] = useState(false);
  const remove = useDeleteBrand();
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!showSaved) return;
    const id = setTimeout(() => setShowSaved(false), 3000);
    return () => clearTimeout(id);
  }, [showSaved]);

  const onSave = () => {
    const result = form.validate();
    if (result.ok) save.mutate({ id: row.id, data: result.data }, { onSuccess: () => setShowSaved(true) });
  };

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <AppText variant="muted">{t('profile.intro')}</AppText>
      {SECTIONS.map(({ key, Component }) => (
        <View key={key} style={{ gap: 12, marginTop: 8 }}>
          <AppText variant="heading">{t(`profile.sections.${key}`)}</AppText>
          <Component values={form.values} errors={form.errors} onChange={form.onChange} />
        </View>
      ))}
      <View accessibilityLiveRegion="polite">
        {save.isError ? (
          <AppText variant="error" role="alert">
            {t('common.errorGeneric')}
          </AppText>
        ) : showSaved ? (
          <AppText variant="muted">{t('profile.saveSuccess')}</AppText>
        ) : null}
      </View>
      <Button
        label={save.isPending ? t('common.saving') : t('common.save')}
        onPress={onSave}
        loading={save.isPending}
      />
      {row.is_demo ? null : (
        <Button
          testID="delete-niche"
          label={t('brands.delete')}
          variant="ghost"
          onPress={() => setConfirmDelete(true)}
        />
      )}
      <ConfirmDialog
        visible={confirmDelete}
        title={t('brands.deleteTitle')}
        body={t('brands.deleteBody')}
        confirmLabel={t('brands.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() =>
          remove.mutate(row.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              router.back();
            },
          })
        }
      />
    </Screen>
  );
}
