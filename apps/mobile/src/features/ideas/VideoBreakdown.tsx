import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { StepNumber } from '@/components/StepNumber';
import { TextField } from '@/components/TextField';
import { FunctionError, invokeFunction } from '@/lib/functions';

type Shot = { from: number; to: number; picture: string; camera: string; onScreen: string; audio: string };
type Breakdown = { hook: string; why: string; shots: Shot[]; remake: string[] };

const ERRORS = ['not_youtube', 'no_ai', 'limit_reached', 'ai_busy'] as const;

/** Vorbild Shot für Shot (D-143): ein YouTube-Link rein, die Machart und der Nachdreh-Plan raus. */
export function VideoBreakdown({ ideaId, links }: { ideaId: string; links: { url: string; title: string }[] }) {
  const { t, i18n } = useTranslation();
  const [link, setLink] = useState('');
  const analyze = useMutation({
    mutationFn: (url: string) =>
      invokeFunction<{ breakdown: Breakdown }>('analyze-video', {
        url,
        ideaId,
        language: i18n.language.startsWith('en') ? 'en' : 'de',
      }),
  });
  const code = analyze.error instanceof FunctionError ? analyze.error.code : '';
  const known = ERRORS.find((e) => e === code);
  const result = analyze.data?.breakdown;

  return (
    <View style={styles.root} testID="video-breakdown">
      <AppText variant="label">{t('ideas.breakdown.title')}</AppText>
      {links.map((l) => (
        <Button
          key={l.url}
          size="sm"
          variant="secondary"
          icon="film-outline"
          label={t('ideas.breakdown.of', { title: l.title.length > 30 ? `${l.title.slice(0, 29)}…` : l.title })}
          disabled={analyze.isPending}
          onPress={() => analyze.mutate(l.url)}
        />
      ))}
      <TextField
        label={t('ideas.breakdown.link')}
        placeholder="https://youtube.com/shorts/…"
        value={link}
        onChangeText={setLink}
        autoCapitalize="none"
        keyboardType="url"
      />
      <Button
        testID="breakdown-run"
        size="sm"
        variant="ghost"
        label={t('ideas.breakdown.run')}
        loading={analyze.isPending}
        disabled={!link.trim()}
        onPress={() => analyze.mutate(link.trim())}
      />
      {analyze.isPending ? <AppText variant="muted">{t('ideas.breakdown.busy')}</AppText> : null}
      {analyze.isError ? (
        <Notice tone="danger" text={t(known ? `ideas.breakdown.errors.${known}` : 'ideas.breakdown.errors.failed')} />
      ) : null}
      {result ? (
        <View style={styles.root} testID="breakdown-result">
          <View style={styles.block}>
            <AppText variant="caption">{t('ideas.breakdown.start')}</AppText>
            <AppText>{result.hook}</AppText>
            <AppText variant="muted">{result.why}</AppText>
          </View>
          {result.shots.map((s, i) => (
            <View key={`${s.from}-${i}`} style={styles.shot}>
              <StepNumber n={i + 1} />
              <View style={styles.text}>
                <AppText variant="caption">
                  {t('ideas.seconds', { count: Math.max(1, Math.round(s.to - s.from)) })}
                </AppText>
                <AppText>{s.picture}</AppText>
                {[s.camera, s.onScreen, s.audio].filter(Boolean).map((line, n) => (
                  <AppText key={n} variant="muted">
                    {line}
                  </AppText>
                ))}
              </View>
            </View>
          ))}
          <View style={styles.block}>
            <AppText variant="label">{t('ideas.breakdown.remake')}</AppText>
            {result.remake.map((step, i) => (
              <View key={step} style={styles.shot}>
                <StepNumber n={i + 1} />
                <AppText style={styles.text}>{step}</AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  block: { gap: 8 },
  shot: { flexDirection: 'row', gap: 14 },
  text: { flex: 1, gap: 2, paddingTop: 4 },
});
