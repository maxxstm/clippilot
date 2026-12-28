import { createElement, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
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

import { finishRecording, openCamera, recordingType, type Facing } from '../camera';
import { formatSeconds } from '../timeline';
import { PROMPTER_SPEEDS, readSeconds, scrollRate, type PrompterSpeed } from '../teleprompter';

const COUNTDOWN = 3;
const PREFS = 'clippilot.prompter';
type Prefs = { speed: PrompterSpeed; large: boolean; facing: Facing };

const loadPrefs = (): Prefs => {
  const fallback: Prefs = { speed: 'normal', large: false, facing: 'user' };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS) ?? '{}') as Partial<Prefs>;
    return { ...fallback, ...saved, ...(saved.speed && saved.speed in PROMPTER_SPEEDS ? {} : { speed: 'normal' }) };
  } catch {
    return fallback;
  }
};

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
  const [prefs, setPrefs] = useState(loadPrefs);
  const [text, setText] = useState(script);
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<'starting' | 'ready' | 'countdown' | 'recording' | 'saving' | 'denied'>(
    'starting',
  );
  const [count, setCount] = useState(COUNTDOWN);
  const [seconds, setSeconds] = useState(0);
  const [failed, setFailed] = useState(false);
  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const prompter = useRef<HTMLDivElement | null>(null);
  const takes = useRef(0);

  const change = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS, JSON.stringify(next));
    } catch {
      // Privater Modus: Einstellung gilt nur für jetzt
    }
  };

  useEffect(() => {
    let alive = true;
    setState('starting');
    openCamera(prefs.facing)
      .then((next) => {
        if (!alive) return next.getTracks().forEach((track) => track.stop());
        stream.current = next;
        if (video.current) video.current.srcObject = next;
        setState('ready');
      })
      .catch(() => alive && setState('denied'));
    return () => {
      alive = false;
      // Beim Schließen eine laufende Aufnahme verwerfen, nicht halb speichern
      if (recorder.current) recorder.current.onstop = null;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
  }, [prefs.facing]);

  // Bildschirm anlassen, solange die Kamera offen ist
  useEffect(() => {
    const lock = navigator.wakeLock?.request('screen').catch(() => null);
    return () => void lock?.then((l) => l?.release().catch(() => undefined));
  }, []);

  const start = () => {
    const source = stream.current;
    if (!source) return setState('denied');
    const type = recordingType();
    const next = new MediaRecorder(source, {
      ...(type ? { mimeType: type } : {}),
      videoBitsPerSecond: 8_000_000,
    });
    const parts: Blob[] = [];
    next.ondataavailable = (e) => e.data.size && parts.push(e.data);
    next.onstop = () => {
      setState('saving');
      takes.current += 1;
      const name = `${t('camera.takeName')} ${taken + 1} ${Date.now() % 100_000}`;
      void finishRecording(parts, next.mimeType || type || 'video/webm', name)
        .then(onTake)
        .catch(() => setFailed(true))
        .finally(() => setState('ready'));
    };
    recorder.current = next;
    next.start(1000);
    setSeconds(0);
    setState('recording');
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
    const from = performance.now();
    const box = prompter.current;
    let last = from;
    let at = box?.scrollTop ?? 0;
    let frame = requestAnimationFrame(function tick(now) {
      if (box) {
        // Von Hand verschoben: dort weiterlaufen
        if (Math.abs(box.scrollTop - at) > 2) at = box.scrollTop;
        at += (scrollRate(box.scrollHeight - box.clientHeight * 0.4, text, prefs.speed) * (now - last)) / 1000;
        box.scrollTop = at;
      }
      last = now;
      setSeconds(Math.floor((now - from) / 100) / 10);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [state, text, prefs.speed]);

  const press = () => {
    setFailed(false);
    if (state === 'recording') recorder.current?.stop();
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
          {createElement('video', {
            ref: (el: HTMLVideoElement | null) => {
              video.current = el;
              if (el && stream.current && el.srcObject !== stream.current) el.srcObject = stream.current;
            },
            autoPlay: true,
            muted: true,
            playsInline: true,
            'aria-label': t('camera.preview'),
            style: {
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              // Spiegelbild nur in der Vorschau, die Aufnahme bleibt seitenrichtig
              transform: prefs.facing === 'user' ? 'scaleX(-1)' : 'none',
            },
          })}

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
                <div
                  ref={prompter}
                  data-testid="prompter"
                  tabIndex={0}
                  aria-label={t('camera.script')}
                  style={{
                    overflowY: 'auto',
                    height: '100%',
                    whiteSpace: 'pre-wrap',
                    textAlign: 'center',
                    color: colors.text,
                    fontFamily: scale.heading.fontFamily,
                    fontSize: prefs.large ? 30 : 23,
                    lineHeight: 1.35,
                    padding: '10px 14px 45% 14px',
                    boxSizing: 'border-box',
                  }}
                >
                  {text}
                </div>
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
              onPress={() => {
                if (prompter.current) prompter.current.scrollTop = 0;
              }}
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
});
