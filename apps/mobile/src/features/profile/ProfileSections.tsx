import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ChipGroup } from '@/components/ChipGroup';
import { TextField } from '@/components/TextField';
import { platformIcon } from '@/features/platformIcons';

import {
  CAMERA_STYLES,
  CONTENT_LANGUAGES,
  GOALS,
  PLATFORMS,
  PROFILE_LIMITS,
  REGIONS,
  TONE_PRESETS,
  type FieldErrors,
  type ProfileFormValues,
  type TonePreset,
} from './schema';

export type SectionProps = {
  values: ProfileFormValues;
  errors: FieldErrors;
  onChange: <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => void;
};

/** Felder je Abschnitt, damit ein Fehler zum richtigen Bereich führt. */
const SECTION_FIELDS = {
  basics: ['displayName', 'goal', 'niche'],
  audience: ['audienceGroups', 'audienceRegion', 'audienceDescription', 'ageMin', 'ageMax', 'interests', 'painPoints'],
  style: ['cameraStyle', 'contentPillars', 'extraNotes', 'tone', 'platforms', 'frequency', 'language'],
} as const satisfies Record<string, readonly (keyof ProfileFormValues)[]>;

export type SectionKey = keyof typeof SECTION_FIELDS;

function useErrorText(errors: FieldErrors) {
  const { t } = useTranslation();
  return (key: keyof ProfileFormValues) => {
    const e = errors[key];
    return e ? t(`profile.errors.${e}`) : undefined;
  };
}

export function BasicsSection({ values, errors, onChange }: SectionProps) {
  const { t } = useTranslation();
  const err = useErrorText(errors);
  return (
    <View style={styles.section}>
      <TextField
        label={`${t('profile.fields.displayName')} (${t('common.optional')})`}
        placeholder={t('profile.fields.displayNamePlaceholder')}
        value={values.displayName}
        onChangeText={(v) => onChange('displayName', v)}
        error={err('displayName')}
        autoComplete="name"
        maxLength={PROFILE_LIMITS.displayName}
      />
      <ChipGroup
        label={t('setup.goal')}
        multiple={false}
        options={GOALS.map((g) => ({ value: g, label: t(`setup.goals.${g}`) }))}
        selected={values.goal ? [values.goal] : []}
        onToggle={(g) => onChange('goal', g)}
      />
      <TextField
        label={t('profile.fields.niche')}
        placeholder={t('profile.fields.nichePlaceholder')}
        value={values.niche}
        onChangeText={(v) => onChange('niche', v)}
        error={err('niche')}
        multiline
        limit={PROFILE_LIMITS.niche}
      />
    </View>
  );
}

export function AudienceSection({ values, errors, onChange }: SectionProps) {
  const { t } = useTranslation();
  const err = useErrorText(errors);
  return (
    <View style={styles.section}>
      <TextField
        label={t('profile.fields.audienceDescription')}
        placeholder={t('profile.fields.audienceDescriptionPlaceholder')}
        value={values.audienceDescription}
        onChangeText={(v) => onChange('audienceDescription', v)}
        error={err('audienceDescription')}
        multiline
        limit={PROFILE_LIMITS.audienceDescription}
      />
      <TextField
        label={`${t('setup.who')} (${t('common.optional')})`}
        placeholder={t('setup.whoPlaceholder')}
        value={values.audienceGroups}
        onChangeText={(v) => onChange('audienceGroups', v)}
        error={err('audienceGroups')}
        multiline
      />
      <ChipGroup
        label={t('setup.region')}
        multiple={false}
        options={REGIONS.map((r) => ({ value: r, label: t(`setup.regions.${r}`) }))}
        selected={values.audienceRegion ? [values.audienceRegion] : []}
        onToggle={(r) => onChange('audienceRegion', r)}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label={t('profile.fields.ageMin')}
            value={values.ageMin}
            onChangeText={(v) => onChange('ageMin', v.replace(/\D/g, ''))}
            error={err('ageMin')}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
          />
        </View>
        <View style={styles.flex}>
          <TextField
            label={t('profile.fields.ageMax')}
            value={values.ageMax}
            onChangeText={(v) => onChange('ageMax', v.replace(/\D/g, ''))}
            error={err('ageMax')}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={3}
          />
        </View>
      </View>
      <TextField
        label={`${t('profile.fields.interests')} (${t('common.optional')})`}
        placeholder={t('profile.fields.interestsPlaceholder')}
        value={values.interests}
        onChangeText={(v) => onChange('interests', v)}
        error={err('interests')}
        multiline
      />
      <TextField
        label={`${t('profile.fields.painPoints')} (${t('common.optional')})`}
        placeholder={t('profile.fields.painPointsPlaceholder')}
        value={values.painPoints}
        onChangeText={(v) => onChange('painPoints', v)}
        error={err('painPoints')}
        multiline
      />
    </View>
  );
}

export function StyleSection({ values, errors, onChange }: SectionProps) {
  const { t } = useTranslation();
  const err = useErrorText(errors);
  const toneLabels = TONE_PRESETS.map((v) => ({
    value: v,
    label: t(`profile.tones.${v}`),
  }));
  const selectedTone = toneLabels.filter((o) => o.label === values.tone).map((o) => o.value);
  return (
    <View style={styles.section}>
      <ChipGroup
        label={t('setup.camera')}
        multiple={false}
        options={CAMERA_STYLES.map((c) => ({ value: c, label: t(`setup.cameras.${c}`) }))}
        selected={values.cameraStyle ? [values.cameraStyle] : []}
        onToggle={(c) => onChange('cameraStyle', c)}
      />
      <TextField
        label={`${t('setup.pillarsLabel')} (${t('common.optional')})`}
        placeholder={t('setup.pillarsPlaceholder')}
        value={values.contentPillars}
        onChangeText={(v) => onChange('contentPillars', v)}
        error={err('contentPillars')}
        multiline
      />
      <ChipGroup<TonePreset>
        label={t('profile.fields.tone')}
        multiple={false}
        options={toneLabels}
        selected={selectedTone}
        onToggle={(v) => onChange('tone', t(`profile.tones.${v}`))}
      />
      <TextField
        label={t('profile.fields.toneOwn')}
        placeholder={t('profile.fields.tonePlaceholder')}
        value={values.tone}
        onChangeText={(v) => onChange('tone', v)}
        error={err('tone')}
        multiline
        limit={PROFILE_LIMITS.tone}
      />
      <ChipGroup
        label={t('profile.fields.platforms')}
        options={PLATFORMS.map((p) => ({
          value: p,
          label: t(`platforms.${p}`),
          icon: platformIcon(p),
        }))}
        selected={values.platforms}
        error={err('platforms')}
        onToggle={(p) =>
          onChange(
            'platforms',
            values.platforms.includes(p) ? values.platforms.filter((x) => x !== p) : [...values.platforms, p],
          )
        }
      />
      <TextField
        label={t('profile.fields.frequency')}
        value={values.frequency}
        onChangeText={(v) => onChange('frequency', v.replace(/\D/g, ''))}
        error={err('frequency')}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={2}
      />
      <ChipGroup
        label={t('profile.fields.language')}
        multiple={false}
        options={CONTENT_LANGUAGES.map((l) => ({
          value: l,
          label: t(`profile.languages.${l}`),
        }))}
        selected={[values.language]}
        onToggle={(l) => onChange('language', l)}
      />
      <TextField
        label={`${t('setup.notes')} (${t('common.optional')})`}
        placeholder={t('setup.notesPlaceholder')}
        value={values.extraNotes}
        onChangeText={(v) => onChange('extraNotes', v)}
        error={err('extraNotes')}
        multiline
        limit={PROFILE_LIMITS.extraNotes}
      />
    </View>
  );
}

export const SECTIONS: {
  key: SectionKey;
  fields: readonly (keyof ProfileFormValues)[];
  Component: (p: SectionProps) => React.JSX.Element;
}[] = [
  { key: 'basics', fields: SECTION_FIELDS.basics, Component: BasicsSection },
  { key: 'audience', fields: SECTION_FIELDS.audience, Component: AudienceSection },
  { key: 'style', fields: SECTION_FIELDS.style, Component: StyleSection },
];

const styles = StyleSheet.create({
  section: { gap: 24 },
  row: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
});
