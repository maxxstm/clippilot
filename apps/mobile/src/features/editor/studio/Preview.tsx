import { useRef, useState, type RefCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

import { outsideSafe, OUT_H, OUT_W, SAFE, type Box } from '../compose';
import type { Player } from '../player';
import type { Selection } from './selection';
import { useDrag } from './useDrag';
import { usePlayerTime } from './usePlayer';

/**
 * Livebild des Schnitts. Texte lassen sich antippen und verschieben, bei gewähltem Clip verschiebt
 * das Ziehen den Bildausschnitt. Ein Tipp ins Bild startet oder stoppt.
 */
export function Preview({
  player,
  canvasRef,
  selection,
  onSelect,
  onMoveText,
  onMoveClip,
}: {
  player: Player | null;
  canvasRef: RefCallback<HTMLCanvasElement>;
  selection: Selection;
  onSelect: (s: Selection) => void;
  /** Strecke als Anteil der Bildgröße seit dem Anfassen */
  onMoveText: (id: string, dx: number, dy: number, gesture: string) => void;
  onMoveClip: (id: string, dx: number, dy: number, gesture: string) => void;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  // Rahmen des gewählten Textes folgt der Zeit
  usePlayerTime(player);
  const wrap = useRef<HTMLDivElement>(null);
  const grabbed = useRef<{ target: Selection; gesture: string }>({ target: null, gesture: '' });
  const at = useRef({ x: 0, y: 0 });
  const [moving, setMoving] = useState(false);
  const size = () => wrap.current?.getBoundingClientRect() ?? { left: 0, top: 0, width: 1, height: 1 };

  const hitText = (): string | null => {
    const r = size();
    const x = ((at.current.x - r.left) / r.width) * OUT_W;
    const y = ((at.current.y - r.top) / r.height) * OUT_H;
    const inside = (b: Box) => x >= b.x - 30 && x <= b.x + b.w + 30 && y >= b.y - 30 && y <= b.y + b.h + 30;
    return [...(player?.boxes ?? [])].reverse().find(([, b]) => inside(b))?.[0] ?? null;
  };
  const drag = useDrag({
    onStart: () => {
      const id = hitText();
      const target: Selection = id ? { kind: 'text', id } : selection?.kind === 'clip' ? selection : null;
      grabbed.current = { target, gesture: `move-${Date.now()}` };
      setMoving(target?.kind === 'text');
    },
    onMove: (dx, dy) => {
      const { target, gesture } = grabbed.current;
      const r = size();
      if (target?.kind === 'text') onMoveText(target.id, dx / r.width, dy / r.height, gesture);
      else if (target?.kind === 'clip') onMoveClip(target.id, dx / r.width, dy / r.height, gesture);
    },
    onEnd: (moved) => {
      const { target } = grabbed.current;
      setMoving(false);
      if (target?.kind === 'text') onSelect(target);
      else if (!moved) player?.toggle();
    },
  });
  const box = selection?.kind === 'text' ? player?.boxes.get(selection.id) : undefined;
  // Hilfsflächen nur, wenn sie gerade etwas sagen: beim Verschieben oder wenn der gewählte Text verdeckt würde
  const covered = !!box && outsideSafe(box);
  const zone = (style: React.CSSProperties) => (
    <div
      aria-hidden
      style={{ position: 'absolute', pointerEvents: 'none', background: `${colors.primary}3D`, ...style }}
    />
  );
  return (
    <div
      ref={wrap}
      data-testid="studio-preview"
      {...drag}
      onPointerDown={(e) => {
        at.current = { x: e.clientX, y: e.clientY };
        drag.onPointerDown(e);
      }}
      style={{
        position: 'relative',
        height: '100%',
        maxWidth: '100%',
        aspectRatio: '9 / 16',
        margin: '0 auto',
        overflow: 'hidden',
        borderRadius: radius.md,
        background: '#000',
        touchAction: 'none',
        cursor: 'pointer',
      }}
    >
      <canvas ref={canvasRef} role="img" aria-label={t('editor.preview')} style={{ width: '100%', height: '100%' }} />
      {moving || covered ? (
        <div data-testid="safe-zones">
          {zone({ left: 0, right: 0, top: 0, height: `${(SAFE.top / OUT_H) * 100}%` })}
          {zone({ left: 0, right: 0, bottom: 0, height: `${(1 - SAFE.bottom / OUT_H) * 100}%` })}
          {zone({
            right: 0,
            width: `${(1 - SAFE.right / OUT_W) * 100}%`,
            top: `${(SAFE.top / OUT_H) * 100}%`,
            bottom: `${(1 - SAFE.bottom / OUT_H) * 100}%`,
          })}
        </div>
      ) : null}
      {covered ? (
        <div
          role="status"
          style={{
            position: 'absolute',
            left: 8,
            right: 8,
            top: 8,
            padding: '6px 10px',
            borderRadius: radius.sm,
            background: colors.surface,
            color: colors.text,
            fontSize: 12,
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          {t('editor.safeZone')}
        </div>
      ) : null}
      {box ? (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            pointerEvents: 'none',
            left: `${(box.x / OUT_W) * 100}%`,
            top: `${(box.y / OUT_H) * 100}%`,
            width: `${(box.w / OUT_W) * 100}%`,
            height: `${(box.h / OUT_H) * 100}%`,
            border: `1.5px solid ${colors.highlight}`,
            borderRadius: 6,
          }}
        />
      ) : null}
    </div>
  );
}
