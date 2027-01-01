/* eslint-disable import/no-duplicates -- die Regel hält Web- und iPhone-Datei für dieselbe */
import { useRef, useState, useSyncExternalStore, type RefCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { useTheme } from '@/theme/useTheme';

import { ClipPreviewView, type PreviewHandle } from '../../../../modules/clip-render';
import { outsideSafe, OUT_H, OUT_W, SAFE, type Box } from '../compose';
import type { Player as WebPlayer } from '../player';
import type { Player } from '../player.ios';
import type { Selection } from './selection';
import { useDrag } from './useDrag.ios';
import { usePlayerTime } from './usePlayer';

const percent = (n: number) => `${n * 100}%` as const;

/** Livebild auf dem iPhone: Texte antippen und verschieben, gewählten Clip ziehen, Tipp = Start/Stopp. */
export function Preview({
  player: shared,
  selection,
  onSelect,
  onMoveText,
  onMoveClip,
}: {
  player: WebPlayer | null;
  canvasRef: RefCallback<HTMLCanvasElement>;
  selection: Selection;
  onSelect: (s: Selection) => void;
  /** Strecke als Anteil der Bildgröße seit dem Anfassen */
  onMoveText: (id: string, dx: number, dy: number, gesture: string) => void;
  onMoveClip: (id: string, dx: number, dy: number, gesture: string) => void;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  usePlayerTime(shared);
  // Auf dem iPhone ist es immer die native Fernsteuerung (`usePlayer.ios.ts`)
  const player = shared as unknown as Player | null;
  const plan = useSyncExternalStore(player?.subscribePlan ?? never, player?.plan ?? empty);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [moving, setMoving] = useState(false);
  const grabbed = useRef<{ target: Selection; gesture: string }>({ target: null, gesture: '' });

  const drag = useDrag({
    onStart: (at) => {
      const x = (at.x / size.width) * OUT_W;
      const y = (at.y / size.height) * OUT_H;
      const inside = (b: Box) => x >= b.x - 30 && x <= b.x + b.w + 30 && y >= b.y - 30 && y <= b.y + b.h + 30;
      const id = [...(player?.boxes ?? [])].reverse().find(([, b]) => inside(b))?.[0];
      const target: Selection = id ? { kind: 'text', id } : selection?.kind === 'clip' ? selection : null;
      grabbed.current = { target, gesture: `move-${Date.now()}` };
      setMoving(target?.kind === 'text');
    },
    onMove: (dx, dy) => {
      const { target, gesture } = grabbed.current;
      if (target?.kind === 'text') onMoveText(target.id, dx / size.width, dy / size.height, gesture);
      else if (target?.kind === 'clip') onMoveClip(target.id, dx / size.width, dy / size.height, gesture);
    },
    onEnd: (moved) => {
      const { target } = grabbed.current;
      setMoving(false);
      if (target?.kind === 'text') onSelect(target);
      else if (!moved) player?.toggle();
    },
  });

  const box = selection?.kind === 'text' ? player?.boxes.get(selection.id) : undefined;
  const covered = !!box && outsideSafe(box);
  const zone = { position: 'absolute', backgroundColor: `${colors.primary}3D` } as const;

  return (
    <View
      testID="studio-preview"
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      style={[styles.frame, { borderRadius: radius.md }]}
    >
      <ClipPreviewView
        ref={(view: PreviewHandle | null) => player?.attach(view)}
        style={StyleSheet.absoluteFill}
        plan={plan}
        onState={(e) => player?.report(e.nativeEvent)}
      />
      {moving || covered ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={[zone, { left: 0, right: 0, top: 0, height: percent(SAFE.top / OUT_H) }]} />
          <View style={[zone, { left: 0, right: 0, bottom: 0, height: percent(1 - SAFE.bottom / OUT_H) }]} />
          <View
            style={[
              zone,
              {
                right: 0,
                width: percent(1 - SAFE.right / OUT_W),
                top: percent(SAFE.top / OUT_H),
                bottom: percent(1 - SAFE.bottom / OUT_H),
              },
            ]}
          />
        </View>
      ) : null}
      {covered ? (
        <View pointerEvents="none" style={[styles.warn, { borderRadius: radius.sm, backgroundColor: colors.surface }]}>
          <AppText variant="caption" tone="text" center>
            {t('editor.safeZone')}
          </AppText>
        </View>
      ) : null}
      {box ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: percent(box.x / OUT_W),
            top: percent(box.y / OUT_H),
            width: percent(box.w / OUT_W),
            height: percent(box.h / OUT_H),
            borderWidth: 1.5,
            borderColor: colors.highlight,
            borderRadius: 6,
          }}
        />
      ) : null}
      {/* Fängt alle Berührungen: so beziehen sich die Koordinaten immer auf das ganze Bild */}
      <View {...drag} accessibilityLabel={t('editor.preview')} accessible style={StyleSheet.absoluteFill} />
    </View>
  );
}

const never = () => () => undefined;
const empty = () => '';

const styles = StyleSheet.create({
  frame: {
    height: '100%',
    maxWidth: '100%',
    aspectRatio: 9 / 16,
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  warn: { position: 'absolute', left: 8, right: 8, top: 8, paddingHorizontal: 10, paddingVertical: 6 },
});
