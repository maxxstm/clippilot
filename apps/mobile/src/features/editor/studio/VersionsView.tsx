import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { platformIcon } from '@/features/platformIcons';
import { assistantError } from '@/features/publish/useAdaptedCaptions';
import { FunctionError } from '@/lib/functions';
import { useTheme } from '@/theme/useTheme';

import { proposeVersions } from '../api';
import {
  formatSeconds,
  totalDuration,
  VERSION_PLATFORMS,
  type Timeline,
  type Version,
  type VersionPlatform,
  type Versions,
} from '../timeline';
import {
  activeVersions,
  buildVersion,
  fromProposal,
  hasHookTest,
  outputsOf,
  plainVersion,
  secondHook,
  TIKTOK_PAID_FROM,
  withoutStale,
} from '../versions';
import { usePlayer, usePlayerTime, usePlaying } from './usePlayer';

/** Aus einem Schnitt für jede Plattform eine eigene Fassung machen (D-146). */
export function VersionsView({
  projectId,
  title,
  caption,
  hook,
  wanted,
  timeline,
  files,
  onChange,
  onBack,
  onExport,
}: {
  projectId: string;
  title: string;
  caption: string;
  /** Hook der Idee, falls die KI nicht erreichbar ist */
  hook: string;
  /** Plattformen der Nische */
  wanted: string[];
  timeline: Timeline;
  files: Map<string, File>;
  /** `base` ist der Schnitt, zu dem die Fassungen gehören */
  onChange: (versions: Versions, base: Timeline) => void;
  onBack: () => void;
  onExport: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { radius } = useTheme();
  const platforms = useMemo(() => {
    const own = VERSION_PLATFORMS.filter((p) => wanted.includes(p));
    return own.length ? own : [...VERSION_PLATFORMS];
  }, [wanted]);
  const [platform, setPlatform] = useState<VersionPlatform>(platforms[0] ?? 'instagram');
  const versions = timeline.versions;
  const version = versions?.[platform];

  const propose = useMutation({
    mutationFn: () => proposeVersions({ projectId, platforms, title, caption, timeline }),
    onSuccess: (found) =>
      onChange(
        {
          ...versions,
          ...Object.fromEntries(
            platforms.flatMap((p) => {
              const proposal = found[p];
              if (!proposal) return [];
              const next = fromProposal(timeline, proposal);
              const before = versions?.[p];
              const test = next.test && { ...next.test, on: before?.test?.on ?? false };
              return [[p, { ...next, on: before?.on ?? true, test: test ?? before?.test }]];
            }),
          ),
        },
        timeline,
      ),
    // Ohne KI lässt sich der Einstieg von Hand schreiben; überholte Stellen fallen weg, damit nichts blockiert
    onError: () =>
      onChange(
        versions ? withoutStale(versions) : Object.fromEntries(platforms.map((p) => [p, plainVersion(hook)])),
        timeline,
      ),
  });
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current || versions) return;
    asked.current = true;
    propose.mutate();
  }, [versions, propose]);

  const testing = platform === 'instagram' && hasHookTest(version);
  const [hook2, setHook2] = useState(false);
  const second = testing && hook2;
  const shown = useMemo(
    () => (version?.on ? buildVersion(timeline, platform, second ? secondHook(version) : version) : timeline),
    [timeline, platform, version, second],
  );
  const { player, canvasRef } = usePlayer(shown, files, 0);
  const playing = usePlaying(player);
  const time = usePlayerTime(player);
  const total = totalDuration(shown);
  const original = totalDuration(timeline);
  const number = (n: number) => n.toLocaleString(i18n.language, { maximumFractionDigits: 0 });

  const change = (patch: Partial<Version>) =>
    version && onChange({ ...versions, [platform]: { ...version, ...patch } }, timeline);
  const busy = propose.isPending;
  const active = activeVersions(timeline);
  const count = active.length ? outputsOf(timeline).length : 0;
  const stale = active.some((p) => versions?.[p]?.stale);
  const name = t(`platforms.${platform}`);
  const shortened = version?.keep.reduce((sum, r) => sum + r.end - r.start, 0) ?? 0;

  return (
    <Screen
      kind="full"
      footer={
        <>
          <Button
            testID="versions-export"
            icon={stale ? 'sparkles-outline' : undefined}
            label={
              stale
                ? t('editor.versions.again')
                : count
                  ? t('editor.versions.export', { count })
                  : t('editor.versions.none')
            }
            loading={stale && busy}
            disabled={busy || !versions}
            onPress={() => {
              player?.pause();
              if (stale) propose.mutate();
              else onExport();
            }}
          />
          <Button variant="ghost" label={t('editor.backToCut')} onPress={onBack} testID="versions-back" />
        </>
      }
    >
      <View style={styles.head} testID="versions">
        <AppText variant="title">{t('editor.versions.title')}</AppText>
        <AppText variant="muted">{t('editor.versions.intro')}</AppText>
      </View>
      {platforms.length > 1 ? (
        <Segmented
          value={platform}
          onChange={(p) => {
            player?.pause();
            setPlatform(p);
            player?.seek(0);
          }}
          options={platforms.map((p) => ({ value: p, label: t(`platforms.${p}`) }))}
        />
      ) : null}

      {testing ? (
        <Segmented
          value={second ? 'b' : 'a'}
          onChange={(v) => {
            player?.pause();
            setHook2(v === 'b');
            player?.seek(0);
          }}
          options={(['a', 'b'] as const).map((value) => ({ value, label: t(`publish.test.${value}`) }))}
        />
      ) : null}

      <View style={styles.stage}>
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={`${t('editor.preview')} ${name}`}
          data-testid="versions-preview"
          onClick={() => player?.toggle()}
          style={{
            height: 'min(44vh, 420px)',
            aspectRatio: '9 / 16',
            borderRadius: radius.lg,
            background: '#000',
            cursor: 'pointer',
          }}
        />
        <View style={styles.play}>
          <IconButton
            testID="versions-play"
            icon={playing ? 'pause' : 'play'}
            label={t(playing ? 'editor.pause' : 'editor.play')}
            onPress={() => player?.toggle()}
          />
          <AppText variant="caption" tone="text" testID="versions-time">
            {`${formatSeconds(Math.min(time, total))} / ${formatSeconds(total)}`}
          </AppText>
        </View>
      </View>

      {busy ? <Notice icon="sparkles-outline" text={t('editor.versions.busy')} /> : null}
      {propose.isError ? (
        <Notice
          text={t(
            `publish.assistant.${assistantError(propose.error instanceof FunctionError ? propose.error.code : undefined)}`,
          )}
        />
      ) : null}
      {!busy && stale ? <Notice text={t('editor.versions.stale')} /> : null}
      {!busy && !stale && versions && !timeline.subtitles.length ? (
        <Notice text={t('editor.versions.noSpeech')} />
      ) : null}

      {version && !busy ? (
        <>
          <List>
            <ListRow
              icon={platformIcon(platform)}
              title={t('editor.versions.on', { platform: name })}
              subtitle={
                version.on
                  ? t('editor.versions.length', { seconds: number(total) })
                  : t('editor.versions.off', { platform: name })
              }
              right={
                <Toggle
                  testID="version-on"
                  label={t('editor.versions.on', { platform: name })}
                  value={version.on}
                  onChange={(on) => change({ on })}
                />
              }
            />
            {version.on && version.opening && !version.stale ? (
              <ListRow
                icon="flash-outline"
                title={t('editor.versions.opening')}
                subtitle={t('editor.versions.openingHint', {
                  seconds: number(version.opening.end - version.opening.start),
                  at: formatSeconds(version.opening.start),
                })}
                right={
                  <Toggle
                    testID="version-opening"
                    label={t('editor.versions.opening')}
                    value={version.useOpening}
                    onChange={(useOpening) => change({ useOpening })}
                  />
                }
              />
            ) : null}
            {version.on && version.keep.length && !version.stale ? (
              <ListRow
                icon="cut-outline"
                title={t('editor.versions.shorten', { seconds: number(shortened) })}
                subtitle={t('editor.versions.shortenHint', { seconds: number(original) })}
                right={
                  <Toggle
                    testID="version-shorten"
                    label={t('editor.versions.shorten', { seconds: number(shortened) })}
                    value={version.shorten}
                    onChange={(shorten) => change({ shorten })}
                  />
                }
              />
            ) : null}
          </List>
          {version.on ? (
            <View style={styles.fields}>
              {platform === 'tiktok' && total > TIKTOK_PAID_FROM ? (
                <AppText variant="caption">{t('editor.versions.paid')}</AppText>
              ) : null}
              <TextField
                label={t('editor.versions.hook')}
                hint={t('editor.versions.hookHint')}
                value={version.hook}
                onChangeText={(value) => change({ hook: value })}
                maxLength={120}
              />
              {platform === 'instagram' ? (
                <List>
                  <ListRow
                    icon="flask-outline"
                    title={t('editor.versions.test')}
                    subtitle={t('editor.versions.testHint')}
                    right={
                      <Toggle
                        testID="version-test"
                        label={t('editor.versions.test')}
                        value={!!version.test?.on}
                        onChange={(on) => change({ test: { hook: '', ...version.test, on } })}
                      />
                    }
                  />
                </List>
              ) : null}
              {platform === 'instagram' && version.test?.on ? (
                <TextField
                  label={t('editor.versions.second')}
                  hint={testing ? t('editor.versions.secondHint') : t('editor.versions.secondMissing')}
                  value={version.test.hook}
                  onChangeText={(value) => change({ test: { on: true, ...version.test, hook: value } })}
                  maxLength={120}
                />
              ) : null}
              <TextField
                label={t('editor.versions.caption', { platform: name })}
                value={version.caption}
                placeholder={caption}
                onChangeText={(value) => change({ caption: value })}
                multiline
                maxLength={2200}
              />
            </View>
          ) : null}
          {stale ? null : (
            <View style={styles.start}>
              <Button
                testID="versions-again"
                size="sm"
                variant="secondary"
                icon="sparkles-outline"
                label={t('editor.versions.again')}
                onPress={() => propose.mutate()}
              />
            </View>
          )}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 4 },
  stage: { alignItems: 'center', gap: 4 },
  play: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fields: { gap: 16 },
  start: { alignItems: 'flex-start' },
});
