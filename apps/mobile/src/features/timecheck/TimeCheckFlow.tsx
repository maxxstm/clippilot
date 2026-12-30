import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ChipGroup } from '@/components/ChipGroup';
import { PageHead } from '@/components/PageHead';
import { StepProgress } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { LegalLinks } from '@/features/plans/LegalLinks';
import { lightFor } from '@/theme/colors';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import {
  AGE,
  CHOICES,
  DEFAULT_MINUTES,
  lifetime,
  parseAge,
  PARTS,
  span,
  VIDEOS_PER_WEEK,
  type TimeCheck,
} from './model';

const STEPS = ['age', 'videos', 'time', 'result'] as const;

/** Drei Fragen und die Zahl dahinter, direkt nach der Startanimation (D-106). Alles bleibt auf dem Gerät. */
export function TimeCheckFlow({ onDone, onLogin }: { onDone: (check: TimeCheck) => void; onLogin: () => void }) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0);
  const [age, setAge] = useState('');
  const [videos, setVideos] = useState<number>(5);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [missing, setMissing] = useState(false);
  const step = STEPS[index] ?? 'age';
  const years = parseAge(age);
  const check: TimeCheck = { age: years ?? AGE.min, videos, minutes };

  const next = () => {
    if (step === 'age' && years === null) return setMissing(true);
    if (step === 'result') return onDone(check);
    setIndex((i) => i + 1);
  };
  const duration = (m: number) =>
    m < 60 ? t('timeCheck.minutes', { count: m }) : t('timeCheck.hours', { count: m / 60 });

  return (
    <Screen
      key={step}
      glow={lightFor(1).scene[0]}
      footer={
        <>
          <Button label={step === 'result' ? t('timeCheck.cta') : t('common.next')} onPress={next} />
          <Button variant="ghost" label={t('formats.haveAccount')} onPress={onLogin} />
        </>
      }
    >
      <View style={styles.bar}>
        {index > 0 ? (
          <IconButton icon="chevron-back" label={t('common.back')} onPress={() => setIndex((i) => i - 1)} />
        ) : null}
        <View style={styles.flex}>
          <StepProgress index={index} total={STEPS.length} />
        </View>
      </View>
      <Appear style={styles.step}>
        {step === 'result' ? (
          <Result check={check} language={i18n.language} />
        ) : (
          <PageHead title={t(`timeCheck.${step}.title`)} body={t(`timeCheck.${step}.body`)} />
        )}
        {step === 'age' ? (
          <TextField
            label={t('timeCheck.age.label')}
            value={age}
            onChangeText={(v) => {
              setAge(v.replace(/\D/g, '').slice(0, 2));
              setMissing(false);
            }}
            keyboardType="number-pad"
            inputMode="numeric"
            onSubmitEditing={next}
            error={missing ? t('timeCheck.age.error', { min: AGE.min, max: AGE.max }) : undefined}
          />
        ) : null}
        {step === 'videos' ? (
          <ChipGroup
            label={t('profile.fields.frequency')}
            multiple={false}
            options={VIDEOS_PER_WEEK.map((n) => ({
              value: String(n),
              label: n === 7 ? t('setup.daily') : t('setup.perWeek', { count: n }),
            }))}
            selected={[String(videos)]}
            onToggle={(v) => setVideos(Number(v))}
          />
        ) : null}
        {step === 'time'
          ? PARTS.map((part) => (
              <ChipGroup
                key={part}
                label={t(`timeCheck.parts.${part}`)}
                multiple={false}
                options={CHOICES[part].map((m) => ({ value: String(m), label: duration(m) }))}
                selected={[String(minutes[part])]}
                onToggle={(v) => setMinutes((all) => ({ ...all, [part]: Number(v) }))}
              />
            ))
          : null}
      </Appear>
      {index === 0 ? <LegalLinks /> : null}
    </Screen>
  );
}

function Result({ check, language }: { check: TimeCheck; language: string }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const r = lifetime(check);
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const lost = span(r.years);
  const saved = span(r.savedYears);
  return (
    <View style={styles.result} testID="time-result">
      <AppText variant="heading">{t('timeCheck.result.lead')}</AppText>
      <View>
        <AppText style={[styles.number, { color: colors.highlight }]}>{number.format(lost.value)}</AppText>
        <AppText variant="display">{t(`timeCheck.result.of.${lost.unit}`)}</AppText>
      </View>
      <AppText variant="muted">
        {t('timeCheck.result.basis', { hours: number.format(Math.round(r.hoursPerYear)), age: r.untilAge })}
      </AppText>
      <View style={[styles.box, { borderColor: colors.border, borderRadius: radius.lg }]}>
        <AppText variant="title">
          {t(`timeCheck.result.saved.${saved.unit}`, { value: number.format(saved.value) })}
        </AppText>
        <AppText variant="muted">{t('timeCheck.result.savedHint')}</AppText>
      </View>
      <AppText variant="caption">{t('timeCheck.result.method')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44 },
  flex: { flex: 1 },
  step: { gap: 26 },
  result: { gap: 16 },
  number: { fontFamily: fonts.displayBold, fontSize: 112, lineHeight: 116, letterSpacing: -4 },
  box: { borderWidth: 1, padding: 16, gap: 4 },
});
