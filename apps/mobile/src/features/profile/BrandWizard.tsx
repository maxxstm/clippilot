import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ChipGroup } from '@/components/ChipGroup';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { StepProgress } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { firstIdeaKey } from '@/features/ideas/api';
import { BrandLimitError, useCreateBrand, useUpdateBrand } from '@/features/profile/brands';
import {
  CAMERA_STYLES,
  CONTENT_LANGUAGES,
  emptyProfileForm,
  fromBrandRow,
  GOALS,
  PROFILE_LIMITS,
  REGIONS,
  splitList,
  type BrandRow,
  type Platform,
  type ProfileFormValues,
} from '@/features/profile/schema';
import { useProfileForm } from '@/features/profile/useProfileForm';
import { platformIcon } from '@/features/platformIcons';
import { lightFor } from '@/theme/colors';

import { AddOwn } from './AddOwn';
import { useImportSetupText, useSuggestPainPoints } from './setupApi';
import { IMPORT_MAX } from './setupImport';
import {
  AGE_RANGES,
  GROUPS,
  PILLARS,
  selectedAges,
  toggleAge,
  toggleInList,
  TONES,
  topicOf,
  TOPICS,
} from './setupOptions';

/** Geführtes Setup in 6 Schritten (D-054): fast alles per Tipp, danach sofort die erste Idee. */
const STEPS = ['goal', 'niche', 'audience', 'pains', 'style', 'platforms'] as const;
type Step = (typeof STEPS)[number];
/** Mit Vorlage (D-076) bleibt nur, was jeder selbst entscheidet. Den Rest legt die Vorlage fest. */
const PRESET_STEPS: readonly Step[] = ['platforms'];
const STEP_FIELDS: Record<Step, (keyof ProfileFormValues)[]> = {
  goal: ['goal'],
  niche: ['niche'],
  audience: ['audienceDescription', 'audienceGroups', 'ageMin', 'ageMax'],
  pains: ['painPoints'],
  style: ['contentPillars', 'tone', 'extraNotes'],
  platforms: ['platforms', 'frequency'],
};
const GOAL_ICONS = {
  followers: 'trending-up',
  customers: 'people-outline',
  sales: 'cart-outline',
  authority: 'ribbon-outline',
} as const;
const MAIN_PLATFORMS: Platform[] = ['instagram', 'tiktok', 'youtube', 'snapchat'];
const FREQUENCIES = ['2', '3', '5', '7'];

type Props = {
  completeOnboarding?: boolean;
  /** Vorhandene Nische noch einmal durchgehen */
  brand?: BrandRow;
  /** Antworten einer Vorlage (D-073); gesetzt = verkürztes Setup */
  preset?: Partial<ProfileFormValues>;
  /** Schon bekannte Antworten, gelten vor denen der Vorlage */
  initial?: Partial<ProfileFormValues>;
  /** Zurück vor den ersten Schritt */
  onBack?: () => void;
  onDone?: () => void;
  /** Wohin nach dem Anlegen, wenn nicht dorthin, wo auch Schließen führt */
  onCreated?: () => void;
};

export function BrandWizard({ completeOnboarding, brand, preset, initial, onBack, onDone, onCreated }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const create = useCreateBrand();
  const update = useUpdateBrand();
  const form = useProfileForm(
    brand
      ? fromBrandRow(brand)
      : {
          ...emptyProfileForm,
          goal: 'followers',
          cameraStyle: 'both',
          platforms: ['instagram', 'tiktok', 'youtube'],
          ...preset,
          ...initial,
        },
  );
  const [index, setIndex] = useState(0);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);

  const steps = preset ? PRESET_STEPS : STEPS;
  const step = steps[index] ?? 'goal';
  const isLast = index === steps.length - 1;
  const busy = create.isPending || update.isPending;
  const failure = create.error ?? update.error;

  const onNext = () => {
    if (!form.validate(STEP_FIELDS[step]).ok) return;
    if (!isLast) return setIndex((i) => i + 1);
    const full = form.validate();
    if (!full.ok) {
      // z. B. zu langer importierter Text: zum ersten betroffenen Schritt springen
      const bad = steps.findIndex((s) => STEP_FIELDS[s].some((f) => full.errors[f]));
      if (bad >= 0) setIndex(bad);
      return;
    }
    if (brand) return update.mutate({ id: brand.id, data: full.data }, { onSuccess: () => onDone?.() });
    // Der Heute-Tab zeigt nach dem Onboarding zuerst groß die erste Idee
    if (completeOnboarding) queryClient.setQueryData(firstIdeaKey, true);
    // Nach Erfolg schaltet der Root-Navigator automatisch in die App.
    create.mutate({ data: full.data, completeOnboarding }, { onSuccess: () => (onCreated ?? onDone)?.() });
  };

  if (importing) {
    return (
      <ImportText
        onCancel={() => setImporting(false)}
        onImported={(values) => {
          form.reset({ ...form.values, ...values });
          setImported(true);
          setImporting(false);
        }}
      />
    );
  }

  const back = index > 0 ? () => setIndex((i) => i - 1) : (onBack ?? onDone);
  const closes = index === 0 && !onBack;
  return (
    // Neuer Schritt = neuer Bildschirm, damit er oben beginnt
    <Screen
      key={step}
      glow={lightFor(Math.floor(index / 2) + 1).scene[0]}
      footer={
        <>
          <Button
            label={
              !isLast
                ? t('common.next')
                : busy
                  ? t('onboarding.finishing')
                  : brand
                    ? t('common.save')
                    : t('setup.finish')
            }
            onPress={onNext}
            loading={busy}
          />
          {index === 0 && !preset ? (
            <Button variant="ghost" label={t('setup.import.open')} onPress={() => setImporting(true)} />
          ) : null}
        </>
      }
    >
      <View style={styles.bar}>
        {back ? (
          <IconButton
            icon={closes ? 'close' : 'chevron-back'}
            label={closes ? t('common.cancel') : t('common.back')}
            onPress={back}
          />
        ) : null}
        {steps.length > 1 ? (
          <>
            <View style={styles.flex}>
              <StepProgress index={index} total={steps.length} />
            </View>
            <AppText variant="caption">{`${index + 1}/${steps.length}`}</AppText>
          </>
        ) : (
          <AppText variant="label" tone="textMuted">
            {preset?.displayName}
          </AppText>
        )}
      </View>
      <Appear style={styles.step}>
        <PageHead title={t(`setup.steps.${step}`)} body={preset ? t('setup.presetHint') : t(`setup.hints.${step}`)} />
        {imported && index === 0 ? <Notice tone="success" text={t('setup.import.done')} /> : null}
        <StepBody step={step} form={form} />
        {failure ? (
          <Notice
            tone="danger"
            text={failure instanceof BrandLimitError ? t('brands.limitReached') : t('common.errorGeneric')}
          />
        ) : null}
      </Appear>
    </Screen>
  );
}

type FormApi = ReturnType<typeof useProfileForm>;

function StepBody({ step, form }: { step: Step; form: FormApi }) {
  switch (step) {
    case 'goal':
      return <GoalStep form={form} />;
    case 'niche':
      return <NicheStep form={form} />;
    case 'audience':
      return <AudienceStep form={form} />;
    case 'pains':
      return <PainStep form={form} />;
    case 'style':
      return <StyleStep form={form} />;
    case 'platforms':
      return <PlatformStep form={form} />;
  }
}

function useErrorText(form: FormApi) {
  const { t } = useTranslation();
  return (k: keyof ProfileFormValues) => (form.errors[k] ? t(`profile.errors.${form.errors[k]}`) : undefined);
}

function GoalStep({ form }: { form: FormApi }) {
  const { t } = useTranslation();
  return (
    <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('setup.steps.goal')}>
      {GOALS.map((g) => (
        <ChoiceRow
          key={g}
          icon={GOAL_ICONS[g]}
          title={t(`setup.goals.${g}`)}
          subtitle={t(`setup.goalHints.${g}`)}
          selected={form.values.goal === g}
          onPress={() => form.onChange('goal', g)}
        />
      ))}
    </View>
  );
}

function NicheStep({ form }: { form: FormApi }) {
  const { t } = useTranslation();
  const error = useErrorText(form);
  const { niche } = form.values;
  const topics = TOPICS.map(([v]) => ({ value: v, label: t(`setup.topics.${v}`) }));
  const isPreset = topics.some((o) => o.label === niche.trim());
  const active = topics.find((o) => o.label === niche.trim())?.value ?? topicOf(niche);
  return (
    <View style={styles.section}>
      <ChipGroup
        label={t('setup.topic')}
        multiple={false}
        options={topics}
        selected={active ? [active] : []}
        // Eigenen Text nie überschreiben
        onToggle={(v) => {
          if (!niche.trim() || isPreset) form.onChange('niche', t(`setup.topics.${v}`));
        }}
      />
      <TextField
        label={t('setup.ownWords')}
        placeholder={t('setup.nichePlaceholder')}
        value={niche}
        onChangeText={(v) => form.onChange('niche', v)}
        error={error('niche')}
        multiline
        limit={PROFILE_LIMITS.niche}
      />
    </View>
  );
}

function AudienceStep({ form }: { form: FormApi }) {
  const { t } = useTranslation();
  const error = useErrorText(form);
  const { values, onChange } = form;
  const groups = splitList(values.audienceGroups);
  const presets = GROUPS.map((g) => t(`setup.groups.${g}`));
  // „Zielgruppe fehlt“ gehört zu den Chips: Das freie Feld liegt auf dem Handy unter dem Bildrand
  const missing = values.audienceDescription.trim().length < 3 ? error('audienceDescription') : undefined;
  const options = [...presets, ...groups.filter((g) => !presets.includes(g))];
  return (
    <View style={styles.section}>
      <ChipGroup
        label={t('setup.age')}
        options={AGE_RANGES.map((r) => ({ value: r.label as string, label: r.label }))}
        selected={selectedAges(values)}
        error={error('ageMin') ?? error('ageMax')}
        onToggle={(label) => {
          const next = toggleAge(values, label);
          onChange('ageMin', next.ageMin);
          onChange('ageMax', next.ageMax);
        }}
      />
      <ChipGroup
        label={t('setup.who')}
        options={options.map((o) => ({ value: o, label: o }))}
        selected={groups}
        error={missing ?? error('audienceGroups')}
        onToggle={(g) => {
          onChange('audienceGroups', toggleInList(values.audienceGroups, g));
          // Ein Fehler "Zielgruppe fehlt" ist damit erledigt
          onChange('audienceDescription', values.audienceDescription);
        }}
      />
      <ChipGroup
        label={t('setup.region')}
        multiple={false}
        options={REGIONS.map((r) => ({ value: r, label: t(`setup.regions.${r}`) }))}
        selected={values.audienceRegion ? [values.audienceRegion] : []}
        onToggle={(r) => onChange('audienceRegion', r)}
      />
      <TextField
        label={`${t('setup.audienceMore')} (${t('common.optional')})`}
        placeholder={t('profile.fields.audienceDescriptionPlaceholder')}
        value={values.audienceDescription}
        onChangeText={(v) => onChange('audienceDescription', v)}
        error={missing ? undefined : error('audienceDescription')}
        multiline
        limit={PROFILE_LIMITS.audienceDescription}
      />
    </View>
  );
}

function PainStep({ form }: { form: FormApi }) {
  const { t } = useTranslation();
  const error = useErrorText(form);
  const { values, onChange } = form;
  const suggest = useSuggestPainPoints();
  const asked = useRef(false);
  const audience = [values.audienceGroups, values.audienceDescription].filter(Boolean).join('. ');
  // Beim Öffnen des Schritts einmal KI-Vorschläge holen; ohne KI bleiben die festen Vorschläge stehen
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    suggest.mutate({ niche: values.niche, audience });
  }, [suggest, values.niche, audience]);

  // Einmal gezeigte eigene Einträge bleiben sichtbar, auch wenn sie abgewählt werden
  const [own, setOwn] = useState(() => splitList(values.painPoints));
  const selected = splitList(values.painPoints);
  const fixed = t(`setup.pains.${topicOf(values.niche) ?? 'general'}`).split('|');
  const suggestions = suggest.data?.length ? suggest.data : suggest.isError ? fixed : [];
  const options = [...new Set([...own, ...selected, ...suggestions])];
  return (
    <View style={styles.section}>
      <View style={styles.list} accessibilityLabel={t('setup.steps.pains')}>
        {options.map((p) => (
          <ChoiceRow
            key={p}
            multiple
            title={p}
            selected={selected.includes(p)}
            onPress={() => {
              if (!own.includes(p) && !selected.includes(p)) setOwn((o) => [...o, p]);
              onChange('painPoints', toggleInList(values.painPoints, p));
            }}
          />
        ))}
      </View>
      {suggest.isPending ? (
        <AppText variant="muted" role="status">
          {t('setup.suggesting')}
        </AppText>
      ) : null}
      {error('painPoints') ? (
        <AppText variant="error" role="alert">
          {error('painPoints')}
        </AppText>
      ) : null}
      <AddOwn
        label={t('setup.addPain')}
        onAdd={(p) => {
          setOwn((o) => [...o, p]);
          if (!selected.includes(p)) onChange('painPoints', toggleInList(values.painPoints, p));
        }}
      />
    </View>
  );
}

function StyleStep({ form }: { form: FormApi }) {
  const { t } = useTranslation();
  const error = useErrorText(form);
  const { values, onChange } = form;
  const pillars = splitList(values.contentPillars);
  const presets = PILLARS.map((p) => t(`setup.pillars.${p}`));
  const [own, setOwn] = useState(() => pillars.filter((p) => !presets.includes(p)));
  const tones = TONES.map((v) => t(`setup.tones.${v}`));
  return (
    <View style={styles.section}>
      <ChipGroup
        label={t('setup.camera')}
        multiple={false}
        options={CAMERA_STYLES.map((c) => ({ value: c, label: t(`setup.cameras.${c}`) }))}
        selected={values.cameraStyle ? [values.cameraStyle] : []}
        onToggle={(c) => onChange('cameraStyle', c)}
      />
      <ChipGroup
        label={t('setup.pillarsLabel')}
        options={presets.map((p) => ({ value: p, label: p }))}
        selected={pillars}
        error={error('contentPillars')}
        onToggle={(p) => onChange('contentPillars', toggleInList(values.contentPillars, p))}
      />
      {own.map((p) => (
        <ChoiceRow
          key={p}
          multiple
          title={p}
          selected={pillars.includes(p)}
          onPress={() => onChange('contentPillars', toggleInList(values.contentPillars, p))}
        />
      ))}
      <AddOwn
        label={t('setup.addPillar')}
        onAdd={(p) => {
          if (!presets.includes(p)) setOwn((o) => [...new Set([...o, p])]);
          if (!pillars.includes(p)) onChange('contentPillars', toggleInList(values.contentPillars, p));
        }}
      />
      <ChipGroup
        label={t('profile.fields.tone')}
        multiple={false}
        options={[...tones, ...(values.tone && !tones.includes(values.tone) ? [values.tone] : [])].map((v) => ({
          value: v,
          label: v,
        }))}
        selected={[values.tone]}
        error={error('tone')}
        onToggle={(v) => onChange('tone', v)}
      />
      <TextField
        label={`${t('setup.notes')} (${t('common.optional')})`}
        placeholder={t('setup.notesPlaceholder')}
        value={values.extraNotes}
        onChangeText={(v) => onChange('extraNotes', v)}
        error={error('extraNotes')}
        multiline
        limit={PROFILE_LIMITS.extraNotes}
      />
    </View>
  );
}

function PlatformStep({ form }: { form: FormApi }) {
  const { t } = useTranslation();
  const error = useErrorText(form);
  const { values, onChange } = form;
  const platforms = [...MAIN_PLATFORMS, ...values.platforms.filter((p) => !MAIN_PLATFORMS.includes(p))];
  const frequencies = FREQUENCIES.includes(values.frequency) ? FREQUENCIES : [...FREQUENCIES, values.frequency];
  return (
    <View style={styles.section}>
      <ChipGroup
        label={t('profile.fields.platforms')}
        options={platforms.map((p) => ({ value: p, label: t(`platforms.${p}`), icon: platformIcon(p) }))}
        selected={values.platforms}
        error={error('platforms')}
        onToggle={(p) =>
          onChange(
            'platforms',
            values.platforms.includes(p) ? values.platforms.filter((x) => x !== p) : [...values.platforms, p],
          )
        }
      />
      <ChipGroup
        label={t('profile.fields.frequency')}
        multiple={false}
        options={frequencies
          .filter(Boolean)
          .map((f) => ({ value: f, label: f === '7' ? t('setup.daily') : t('setup.perWeek', { count: Number(f) }) }))}
        selected={[values.frequency]}
        error={error('frequency')}
        onToggle={(f) => onChange('frequency', f)}
      />
      <ChipGroup
        label={t('profile.fields.language')}
        multiple={false}
        options={CONTENT_LANGUAGES.map((l) => ({ value: l, label: t(`profile.languages.${l}`) }))}
        selected={[values.language]}
        onToggle={(l) => onChange('language', l)}
      />
    </View>
  );
}

/** Abkürzung: fertigen Text einfügen, die App verteilt ihn auf die Schritte. */
function ImportText({
  onCancel,
  onImported,
}: {
  onCancel: () => void;
  onImported: (values: Partial<ProfileFormValues>) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const run = useImportSetupText();
  const length = text.trim().length;
  return (
    <Screen
      footer={
        <Button
          icon="sparkles-outline"
          label={run.isPending ? t('setup.import.running') : t('setup.import.submit')}
          loading={run.isPending}
          disabled={length < 20 || length > IMPORT_MAX}
          onPress={() => run.mutate(text.trim(), { onSuccess: onImported })}
        />
      }
    >
      <View style={styles.bar}>
        <IconButton icon="chevron-back" label={t('common.back')} onPress={onCancel} />
      </View>
      <PageHead title={t('setup.import.title')} body={t('setup.import.body')} />
      <TextField
        hideLabel
        label={t('setup.import.label')}
        value={text}
        onChangeText={setText}
        multiline
        minHeight={260}
        limit={IMPORT_MAX}
        autoFocus
      />
      {run.isError ? <Notice tone="danger" text={t('setup.import.failed')} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44 },
  flex: { flex: 1 },
  step: { gap: 28 },
  section: { gap: 26 },
  list: { gap: 10 },
});
