/* eslint-disable import/no-duplicates -- die Regel hält Web- und iPhone-Datei für dieselbe */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

import type { Player as WebPlayer } from '../player';
import type { Player } from '../player.ios';
import { thumbnails } from '../renderEngine';
import { audioLength, clipLength, formatSeconds, sourceOf, totalDuration, type Clip, type Timeline } from '../timeline';
import { isSelected, type Selection } from './selection';
import { useDrag } from './useDrag.ios';
import { usePlayerTime } from './usePlayer';

const CLIP_H = 58;
const ROW_H = 28;
const THUMB_W = 40;

type Lock = (locked: boolean) => void;

/** Zeitleiste wie im Web: Der Abspielkopf steht in der Mitte, die Spuren laufen darunter durch. */
export function Tracks({
  timeline,
  player: shared,
  files,
  selection,
  zoom,
  onSelect,
  onTrim,
  onShift,
  onAdd,
}: {
  timeline: Timeline;
  player: WebPlayer | null;
  files: Map<string, File>;
  selection: Selection;
  /** Pixel pro Sekunde */
  zoom: number;
  onSelect: (s: Selection) => void;
  onTrim: (id: string, edge: 'start' | 'end', by: number, gesture: string) => void;
  onShift: (s: NonNullable<Selection>, part: 'start' | 'end' | 'move', by: number, gesture: string) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const [half, setHalf] = useState(180);
  const [locked, setLocked] = useState(false);
  // Beim Kürzen am Anfang rückt die Spur nach, damit der Griff unter dem Finger bleibt
  const [held, setHeld] = useState<number | null>(null);
  /** Der Finger bewegt die Zeitleiste; sonst folgt sie dem Player */
  const touching = useRef(false);
  const time = usePlayerTime(shared);
  const player = shared as unknown as Player | null;
  const total = totalDuration(timeline);

  useEffect(() => {
    if (!player) return;
    const follow = () => {
      if (!touching.current) scroller.current?.scrollTo({ x: player.time * zoom, animated: false });
    };
    follow();
    return player.subscribe(follow);
  }, [player, zoom, half, total]);

  const marks = Array.from({ length: Math.ceil(total) + 1 }, (_, i) => i);
  const every = zoom >= 60 ? 1 : zoom >= 28 ? 2 : 5;
  const music = timeline.audio.filter((a) => a.kind === 'music');
  const voice = timeline.audio.filter((a) => a.kind === 'voice');
  const captions = timeline.subtitlesEnabled ? timeline.subtitles : [];

  return (
    <View style={styles.root} onLayout={(e) => setHalf(e.nativeEvent.layout.width / 2)}>
      <ScrollView
        ref={scroller}
        testID="tracks"
        horizontal
        scrollEnabled={!locked}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="fast"
        accessibilityLabel={t('editor.timeline')}
        accessibilityValue={{ text: formatSeconds(time) }}
        onScrollBeginDrag={() => {
          touching.current = true;
          player?.pause();
        }}
        onScrollEndDrag={(e) => {
          if (!e.nativeEvent.velocity?.x) touching.current = false;
        }}
        onMomentumScrollEnd={() => {
          touching.current = false;
        }}
        onScroll={(e) => {
          if (touching.current) player?.seek(e.nativeEvent.contentOffset.x / zoom);
        }}
      >
        <ScrollView showsVerticalScrollIndicator={false} scrollEnabled={!locked}>
          <Pressable
            onPress={() => onSelect(null)}
            accessible={false}
            style={[styles.content, { width: total * zoom + half * 2, paddingHorizontal: half }]}
          >
            <View style={styles.ruler}>
              {marks
                .filter((s) => s % every === 0)
                .map((s) => (
                  <AppText key={s} variant="caption" style={[styles.mark, { left: s * zoom - 20 }]}>
                    {`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
                  </AppText>
                ))}
            </View>
            <View style={[styles.clips, held !== null && { transform: [{ translateX: (held - total) * zoom }] }]}>
              {timeline.clips.map((clip, i) => (
                <ClipBlock
                  key={clip.id}
                  clip={clip}
                  index={i}
                  file={files.get(sourceOf(clip))}
                  zoom={zoom}
                  selected={isSelected(selection, { kind: 'clip', id: clip.id })}
                  lock={setLocked}
                  onSelect={() => onSelect({ kind: 'clip', id: clip.id })}
                  onTrim={(edge, by, gesture) => onTrim(clip.id, edge, by, gesture)}
                  onHold={(edge) => {
                    setHeld(edge === 'start' ? total : null);
                    player?.showEdge(edge ? { id: clip.id, side: edge } : null);
                  }}
                />
              ))}
            </View>
            {timeline.texts.length ? (
              <Row>
                {timeline.texts.map((x) => (
                  <Block
                    key={x.id}
                    icon="text"
                    label={x.text.trim() || t('editor.textEmpty')}
                    start={x.start}
                    end={x.end}
                    zoom={zoom}
                    color="#6B1743"
                    selected={isSelected(selection, { kind: 'text', id: x.id })}
                    lock={setLocked}
                    onSelect={() => onSelect({ kind: 'text', id: x.id })}
                    onShift={(part, by, gesture) => onShift({ kind: 'text', id: x.id }, part, by, gesture)}
                  />
                ))}
              </Row>
            ) : null}
            {captions.length ? (
              <Row>
                {captions.map((s, i) => (
                  <Block
                    key={i}
                    label={s.text.trim() || t('editor.textEmpty')}
                    start={s.start}
                    end={s.end}
                    zoom={zoom}
                    color="#3C3C44"
                    selected={isSelected(selection, { kind: 'caption', index: i })}
                    lock={setLocked}
                    onSelect={() => onSelect({ kind: 'caption', index: i })}
                    onShift={(part, by, gesture) => onShift({ kind: 'caption', index: i }, part, by, gesture)}
                  />
                ))}
              </Row>
            ) : null}
            {[voice, music].map((items, row) =>
              items.length ? (
                <Row key={row}>
                  {items.map((a) => (
                    <Block
                      key={a.id}
                      icon={a.kind === 'music' ? 'musical-notes' : 'mic'}
                      label={a.kind === 'music' ? a.name : t('editor.voice')}
                      start={a.at}
                      end={a.at + audioLength(timeline, a)}
                      zoom={zoom}
                      color={a.kind === 'music' ? '#1F4A3D' : '#4A3A12'}
                      trimmable={false}
                      selected={isSelected(selection, { kind: 'audio', id: a.id })}
                      lock={setLocked}
                      onSelect={() => onSelect({ kind: 'audio', id: a.id })}
                      onShift={(part, by, gesture) => onShift({ kind: 'audio', id: a.id }, part, by, gesture)}
                    />
                  ))}
                </Row>
              ) : null,
            )}
          </Pressable>
        </ScrollView>
      </ScrollView>
      <Pressable
        testID="add-clips-inline"
        accessibilityRole="button"
        accessibilityLabel={t('editor.addClips')}
        onPress={onAdd}
        style={[styles.add, { backgroundColor: colors.text }]}
      >
        <Icon name="add" size={26} color={colors.background} />
      </Pressable>
      <View pointerEvents="none" style={[styles.playhead, { backgroundColor: colors.text }]} />
    </View>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

function Handle({
  side,
  lock,
  onStart,
  onDrag,
  onEnd,
}: {
  side: 'start' | 'end';
  lock: Lock;
  onStart: () => void;
  onDrag: (dx: number) => void;
  onEnd?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const drag = useDrag({
    onStart: () => {
      lock(true);
      onStart();
    },
    onMove: onDrag,
    onEnd: () => {
      lock(false);
      onEnd?.();
    },
  });
  return (
    <View
      {...drag}
      accessible
      accessibilityLabel={t(side === 'start' ? 'editor.trimStart' : 'editor.trimEnd')}
      style={[styles.handle, side === 'start' ? styles.handleStart : styles.handleEnd]}
    >
      <View
        style={[styles.grip, { backgroundColor: colors.text }, side === 'start' ? styles.gripStart : styles.gripEnd]}
      >
        <View style={[styles.gripLine, { backgroundColor: colors.background }]} />
      </View>
    </View>
  );
}

function Block({
  icon,
  label,
  start,
  end,
  zoom,
  color,
  selected,
  trimmable = true,
  lock,
  onSelect,
  onShift,
}: {
  icon?: IconName;
  label: string;
  start: number;
  end: number;
  zoom: number;
  color: string;
  selected: boolean;
  trimmable?: boolean;
  lock: Lock;
  onSelect: () => void;
  onShift: (part: 'start' | 'end' | 'move', by: number, gesture: string) => void;
}) {
  const { colors } = useTheme();
  const gesture = useRef('');
  const begin = () => {
    gesture.current = `shift-${Date.now()}`;
  };
  const drag = useDrag({
    onStart: () => {
      lock(true);
      begin();
    },
    onMove: (dx) => onShift('move', dx / zoom, gesture.current),
    onEnd: () => lock(false),
  });
  return (
    <View
      style={[
        styles.block,
        {
          left: start * zoom,
          width: Math.max(10, (end - start) * zoom - 2),
          backgroundColor: color,
          borderColor: selected ? colors.text : 'transparent',
          zIndex: selected ? 2 : 1,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onSelect}
        style={styles.blockBody}
      >
        <View {...(selected ? drag : {})} style={styles.blockBody}>
          {icon ? <Icon name={icon} size={13} /> : null}
          <AppText variant="caption" numberOfLines={1} style={styles.blockText}>
            {label}
          </AppText>
        </View>
      </Pressable>
      {selected && trimmable ? (
        <>
          <Handle
            side="start"
            lock={lock}
            onStart={begin}
            onDrag={(dx) => onShift('start', dx / zoom, gesture.current)}
          />
          <Handle side="end" lock={lock} onStart={begin} onDrag={(dx) => onShift('end', dx / zoom, gesture.current)} />
        </>
      ) : null}
    </View>
  );
}

function ClipBlock({
  clip,
  index,
  file,
  zoom,
  selected,
  lock,
  onSelect,
  onTrim,
  onHold,
}: {
  clip: Clip;
  index: number;
  file: File | undefined;
  zoom: number;
  selected: boolean;
  lock: Lock;
  onSelect: () => void;
  onTrim: (edge: 'start' | 'end', by: number, gesture: string) => void;
  /** Griff angefasst oder losgelassen (null) */
  onHold: (edge: 'start' | 'end' | null) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const thumbs = useQuery({
    queryKey: ['clip-thumbs', sourceOf(clip)],
    enabled: !!file,
    staleTime: Infinity,
    retry: false,
    queryFn: () => thumbnails(file as File, clip.duration),
  });
  const width = clipLength(clip) * zoom;
  const gesture = useRef('');
  const begin = (edge: 'start' | 'end') => {
    gesture.current = `trim-${Date.now()}`;
    onHold(edge);
  };
  const tiles = Math.min(200, Math.ceil(width / THUMB_W));
  return (
    <View style={{ width, height: CLIP_H, zIndex: selected ? 2 : 1 }}>
      <Pressable
        testID={`clip-${index}`}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={t('editor.clipLabel', { n: index + 1, len: formatSeconds(clipLength(clip)) })}
        onPress={onSelect}
        style={[styles.tiles, { backgroundColor: file ? colors.surfaceRaised : colors.dangerSoft }]}
      >
        {Array.from({ length: tiles }, (_, i) => {
          const second = clip.start + ((i * THUMB_W) / zoom) * clip.speed;
          const url = thumbs.data?.urls[Math.floor(second / thumbs.data.every)];
          return url ? <Image key={i} source={{ uri: url }} style={styles.tile} /> : null;
        })}
        {file ? null : <Icon name="alert-circle-outline" size={20} tone="danger" />}
        {width > 44 ? (
          <AppText variant="caption" style={styles.length}>
            {`${clipLength(clip).toFixed(1)} s${clip.speed === 1 ? '' : ` · ${clip.speed}×`}`}
          </AppText>
        ) : null}
      </Pressable>
      {selected ? (
        <>
          <View pointerEvents="none" style={[styles.selected, { borderColor: colors.text }]} />
          <Handle
            side="start"
            lock={lock}
            onStart={() => begin('start')}
            onDrag={(dx) => onTrim('start', dx / zoom, gesture.current)}
            onEnd={() => onHold(null)}
          />
          <Handle
            side="end"
            lock={lock}
            onStart={() => begin('end')}
            onDrag={(dx) => onTrim('end', dx / zoom, gesture.current)}
            onEnd={() => onHold(null)}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: '100%' },
  content: { gap: 6, paddingBottom: 8 },
  ruler: { height: 18 },
  mark: { position: 'absolute', width: 40, textAlign: 'center', fontSize: 11, lineHeight: 18 },
  clips: { flexDirection: 'row', height: CLIP_H },
  row: { height: ROW_H },
  tiles: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 1,
    right: 1,
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  tile: { width: THUMB_W, height: CLIP_H },
  length: {
    position: 'absolute',
    left: 6,
    bottom: 5,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(7,7,8,0.72)',
    color: '#FFFFFF',
    fontSize: 11,
  },
  selected: { position: 'absolute', top: -2, bottom: -2, left: 0, right: 0, borderTopWidth: 2, borderBottomWidth: 2 },
  block: { position: 'absolute', height: ROW_H, borderRadius: 7, borderWidth: 2 },
  blockBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6, overflow: 'hidden' },
  blockText: { color: '#FFFFFF', fontSize: 12 },
  handle: { position: 'absolute', top: -2, bottom: -2, width: 28, zIndex: 3, flexDirection: 'row' },
  handleStart: { left: -18, justifyContent: 'flex-end' },
  handleEnd: { right: -18, justifyContent: 'flex-start' },
  grip: { width: 16, alignItems: 'center', justifyContent: 'center' },
  gripStart: { borderTopLeftRadius: 7, borderBottomLeftRadius: 7, marginRight: 10 },
  gripEnd: { borderTopRightRadius: 7, borderBottomRightRadius: 7, marginLeft: 10 },
  gripLine: { width: 2, height: 14, borderRadius: 1 },
  add: {
    position: 'absolute',
    right: 10,
    top: 18 + 6 + (CLIP_H - 44) / 2,
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playhead: { position: 'absolute', left: '50%', top: 16, bottom: 4, width: 2, marginLeft: -1, borderRadius: 1 },
});
