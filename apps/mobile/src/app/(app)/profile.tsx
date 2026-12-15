import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useProfile, useSaveProfile } from '@/features/profile/api';
import { SECTIONS } from '@/features/profile/ProfileSections';
import { fromProfileRow, type ProfileRow } from '@/features/profile/schema';
import { useProfileForm } from '@/features/profile/useProfileForm';

export default function ProfileScreen() {
  const profile = useProfile();
  if (profile.isPending) return <LoadingState />;
  if (profile.isError) return <ErrorState onRetry={() => void profile.refetch()} />;
  return <ProfileForm row={profile.data} />;
}

function ProfileForm({ row }: { row: ProfileRow | null }) {
  const { t } = useTranslation();
  const save = useSaveProfile();
  const form = useProfileForm(fromProfileRow(row));
  const [showSaved, setShowSaved] = useState(false);

  useEffect(() => {
    if (!showSaved) return;
    const id = setTimeout(() => setShowSaved(false), 3000);
    return () => clearTimeout(id);
  }, [showSaved]);

  const onSave = () => {
    const result = form.validate();
    if (result.ok) save.mutate({ data: result.data }, { onSuccess: () => setShowSaved(true) });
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
    </Screen>
  );
}
