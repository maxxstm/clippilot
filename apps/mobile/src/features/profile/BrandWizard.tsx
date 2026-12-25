import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/ChipGroup';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { BrandLimitError, useCreateBrand } from '@/features/profile/brands';
import { emptyProfileForm, PROFILE_LIMITS, type Platform, type ProfileFormValues } from '@/features/profile/schema';
import { useProfileForm } from '@/features/profile/useProfileForm';
import { useTheme } from '@/theme/useTheme';

/** 4 kurze Fragen (Plan 2026-12-16). Danach entsteht die erste Marke; Details später im Profil. */
const STEPS = ['niche', 'audience', 'platforms', 'frequency'] as const;
type Step = (typeof STEPS)[number];
const STEP_FIELDS: Record<Step, (keyof ProfileFormValues)[]> = {
  niche: ['niche'],
  audience: ['audienceDescription'],
  platforms: ['platforms'],
  frequency: ['frequency'],
};
const MAIN_PLATFORMS: Platform[] = ['instagram', 'tiktok', 'youtube', 'snapchat'];
const FREQUENCIES = ['2', '3', '5', '7'];
const NICHE_SUGGESTIONS = ['Fitness', 'Food', 'Business', 'Beauty', 'Reisen', 'Finanzen', 'Tech'];

/** 4-Fragen-Assistent für eine neue Marke; beim ersten Mal ist er das Onboarding. */
export function BrandWizard({ completeOnboarding, onDone }: { completeOnboarding?: boolean; onDone?: () => void }) {
  const { t } = useTranslation();
  const create = useCreateBrand();
  const form = useProfileForm({ ...emptyProfileForm, platforms: MAIN_PLATFORMS.filter((p) => p !== 'snapchat') });
  const [index, setIndex] = useState(0);
  const { colors, radius } = useTheme();

  const step = STEPS[index] ?? 'niche';
  const isLast = index === STEPS.length - 1;
  const { values, errors, onChange } = form;
  const errorText = (k: keyof ProfileFormValues) => (errors[k] ? t(`profile.errors.${errors[k]}`) : undefined);

  const onNext = () => {
    if (!form.validate(STEP_FIELDS[step]).ok) return;
    if (!isLast) return setIndex((i) => i + 1);
    const full = form.validate();
    // Nach Erfolg schaltet der Root-Navigator automatisch in die App.
    if (full.ok) create.mutate({ data: full.data, completeOnboarding }, { onSuccess: () => onDone?.() });
  };

  return (
    <Screen>
      <AppText variant="eyebrow">{completeOnboarding ? t('onboarding.title') : t('brands.newTitle')}</AppText>
      <View
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 1, max: STEPS.length, now: index + 1 }}
        accessibilityLabel={t('onboarding.stepOf', { current: index + 1, total: STEPS.length })}
        style={styles.progress}
      >
        {STEPS.map((s, i) => (
          <View key={s} style={[styles.bar, { backgroundColor: i <= index ? colors.primary : colors.border }]} />
        ))}
      </View>
      <View style={{ gap: 6 }}>
        <AppText variant="display">{t(`onboarding.steps.${step}`)}</AppText>
        <AppText variant="muted">{t(`onboarding.hints.${step}`)}</AppText>
      </View>

      {step === 'niche' ? (
        <View style={{ gap: 16 }}>
          <TextField
            label={t('profile.fields.niche')}
            placeholder={t('profile.fields.nichePlaceholder')}
            value={values.niche}
            onChangeText={(v) => onChange('niche', v)}
            error={errorText('niche')}
            multiline
            limit={PROFILE_LIMITS.niche}
            autoFocus
          />
          <ChipGroup
            label={t('onboarding.nicheSuggestions')}
            multiple={false}
            options={NICHE_SUGGESTIONS.map((n) => ({ value: n, label: n }))}
            selected={[values.niche]}
            onToggle={(n) => onChange('niche', n)}
          />
        </View>
      ) : null}

      {step === 'audience' ? (
        <TextField
          label={t('profile.fields.audienceDescription')}
          placeholder={t('profile.fields.audienceDescriptionPlaceholder')}
          value={values.audienceDescription}
          onChangeText={(v) => onChange('audienceDescription', v)}
          error={errorText('audienceDescription')}
          multiline
          limit={PROFILE_LIMITS.audienceDescription}
          autoFocus
        />
      ) : null}

      {step === 'platforms' ? (
        <View style={{ gap: 12 }} accessibilityLabel={t('profile.fields.platforms')}>
          {MAIN_PLATFORMS.map((p) => {
            const active = values.platforms.includes(p);
            return (
              <Pressable
                key={p}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={t(`platforms.${p}`)}
                onPress={() =>
                  onChange('platforms', active ? values.platforms.filter((x) => x !== p) : [...values.platforms, p])
                }
                style={[
                  styles.option,
                  {
                    borderRadius: radius.lg,
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.surfaceRaised : colors.surface,
                  },
                ]}
              >
                <AppText variant="heading">{t(`platforms.${p}`)}</AppText>
                <View
                  style={[
                    styles.check,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primary : 'transparent',
                    },
                  ]}
                >
                  {active ? <AppText style={{ color: colors.onPrimary, fontWeight: '800' }}>✓</AppText> : null}
                </View>
              </Pressable>
            );
          })}
          {errorText('platforms') ? (
            <AppText variant="error" role="alert">
              {errorText('platforms')}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {step === 'frequency' ? (
        <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('profile.fields.frequency')}>
          {FREQUENCIES.map((f) => {
            const active = values.frequency === f;
            return (
              <Pressable
                key={f}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => onChange('frequency', f)}
                style={[
                  styles.tile,
                  {
                    borderRadius: radius.lg,
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.surfaceRaised : colors.surface,
                  },
                ]}
              >
                <AppText variant="display" style={{ color: active ? colors.primary : colors.text }}>
                  {f}
                </AppText>
                <AppText variant="muted">{t('onboarding.frequencyOption', { count: Number(f) })}</AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {create.isError ? (
        <AppText variant="error" role="alert">
          {create.error instanceof BrandLimitError ? t('brands.limitReached') : t('common.errorGeneric')}
        </AppText>
      ) : null}

      <View style={{ gap: 8, marginTop: 'auto' }}>
        <Button
          label={isLast ? (create.isPending ? t('onboarding.finishing') : t('onboarding.finish')) : t('common.next')}
          onPress={onNext}
          loading={create.isPending}
        />
        {index > 0 ? (
          <Button variant="ghost" label={t('common.back')} onPress={() => setIndex((i) => i - 1)} />
        ) : onDone ? (
          <Button variant="ghost" label={t('common.cancel')} onPress={onDone} />
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  option: {
    borderWidth: 1.5,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { borderWidth: 1.5, padding: 18, gap: 4, width: '47%', alignItems: 'flex-start' },
});
