import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { useProfile, useSaveProfile } from '@/features/profile/api';
import { SECTION_FIELDS, SECTIONS } from '@/features/profile/ProfileSections';
import { fromProfileRow } from '@/features/profile/schema';
import { useProfileForm } from '@/features/profile/useProfileForm';
import { useTheme } from '@/theme/useTheme';

export default function OnboardingScreen() {
  const { t } = useTranslation();
  const profile = useProfile();
  const save = useSaveProfile();
  const form = useProfileForm(fromProfileRow(profile.data));
  const [step, setStep] = useState(0);
  const { colors } = useTheme();

  const current = SECTIONS[step];
  if (!current) return null;
  const isLast = step === SECTIONS.length - 1;
  const { Component } = current;

  const onNext = () => {
    const result = form.validate(SECTION_FIELDS[current.key]);
    if (!result.ok) return;
    if (!isLast) return setStep((s) => s + 1);
    const full = form.validate();
    if (full.ok) save.mutate({ data: full.data, completeOnboarding: true });
    // Nach Erfolg schaltet der Root-Navigator automatisch in die App (Profil-Cache wird aktualisiert).
  };

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <AppText variant="muted">
          {t('onboarding.stepOf', {
            current: step + 1,
            total: SECTIONS.length,
          })}
        </AppText>
        <AppText variant="title">{t(`onboarding.steps.${current.key}`)}</AppText>
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 1, max: SECTIONS.length, now: step + 1 }}
        style={{ flexDirection: 'row', gap: 6 }}
      >
        {SECTIONS.map((s, i) => (
          <View
            key={s.key}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i <= step ? colors.primary : colors.border,
            }}
          />
        ))}
      </View>

      <Component values={form.values} errors={form.errors} onChange={form.onChange} />

      {save.isError ? (
        <AppText variant="error" role="alert">
          {t('common.errorGeneric')}
        </AppText>
      ) : null}

      <View style={{ gap: 8, marginTop: 'auto' }}>
        <Button
          label={isLast ? (save.isPending ? t('onboarding.finishing') : t('onboarding.finish')) : t('common.next')}
          onPress={onNext}
          loading={save.isPending}
        />
        {step > 0 ? <Button variant="ghost" label={t('common.back')} onPress={() => setStep((s) => s - 1)} /> : null}
      </View>
    </Screen>
  );
}
