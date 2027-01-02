import { useQuery } from '@tanstack/react-query';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';

import { Icon, type IconName } from '@/components/Icon';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import type { Player } from '../player';
import { thumbnails } from '../renderEngine';
import { audioLength, clipLength, formatSeconds, sourceOf, totalDuration, type Clip, type Timeline } from '../timeline';
import { isSelected, type Selection } from './selection';
import { useDrag } from './useDrag';
import { usePlayerTime } from './usePlayer';

const CLIP_H = 58;
const ROW_H = 28;
const THUMB_W = 40;

/**
 * Zeitleiste wie in Schnitt-Apps: Der Abspielkopf steht fest in der Mitte, die Spuren laufen darunter durch.
 * Wischen spult, Antippen wählt aus, die Griffe am gewählten Block kürzen.
 */
export function Tracks({
  timeline,
  player,
  files,
  selection,
  zoom,
  onSelect,
  onTrim,
  onShift,
  onAdd,
}: {
  timeline: Timeline;
  player: Player | null;
  files: Map<string, File>;
  selection: Selection;
  /** Pixel pro Sekunde */
  zoom: number;
  onSelect: (s: Selection) => void;
  /** Clip kürzen: Sekunden im fertigen Video seit dem Anfassen */
  onTrim: (id: string, edge: 'start' | 'end', by: number, gesture: string) => void;
  /** Text, Untertitel oder Tonspur verschieben oder kürzen */
  onShift: (s: NonNullable<Selection>, part: 'start' | 'end' | 'move', by: number, gesture: string) => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const scroller = useRef<HTMLDivElement>(null);
  const [half, setHalf] = useState(180);
  // Beim Kürzen am Anfang rückt die Spur nach, damit der Griff unter dem Finger bleibt
  const [held, setHeld] = useState<number | null>(null);
  const time = usePlayerTime(player);
  const total = totalDuration(timeline);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setHalf(el.clientWidth / 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Player → Zeitleiste
  useEffect(() => {
    const el = scroller.current;
    if (!player || !el) return;
    const follow = () => {
      const left = player.time * zoom;
      if (Math.abs(el.scrollLeft - left) > 1) el.scrollLeft = left;
    };
    follow();
    return player.subscribe(follow);
  }, [player, zoom, half, total]);

  // Zeitleiste → Player
  const onScroll = () => {
    const el = scroller.current;
    if (!player || !el || player.playing) return;
    const next = el.scrollLeft / zoom;
    if (Math.abs(next - player.time) * zoom > 1.5) player.seek(next);
  };
  const mouse = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const onKey = (e: KeyboardEvent) => {
    if (!player) return;
    const step = e.shiftKey ? 1 : 0.1;
    if (e.key === 'ArrowRight') player.seek(player.time + step);
    else if (e.key === 'ArrowLeft') player.seek(player.time - step);
    else if (e.key === ' ') player.toggle();
    else return;
    e.preventDefault();
  };

  const marks = Array.from({ length: Math.ceil(total) + 1 }, (_, i) => i);
  const every = zoom >= 60 ? 1 : zoom >= 28 ? 2 : 5;
  const music = timeline.audio.filter((a) => a.kind === 'music');
  const voice = timeline.audio.filter((a) => a.kind === 'voice');
  const sounds = timeline.audio.filter((a) => a.kind === 'sfx');
  const captions = timeline.subtitlesEnabled ? timeline.subtitles : [];

  return (
    <div style={{ position: 'relative', height: '100%' }}>
      <div
        ref={scroller}
        data-testid="tracks"
        role="slider"
        tabIndex={0}
        aria-label={t('editor.timeline')}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={time}
        aria-valuetext={formatSeconds(time)}
        onKeyDown={onKey}
        onScroll={onScroll}
        onTouchStart={() => player?.pause()}
        onWheel={(e) => {
          player?.pause();
          if (scroller.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) scroller.current.scrollLeft += e.deltaY;
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || !scroller.current) return;
          player?.pause();
          mouse.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false };
        }}
        onPointerMove={(e) => {
          if (!mouse.current || !scroller.current || !e.buttons) return;
          if (Math.abs(e.clientX - mouse.current.x) > 4) mouse.current.moved = true;
          if (mouse.current.moved) scroller.current.scrollLeft = mouse.current.left - (e.clientX - mouse.current.x);
        }}
        onClick={() => {
          if (!mouse.current?.moved) onSelect(null);
          mouse.current = null;
        }}
        style={{
          height: '100%',
          overflowX: 'auto',
          overflowY: 'auto',
          scrollbarWidth: 'none',
          outlineOffset: -2,
          touchAction: 'pan-x pan-y',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: total * zoom,
            minHeight: '100%',
            padding: `0 ${half}px`,
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            paddingBottom: 8,
          }}
        >
          <div aria-hidden style={{ position: 'relative', height: 18, flexShrink: 0 }}>
            {marks
              .filter((s) => s % every === 0)
              .map((s) => (
                <span
                  key={s}
                  style={{
                    position: 'absolute',
                    left: s * zoom,
                    transform: 'translateX(-50%)',
                    fontFamily: fonts.medium,
                    fontSize: 11,
                    lineHeight: '18px',
                    color: colors.textMuted,
                  }}
                >
                  {`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`}
                </span>
              ))}
          </div>

          <div
            style={{
              display: 'flex',
              height: CLIP_H,
              flexShrink: 0,
              position: 'relative',
              transform: held === null ? undefined : `translateX(${(held - total) * zoom}px)`,
            }}
          >
            {timeline.clips.map((clip, i) => (
              <ClipBlock
                key={clip.id}
                clip={clip}
                index={i}
                file={files.get(sourceOf(clip))}
                zoom={zoom}
                selected={isSelected(selection, { kind: 'clip', id: clip.id })}
                onSelect={() => onSelect({ kind: 'clip', id: clip.id })}
                onTrim={(edge, by, gesture) => onTrim(clip.id, edge, by, gesture)}
                onHold={(edge) => {
                  setHeld(edge === 'start' ? total : null);
                  player?.showEdge(edge ? { id: clip.id, side: edge } : null);
                }}
              />
            ))}
          </div>

          {timeline.broll.length ? (
            <Row>
              {timeline.broll.map((b) => (
                <Block
                  key={b.id}
                  testID="track-broll"
                  icon="film-outline"
                  label="B-Roll"
                  start={b.start}
                  end={b.end}
                  zoom={zoom}
                  color="#1D4560"
                  selected={isSelected(selection, { kind: 'broll', id: b.id })}
                  onSelect={() => onSelect({ kind: 'broll', id: b.id })}
                  onShift={(part, by, gesture) => onShift({ kind: 'broll', id: b.id }, part, by, gesture)}
                />
              ))}
            </Row>
          ) : null}
          {timeline.texts.length ? (
            <Row>
              {timeline.texts.map((x) => (
                <Block
                  key={x.id}
                  testID="track-text"
                  icon="text"
                  label={x.text.trim() || t('editor.textEmpty')}
                  start={x.start}
                  end={x.end}
                  zoom={zoom}
                  color="#6B1743"
                  selected={isSelected(selection, { kind: 'text', id: x.id })}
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
                  testID="track-caption"
                  label={s.text.trim() || t('editor.textEmpty')}
                  start={s.start}
                  end={s.end}
                  zoom={zoom}
                  color="#3C3C44"
                  selected={isSelected(selection, { kind: 'caption', index: i })}
                  onSelect={() => onSelect({ kind: 'caption', index: i })}
                  onShift={(part, by, gesture) => onShift({ kind: 'caption', index: i }, part, by, gesture)}
                />
              ))}
            </Row>
          ) : null}
          {[voice, sounds, music].map((items, row) =>
            items.length ? (
              <Row key={row}>
                {items.map((a) => (
                  <Block
                    key={a.id}
                    testID={`track-${a.kind}`}
                    icon={a.kind === 'music' ? 'musical-notes' : a.kind === 'sfx' ? 'notifications' : 'mic'}
                    label={a.kind === 'voice' ? t('editor.voice') : a.name}
                    start={a.at}
                    end={a.at + audioLength(timeline, a)}
                    zoom={zoom}
                    color={a.kind === 'music' ? '#1F4A3D' : a.kind === 'sfx' ? '#23365C' : '#4A3A12'}
                    trimmable={false}
                    selected={isSelected(selection, { kind: 'audio', id: a.id })}
                    onSelect={() => onSelect({ kind: 'audio', id: a.id })}
                    onShift={(part, by, gesture) => onShift({ kind: 'audio', id: a.id }, part, by, gesture)}
                  />
                ))}
              </Row>
            ) : null,
          )}
        </div>
      </div>
      {/* Immer erreichbar, egal wie weit die Zeitleiste gescrollt ist */}
      <button
        type="button"
        data-testid="add-clips-inline"
        aria-label={t('editor.addClips')}
        onClick={onAdd}
        style={{
          position: 'absolute',
          zIndex: 6,
          right: 10,
          top: 18 + 6 + (CLIP_H - 44) / 2,
          width: 44,
          height: 44,
          border: 0,
          borderRadius: 12,
          background: colors.text,
          boxShadow: '0 0 0 4px rgba(0,0,0,0.55)',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="add" size={26} color={colors.background} />
      </button>
      <div
        aria-hidden
        style={{
          position: 'absolute',
          zIndex: 5,
          left: '50%',
          top: 16,
          bottom: 4,
          width: 2,
          marginLeft: -1,
          borderRadius: 1,
          background: colors.text,
          boxShadow: '0 0 6px rgba(0,0,0,0.8)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div style={{ position: 'relative', height: ROW_H, flexShrink: 0 }}>{children}</div>;
}

function Handle({
  side,
  onDrag,
  onStart,
  onEnd,
}: {
  side: 'start' | 'end';
  onStart: () => void;
  onDrag: (dx: number) => void;
  onEnd: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const drag = useDrag({ onStart, onMove: onDrag, onEnd });
  return (
    <div
      {...drag}
      data-testid={`handle-${side}`}
      title={t(side === 'start' ? 'editor.trimStart' : 'editor.trimEnd')}
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        top: -2,
        bottom: -2,
        [side === 'start' ? 'left' : 'right']: -16,
        width: 26,
        zIndex: 3,
        cursor: 'ew-resize',
        touchAction: 'none',
        display: 'flex',
        justifyContent: side === 'start' ? 'flex-end' : 'flex-start',
        padding: side === 'start' ? '0 10px 0 0' : '0 0 0 10px',
      }}
    >
      <div
        style={{
          width: 16,
          background: colors.text,
          borderRadius: side === 'start' ? '7px 0 0 7px' : '0 7px 7px 0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div style={{ width: 2, height: 14, borderRadius: 1, background: colors.background }} />
      </div>
    </div>
  );
}

const blockText: CSSProperties = {
  fontFamily: fonts.medium,
  fontSize: 12,
  color: '#FFFFFF',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

function Block({
  icon,
  label,
  start,
  end,
  zoom,
  color,
  selected,
  trimmable = true,
  onSelect,
  onShift,
  testID,
}: {
  icon?: IconName;
  label: string;
  start: number;
  end: number;
  zoom: number;
  color: string;
  selected: boolean;
  trimmable?: boolean;
  onSelect: () => void;
  onShift: (part: 'start' | 'end' | 'move', by: number, gesture: string) => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const gesture = useRef('');
  const begin = () => {
    gesture.current = `shift-${Date.now()}`;
  };
  const drag = useDrag({ onStart: begin, onMove: (dx) => onShift('move', dx / zoom, gesture.current) });
  return (
    <div
      data-testid={testID}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={label}
      {...(selected ? drag : {})}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.stopPropagation();
        onSelect();
      }}
      style={{
        position: 'absolute',
        left: start * zoom,
        width: Math.max(10, (end - start) * zoom - 2),
        height: ROW_H,
        borderRadius: 7,
        background: color,
        boxShadow: selected ? `inset 0 0 0 2px ${colors.text}` : undefined,
        zIndex: selected ? 2 : 1,
        cursor: selected ? 'grab' : 'pointer',
        touchAction: selected ? 'none' : 'pan-x pan-y',
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 5, height: '100%', padding: '0 8px', overflow: 'hidden' }}
      >
        {icon ? <Icon name={icon} size={13} /> : null}
        <span style={blockText}>{label}</span>
      </div>
      {selected && trimmable ? (
        <>
          <Handle
            side="start"
            onStart={begin}
            onDrag={(dx) => onShift('start', dx / zoom, gesture.current)}
            onEnd={() => undefined}
          />
          <Handle
            side="end"
            onStart={begin}
            onDrag={(dx) => onShift('end', dx / zoom, gesture.current)}
            onEnd={() => undefined}
          />
        </>
      ) : null}
    </div>
  );
}

function ClipBlock({
  clip,
  index,
  file,
  zoom,
  selected,
  onSelect,
  onTrim,
  onHold,
}: {
  clip: Clip;
  index: number;
  file: File | undefined;
  zoom: number;
  selected: boolean;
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
    <div
      data-testid={`clip-${index}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={t('editor.clipLabel', { n: index + 1, len: formatSeconds(clipLength(clip)) })}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.stopPropagation();
        onSelect();
      }}
      style={{
        position: 'relative',
        width,
        flexShrink: 0,
        height: CLIP_H,
        zIndex: selected ? 2 : 1,
        cursor: 'pointer',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: '0 1px',
          borderRadius: 8,
          overflow: 'hidden',
          background: file ? colors.surfaceRaised : colors.dangerSoft,
          display: 'flex',
        }}
      >
        {Array.from({ length: tiles }, (_, i) => {
          const second = clip.start + ((i * THUMB_W) / zoom) * clip.speed;
          const url = thumbs.data?.urls[Math.floor(second / thumbs.data.every)];
          return url ? (
            <img
              key={i}
              src={url}
              alt=""
              draggable={false}
              style={{ width: THUMB_W, height: CLIP_H, objectFit: 'cover', flexShrink: 0, pointerEvents: 'none' }}
            />
          ) : null;
        })}
      </div>
      {file ? null : (
        <div
          style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="alert-circle-outline" size={20} tone="danger" />
        </div>
      )}
      {width > 44 ? (
        <span
          style={{
            ...blockText,
            position: 'absolute',
            left: 6,
            bottom: 5,
            padding: '1px 6px',
            borderRadius: 6,
            background: 'rgba(7,7,8,0.72)',
            fontSize: 11,
          }}
        >
          {`${clipLength(clip).toFixed(1)} s${clip.speed === 1 ? '' : ` · ${clip.speed}×`}`}
        </span>
      ) : null}
      {selected ? (
        <>
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: '-2px 0',
              borderTop: `2px solid ${colors.text}`,
              borderBottom: `2px solid ${colors.text}`,
              pointerEvents: 'none',
            }}
          />
          <Handle
            side="start"
            onStart={() => begin('start')}
            onDrag={(dx) => onTrim('start', dx / zoom, gesture.current)}
            onEnd={() => onHold(null)}
          />
          <Handle
            side="end"
            onStart={() => begin('end')}
            onDrag={(dx) => onTrim('end', dx / zoom, gesture.current)}
            onEnd={() => onHold(null)}
          />
        </>
      ) : null}
    </div>
  );
}
