import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { LoadingState } from '@/components/StateViews';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useActiveBrand, useDeleteBrand, useUpdateBrand } from '@/features/profile/brands';
import { SECTIONS, type SectionKey } from '@/features/profile/ProfileSections';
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
  const [tab, setTab] = useState<SectionKey>('basics');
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
    if (result.ok) return save.mutate({ id: row.id, data: result.data }, { onSuccess: () => setShowSaved(true) });
    // Fehler in einem anderen Bereich: dorthin wechseln, damit er sichtbar ist
    const bad = SECTIONS.find(({ fields }) => fields.some((f) => result.errors[f]));
    if (bad) setTab(bad.key);
  };
  const { Component } = SECTIONS.find((x) => x.key === tab) ?? SECTIONS[0]!;

  return (
    <Screen
      kind="stack"
      footer={
        <>
          <View accessibilityLiveRegion="polite">
            {save.isError ? (
              <AppText variant="error" role="alert" center style={styles.status}>
                {t('common.errorGeneric')}
              </AppText>
            ) : showSaved ? (
              <AppText variant="caption" tone="success" center style={styles.status}>
                {t('profile.saveSuccess')}
              </AppText>
            ) : null}
          </View>
          <Button
            label={save.isPending ? t('common.saving') : t('common.save')}
            onPress={onSave}
            loading={save.isPending}
          />
        </>
      }
    >
      <Segmented
        value={tab}
        onChange={setTab}
        options={SECTIONS.map(({ key, fields }) => ({
          value: key,
          label: t(`profile.sections.${key}`),
          alert: fields.some((f) => form.errors[f]),
        }))}
      />
      <Appear key={tab}>
        <Component values={form.values} errors={form.errors} onChange={form.onChange} />
      </Appear>
      {tab !== 'basics' ? null : (
        <Button
          size="sm"
          testID="delete-niche"
          icon="trash-outline"
          label={t('brands.delete')}
          variant="danger"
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
              if (router.canGoBack()) router.back();
              else router.replace('/settings');
            },
          })
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ status: { paddingBottom: 8 } });
