import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { File as DeviceFile } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Segmented } from '@/components/Segmented';
import { Sheet } from '@/components/Sheet';
import { TextField } from '@/components/TextField';
import type { Shot } from '@/features/ideas/model';
import { glass } from '@/theme/colors';
import { type as scale } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { Facing } from '../camera.ios';
import { nativeFile } from '../nativeFiles';
import { formatSeconds } from '../timeline';
import { PROMPTER_SPEEDS, readSeconds, scrollRate, type PrompterSpeed } from '../teleprompter';

const COUNTDOWN = 3;
const PREFS = 'clippilot.prompter';
type Prefs = { speed: PrompterSpeed; large: boolean; facing: Facing };

const FALLBACK: Prefs = { speed: 'normal', large: false, facing: 'user' };

/**
 * Kamera mit Teleprompter: Der Text läuft oben, direkt unter der Frontkamera, damit der Blick in die Linse geht.
 * Jede Aufnahme landet sofort als Clip in der Zeitleiste, die Kamera bleibt für die nächste Szene offen.
 */
export function CameraRecorder({
  shots,
  script,
  taken,
  onTake,
  onClose,
  onUseSystemCamera,
}: {
  shots: Shot[];
  script: string;
  /** Schon vorhandene Clips: bestimmt, welche Szene als Nächstes dran ist */
  taken: number;
  onTake: (file: File) => Promise<void>;
  onClose: () => void;
  /** Ausweg, falls der Browser die Kamera nicht freigibt */
  onUseSystemCamera: () => void;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState(FALLBACK);
  const [text, setText] = useState(script);
  const [editing, setEditing] = useState(false);
  const [phase, setState] = useState<'ready' | 'countdown' | 'recording' | 'saving'>('ready');
  const [mounted, setMounted] = useState(false);
  const [count, setCount] = useState(COUNTDOWN);
  const [seconds, setSeconds] = useState(0);
  const [failed, setFailed] = useState(false);
  const camera = useRef<CameraView>(null);
  const prompter = useRef<ScrollViewInstance>(null);
  const takes = useRef(0);
  const scrolled = useRef(0);
  const heights = useRef({ box: 0, content: 0 });
  const [camAccess, askCamera] = useCameraPermissions();
  const [micAccess, askMic] = useMicrophonePermissions();
  const denied = camAccess?.granted === false || micAccess?.granted === false;
  const state = denied ? 'denied' : !mounted && phase === 'ready' ? 'starting' : phase;

  useEffect(() => {
    void (async () => {
      await askCamera();
      await askMic();
    })();
    void AsyncStorage.getItem(PREFS).then((raw) => {
      try {
        const saved = JSON.parse(raw ?? '{}') as Partial<Prefs>;
        setPrefs((p) => ({
          ...p,
          ...saved,
          ...(saved.speed && saved.speed in PROMPTER_SPEEDS ? {} : { speed: p.speed }),
        }));
      } catch {
        // beschädigt: Standard behalten
      }
    });
    // Bildschirm anlassen, solange die Kamera offen ist
    const view = camera;
    void activateKeepAwakeAsync('camera').catch(() => undefined);
    return () => {
      view.current?.stopRecording();
      void deactivateKeepAwake('camera').catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Öffnen fragen
  }, []);

  const change = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    void AsyncStorage.setItem(PREFS, JSON.stringify(next)).catch(() => undefined);
  };

  const scrollTo = (y: number) => {
    scrolled.current = y;
    prompter.current?.scrollTo({ y, animated: false });
  };

  const start = () => {
    const view = camera.current;
    if (!view) return;
    setSeconds(0);
    setState('recording');
    const name = `${t('camera.takeName')} ${taken + 1} ${Date.now() % 100_000}`;
    void view
      .recordAsync()
      .then(async (result) => {
        if (!result?.uri) return;
        setState('saving');
        takes.current += 1;
        await onTake(nativeFile(result.uri, `${name}.mov`, new DeviceFile(result.uri).size, 'video/quicktime'));
      })
      .catch(() => setFailed(true))
      .finally(() => setState('ready'));
  };

  useEffect(() => {
    if (state !== 'countdown') return;
    const handle = setTimeout(() => (count > 1 ? setCount(count - 1) : start()), 1000);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start liest nur Refs und frische Werte
  }, [state, count]);

  // Aufnahmezeit und Lauftext: beides nur während der Aufnahme
  useEffect(() => {
    if (state !== 'recording') return;
    const from = Date.now();
    let last = from;
    let frame = requestAnimationFrame(function tick() {
      const now = Date.now();
      const { box, content } = heights.current;
      const rate = scrollRate(content - box * 0.4, text, prefs.speed);
      scrollTo(Math.min(Math.max(0, content - box), scrolled.current + (rate * (now - last)) / 1000));
      last = now;
      setSeconds(Math.floor((now - from) / 100) / 10);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [state, text, prefs.speed]);

  const press = () => {
    setFailed(false);
    if (state === 'recording') camera.current?.stopRecording();
    else if (state === 'countdown') setState('ready');
    else if (state === 'ready') {
      setCount(COUNTDOWN);
      setState('countdown');
    }
  };

  const shot = shots[taken];
  const idle = state === 'ready' || state === 'denied' || state === 'starting';
  const done = takes.current;

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View
        style={[styles.root, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 12) }]}
        testID="camera"
      >
        <View style={styles.stage}>
          {camAccess?.granted && micAccess?.granted ? (
            <CameraView
              ref={camera}
              style={StyleSheet.absoluteFill}
              mode="video"
              videoQuality="1080p"
              facing={prefs.facing === 'user' ? 'front' : 'back'}
              onCameraReady={() => setMounted(true)}
              accessibilityLabel={t('camera.preview')}
            />
          ) : null}

          <View style={styles.overlay} pointerEvents="box-none">
            <View style={styles.top}>
              <IconButton icon="close" label={t('common.close')} onPress={onClose} testID="camera-close" />
              <View style={styles.status}>
                {state === 'recording' ? (
                  <View style={[styles.pill, { backgroundColor: colors.primary, borderRadius: radius.pill }]}>
                    <AppText variant="label" testID="camera-time">
                      {formatSeconds(seconds)}
                    </AppText>
                  </View>
                ) : shots.length ? (
                  <View style={[styles.pill, { backgroundColor: glass.onImage, borderRadius: radius.pill }]}>
                    <AppText variant="label">
                      {shot ? t('editor.nextScene', { n: taken + 1, total: shots.length }) : t('camera.allShot')}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <IconButton
                icon="camera-reverse-outline"
                label={t('camera.flip')}
                disabled={state !== 'ready'}
                onPress={() => change({ facing: prefs.facing === 'user' ? 'environment' : 'user' })}
              />
            </View>

            {text ? (
              <View style={[styles.prompter, { backgroundColor: glass.onImage, borderRadius: radius.lg }]}>
                <ScrollView
                  ref={prompter}
                  testID="prompter"
                  accessibilityLabel={t('camera.script')}
                  scrollEventThrottle={16}
                  onScrollEndDrag={(e) => {
                    // Von Hand verschoben: dort weiterlaufen
                    scrolled.current = e.nativeEvent.contentOffset.y;
                  }}
                  onLayout={(e) => {
                    heights.current.box = e.nativeEvent.layout.height;
                  }}
                  onContentSizeChange={(_w, h) => {
                    heights.current.content = h;
                  }}
                >
                  <View style={styles.script}>
                    <AppText
                      center
                      style={{
                        fontFamily: scale.heading.fontFamily,
                        fontSize: prefs.large ? 30 : 23,
                        lineHeight: (prefs.large ? 30 : 23) * 1.35,
                      }}
                    >
                      {text}
                    </AppText>
                  </View>
                </ScrollView>
              </View>
            ) : idle && state !== 'denied' ? (
              <View style={styles.addScript}>
                <Button
                  testID="camera-add-script"
                  size="sm"
                  variant="secondary"
                  icon="text"
                  label={t('camera.addScript')}
                  onPress={() => setEditing(true)}
                />
              </View>
            ) : null}

            <View style={styles.flex} />

            {state === 'countdown' ? (
              <AppText variant="display" center style={styles.count} testID="countdown">
                {count}
              </AppText>
            ) : null}
            <View style={styles.flex} />

            {failed ? <Notice tone="danger" text={t('camera.saveFailed')} /> : null}
            {state === 'denied' ? (
              <Notice tone="danger" text={t('camera.denied')}>
                <Button size="sm" variant="secondary" label={t('camera.system')} onPress={onUseSystemCamera} />
              </Notice>
            ) : shot && idle ? (
              <View style={[styles.hint, { backgroundColor: glass.onImage, borderRadius: radius.md }]}>
                <AppText variant="label">{shot.shot}</AppText>
                <AppText variant="caption" tone="text" numberOfLines={3}>
                  {shot.description}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.controls}>
          <View style={styles.side}>
            <IconButton
              icon="text"
              label={t(text ? 'camera.editScript' : 'camera.addScript')}
              disabled={state === 'recording' || state === 'countdown'}
              onPress={() => setEditing(true)}
              testID="camera-script"
            />
            <IconButton
              plain
              icon="play-skip-back-outline"
              label={t('camera.rewind')}
              disabled={!text}
              onPress={() => scrollTo(0)}
            />
          </View>
          <Pressable
            testID="shutter"
            accessibilityRole="button"
            accessibilityLabel={t(state === 'recording' ? 'camera.stop' : 'camera.record')}
            aria-disabled={state === 'starting' || state === 'saving' || state === 'denied'}
            disabled={state === 'starting' || state === 'saving' || state === 'denied'}
            onPress={press}
            style={[styles.shutter, { borderColor: colors.text, opacity: state === 'saving' ? 0.4 : 1 }]}
          >
            <View
              style={[
                state === 'recording' || state === 'countdown' ? styles.square : styles.dot,
                { backgroundColor: colors.primary },
              ]}
            />
          </Pressable>
          <View style={[styles.side, styles.right]}>
            {done && idle ? (
              <Button size="sm" label={t('common.done')} onPress={onClose} testID="camera-done" />
            ) : state === 'saving' ? (
              <AppText variant="caption">{t('camera.saving')}</AppText>
            ) : null}
          </View>
        </View>
        {text ? (
          <View style={styles.speed}>
            <Segmented
              options={(Object.keys(PROMPTER_SPEEDS) as PrompterSpeed[]).map((s) => ({
                value: s,
                label: t(`camera.speeds.${s}`),
              }))}
              value={prefs.speed}
              onChange={(speed) => change({ speed })}
            />
            <AppText variant="caption" center>
              {t('camera.readTime', { seconds: Math.round(readSeconds(text, prefs.speed)) })}
            </AppText>
          </View>
        ) : null}
      </View>
      {editing ? (
        <Sheet
          title={t('camera.script')}
          subtitle={t('camera.scriptHint')}
          closeLabel={t('common.close')}
          onClose={() => setEditing(false)}
          footer={<Button label={t('common.done')} onPress={() => setEditing(false)} testID="script-done" />}
        >
          <TextField
            hideLabel
            label={t('camera.script')}
            value={text}
            onChangeText={setText}
            multiline
            minHeight={200}
          />
          <Button
            size="sm"
            variant="ghost"
            icon="resize-outline"
            label={t(prefs.large ? 'camera.smaller' : 'camera.larger')}
            onPress={() => change({ large: !prefs.large })}
          />
        </Sheet>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', width: '100%', maxWidth: 520, alignSelf: 'center' },
  stage: { flex: 1, minHeight: 0, overflow: 'hidden' },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, padding: 10, gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { flex: 1, alignItems: 'center' },
  pill: { paddingHorizontal: 14, paddingVertical: 6 },
  prompter: { height: '34%', overflow: 'hidden' },
  addScript: { alignItems: 'center' },
  flex: { flex: 1 },
  count: { fontSize: 96, lineHeight: 110 },
  hint: { padding: 12, gap: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 12 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  right: { justifyContent: 'flex-end' },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 58, height: 58, borderRadius: 29 },
  square: { width: 30, height: 30, borderRadius: 7 },
  speed: { paddingHorizontal: 14, paddingTop: 10, gap: 4 },
  script: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 120 },
});
