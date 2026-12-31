import { useEffect, useState } from 'react';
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
import { useReducedMotion } from '@/theme/useReducedMotion';
import { useTheme } from '@/theme/useTheme';

import {
  AGE,
  CHOICES,
  DEFAULT_AGE,
  DEFAULT_MINUTES,
  DEFAULT_VIDEOS,
  lifetime,
  parseAge,
  PARTS,
  span,
  VIDEOS_PER_WEEK,
  type TimeCheck,
} from './model';

const STEPS = ['age', 'videos', 'time', 'result', 'gain'] as const;

/** Drei Fragen, die Zahl dahinter und was davon zurückkommt, direkt nach der Startanimation (D-106). Alles bleibt auf dem Gerät. */
export function TimeCheckFlow({ onDone, onLogin }: { onDone: (check: TimeCheck) => void; onLogin: () => void }) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0);
  const [age, setAge] = useState(String(DEFAULT_AGE));
  const [videos, setVideos] = useState<number>(DEFAULT_VIDEOS);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [missing, setMissing] = useState(false);
  const step = STEPS[index] ?? 'age';
  const years = parseAge(age);
  const check: TimeCheck = { age: years ?? AGE.min, videos, minutes };

  const next = () => {
    if (step === 'age' && years === null) return setMissing(true);
    if (step === 'gain') return onDone(check);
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
          <Button label={step === 'gain' ? t('timeCheck.cta') : t('common.next')} onPress={next} />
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
        {step === 'result' || step === 'gain' ? (
          <Result check={check} language={i18n.language} gain={step === 'gain'} />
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
            strong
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
                strong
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

/** Erst der Verlust, dann auf eigener Seite der Gewinn */
function Result({ check, language, gain }: { check: TimeCheck; language: string; gain: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const r = lifetime(check);
  const number = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  const lost = span(r.years);
  const saved = span(r.savedYears);
  const shown = gain ? saved : lost;
  const counted = useCountUp(shown.value);
  const color = gain ? colors.success : colors.highlight;
  const blocks = lost.unit === 'years' ? Math.round(r.years) : 0;
  const back = saved.unit === 'years' ? Math.round(r.savedYears) : 0;
  return (
    <View style={styles.result} testID={gain ? 'time-gain' : 'time-result'}>
      <AppText variant="title">{t(gain ? 'timeCheck.gain.lead' : 'timeCheck.result.lead')}</AppText>
      <View accessible accessibilityLabel={`${number.format(shown.value)} ${t(`timeCheck.result.of.${shown.unit}`)}`}>
        <AppText style={[styles.number, { color }]}>
          {number.format(Number.isInteger(shown.value) ? Math.round(counted) : Math.round(counted * 10) / 10)}
        </AppText>
        <AppText variant="display">{t(`timeCheck.result.of.${shown.unit}`)}</AppText>
      </View>
      {blocks > 0 ? (
        <View style={styles.blocks} aria-hidden>
          {Array.from({ length: blocks }, (_, i) => (
            <Appear key={i} delay={i * 45}>
              <View style={[styles.block, { backgroundColor: gain && i < back ? colors.success : colors.primary }]} />
            </Appear>
          ))}
        </View>
      ) : null}
      <AppText variant="muted">
        {gain
          ? t('timeCheck.gain.hint')
          : t('timeCheck.result.basis', { hours: number.format(Math.round(r.hoursPerYear)), age: r.untilAge })}
      </AppText>
    </View>
  );
}

/** Zählt sichtbar hoch. Bei „Bewegung reduzieren“ steht die Zahl sofort da. */
function useCountUp(target: number) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    let start: number | undefined;
    const tick = (now: number) => {
      start ??= now;
      const p = Math.min(1, (now - start) / 1400);
      setValue(target * (1 - (1 - p) ** 3));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);
  return reduced ? target : value;
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44 },
  flex: { flex: 1 },
  step: { gap: 26 },
  result: { gap: 20 },
  number: { fontFamily: fonts.displayBold, fontSize: 128, lineHeight: 132, letterSpacing: -5 },
  blocks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  block: { width: 26, height: 26, borderRadius: 6 },
});
