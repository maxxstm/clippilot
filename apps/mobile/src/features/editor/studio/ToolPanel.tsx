import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { Segmented } from '@/components/Segmented';
import { Slider } from '@/components/Slider';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import {
  CAPTION_STYLES,
  FILTERS,
  formatSeconds,
  SPEEDS,
  TEXT_STYLES,
  updateAudio,
  updateClip,
  updateSubtitle,
  updateText,
  type AudioItem,
  type Clip,
  type TextItem,
  type Timeline,
} from '../timeline';
import { TRACKS, type TrackName } from '../music';
import { SOUNDS, type SoundName } from '../sfx';
import { Panel } from './Panel';

export type PanelName = 'speed' | 'volume' | 'crop' | 'filter' | 'text' | 'captions' | 'broll' | 'music' | 'sfx';
type Edit = (next: (t: Timeline) => Timeline, key?: string | null) => void;
const CAPTION_SPOTS = { top: 0.2, middle: 0.5, bottom: 0.7 } as const;
type Spot = keyof typeof CAPTION_SPOTS;
const percent = (n: number) => `${Math.round(n * 100)} %`;

export function ToolPanel({
  name,
  timeline,
  clip,
  text,
  audio,
  captionIndex,
  busy,
  canTranscribe,
  fit,
  edit,
  onAutoCaptions,
  onAddCaption,
  onSelectCaption,
  onRemoveCaption,
  onAddCutaway,
  onAddPool,
  onTrack,
  onOwnMusic,
  onSound,
  onClose,
}: {
  name: PanelName;
  timeline: Timeline;
  clip?: Clip;
  text?: TextItem;
  audio?: AudioItem;
  captionIndex: number | null;
  busy: boolean;
  canTranscribe: boolean;
  /** Zoom, bei dem das ganze Bild sichtbar ist */
  fit: () => number;
  edit: Edit;
  onAutoCaptions: () => void;
  onAddCaption: () => void;
  onSelectCaption: (index: number) => void;
  onRemoveCaption: (index: number) => void;
  onAddCutaway: () => void;
  onAddPool: () => void;
  onTrack: (track: TrackName) => void;
  onOwnMusic: () => void;
  onSound: (sound: SoundName) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const panel = { title: t(`editor.panel.${name}`), onClose, testID: `panel-${name}` };

  if (name === 'speed' && clip)
    return (
      <Panel {...panel}>
        <Choices
          label={panel.title}
          options={SPEEDS.map((s) => ({ value: s, label: `${s.toLocaleString('de-DE')}×` }))}
          value={clip.speed}
          onChange={(speed) => edit((tl) => updateClip(tl, clip.id, { speed }))}
        />
      </Panel>
    );

  if (name === 'volume' && (clip || audio)) {
    const item = (clip ?? audio) as Clip | AudioItem;
    const set = (volume: number) =>
      edit(
        (tl) => (clip ? updateClip(tl, clip.id, { volume }) : updateAudio(tl, item.id, { volume })),
        `volume-${item.id}`,
      );
    return (
      <Panel {...panel}>
        <Slider
          testID="volume"
          label={panel.title}
          min={0}
          max={1}
          value={item.volume}
          display={percent(item.volume)}
          onChange={set}
        />
        {clip && timeline.clips.length > 1 ? (
          <Button
            size="sm"
            variant="ghost"
            label={t('editor.forAll')}
            onPress={() => edit((tl) => ({ ...tl, clips: tl.clips.map((c) => ({ ...c, volume: clip.volume })) }))}
          />
        ) : null}
      </Panel>
    );
  }

  if (name === 'crop' && clip) {
    const set = (patch: Partial<Clip>, key?: string) => edit((tl) => updateClip(tl, clip.id, patch), key);
    return (
      <Panel {...panel}>
        <Slider
          testID="zoom"
          label={t('editor.zoom')}
          min={Math.min(1, Math.max(0.2, fit()))}
          max={3}
          value={clip.zoom}
          display={percent(clip.zoom)}
          onChange={(zoom) => set({ zoom }, `zoom-${clip.id}`)}
        />
        <AppText variant="muted">{t('editor.cropHint')}</AppText>
        <View style={styles.row}>
          <Button size="sm" variant="secondary" label={t('editor.fill')} onPress={() => set({ zoom: 1, x: 0, y: 0 })} />
          <Button
            size="sm"
            variant="secondary"
            label={t('editor.fit')}
            onPress={() => set({ zoom: Math.max(0.2, fit()), x: 0, y: 0 })}
          />
        </View>
      </Panel>
    );
  }

  if (name === 'filter') {
    const current = clip ?? timeline.clips[0];
    return (
      <Panel {...panel}>
        {clip ? null : <AppText variant="muted">{t('editor.filterAll')}</AppText>}
        <Choices
          label={panel.title}
          options={FILTERS.map((f) => ({ value: f, label: t(`editor.filters.${f}`) }))}
          value={current?.filter ?? 'none'}
          onChange={(filter) =>
            edit((tl) =>
              clip ? updateClip(tl, clip.id, { filter }) : { ...tl, clips: tl.clips.map((c) => ({ ...c, filter })) },
            )
          }
        />
      </Panel>
    );
  }

  if (name === 'text' && text) {
    const set = (patch: Partial<TextItem>, key?: string) => edit((tl) => updateText(tl, text.id, patch), key);
    return (
      <Panel {...panel}>
        <TextField
          key={text.id}
          autoFocus={!text.text}
          hideLabel
          label={t('editor.textLabel')}
          placeholder={t('editor.textPlaceholder')}
          value={text.text}
          onChangeText={(value) => set({ text: value }, `text-${text.id}`)}
          multiline
          minHeight={56}
          maxLength={200}
        />
        <Choices
          label={t('editor.style')}
          options={TEXT_STYLES.map((s) => ({ value: s, label: t(`editor.styles.${s}`) }))}
          value={text.style}
          onChange={(style) => set({ style })}
        />
        <Slider
          testID="text-size"
          label={t('editor.size')}
          min={48}
          max={200}
          step={2}
          value={text.size}
          display={String(text.size)}
          onChange={(size) => set({ size }, `size-${text.id}`)}
        />
        <AppText variant="muted">{t('editor.textHint')}</AppText>
      </Panel>
    );
  }

  if (name === 'broll')
    return (
      <Panel {...panel}>
        <AppText variant="muted">{t('editor.brollHint')}</AppText>
        <View style={styles.row}>
          <Button size="sm" variant="secondary" icon="add" label={t('editor.brollHere')} onPress={onAddCutaway} />
          <Button size="sm" variant="secondary" icon="film-outline" label={t('editor.brollPool')} onPress={onAddPool} />
        </View>
        {timeline.brollPool.length ? (
          <>
            <AppText>{t('editor.brollPoolCount', { count: timeline.brollPool.length })}</AppText>
            <Button
              size="sm"
              variant="ghost"
              label={t('editor.brollPoolClear')}
              onPress={() => edit((tl) => ({ ...tl, brollPool: [] }))}
            />
          </>
        ) : null}
        {timeline.broll.some((b) => b.credit) ? (
          <AppText variant="muted">{[...new Set(timeline.broll.flatMap((b) => b.credit ?? []))].join(', ')}</AppText>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          icon="open-outline"
          label={t('editor.pexels')}
          onPress={() => void Linking.openURL('https://www.pexels.com')}
        />
      </Panel>
    );

  if (name === 'sfx')
    return (
      <Panel {...panel}>
        <View style={styles.row}>
          {SOUNDS.map((k) => (
            <Button
              key={k}
              size="sm"
              variant="secondary"
              testID={`sfx-${k}`}
              label={t(`editor.sounds.${k}`)}
              onPress={() => onSound(k)}
            />
          ))}
        </View>
        <AppText variant="caption" tone="textMuted">
          {t('editor.soundHint')}
        </AppText>
      </Panel>
    );

  if (name === 'music') {
    const current = timeline.audio.find((a) => a.kind === 'music');
    const track = TRACKS.find((k) => current?.name === t(`editor.tracks.${k}`));
    return (
      <Panel {...panel}>
        <Choices<string>
          label={panel.title}
          options={TRACKS.map((k) => ({ value: k, label: t(`editor.tracks.${k}`) }))}
          value={track ?? ''}
          onChange={(k) => onTrack(k as TrackName)}
        />
        <Button
          size="sm"
          variant="secondary"
          icon="folder-open-outline"
          label={t('editor.ownMusic')}
          onPress={onOwnMusic}
        />
        {current ? (
          <>
            <Slider
              testID="music-volume"
              label={t('editor.tool.volume')}
              min={0}
              max={1}
              value={current.volume}
              display={percent(current.volume)}
              onChange={(volume) => edit((tl) => updateAudio(tl, current.id, { volume }), `volume-${current.id}`)}
            />
            <View style={styles.toggle}>
              <AppText variant="label" style={styles.fill}>
                {t('editor.duck')}
              </AppText>
              <Toggle
                label={t('editor.duck')}
                value={current.duck}
                onChange={(duck) => edit((tl) => updateAudio(tl, current.id, { duck }))}
              />
            </View>
          </>
        ) : null}
      </Panel>
    );
  }

  if (name === 'captions') {
    const spot = (Object.keys(CAPTION_SPOTS) as Spot[]).reduce((a, b) =>
      Math.abs(CAPTION_SPOTS[b] - timeline.captionY) < Math.abs(CAPTION_SPOTS[a] - timeline.captionY) ? b : a,
    );
    return (
      <Panel {...panel}>
        <View style={styles.row}>
          <Button
            size="sm"
            variant="secondary"
            icon="sparkles-outline"
            testID="auto-captions"
            label={t(busy ? 'editor.autoSubtitlesBusy' : 'editor.autoSubtitles')}
            loading={busy}
            disabled={!canTranscribe}
            onPress={onAutoCaptions}
          />
          <Button
            size="sm"
            variant="ghost"
            icon="add"
            testID="add-caption"
            label={t('editor.addSubtitle')}
            onPress={onAddCaption}
          />
        </View>
        {timeline.subtitles.length ? (
          <>
            <View style={styles.toggle}>
              <AppText variant="label" style={styles.fill}>
                {t('editor.subtitlesOn')}
              </AppText>
              <Toggle
                label={t('editor.subtitlesOn')}
                value={timeline.subtitlesEnabled}
                onChange={(on) => edit((tl) => ({ ...tl, subtitlesEnabled: on }))}
              />
            </View>
            <Choices
              label={t('editor.style')}
              options={CAPTION_STYLES.map((s) => ({ value: s, label: t(`editor.styles.${s}`) }))}
              value={timeline.captionStyle}
              onChange={(captionStyle) => edit((tl) => ({ ...tl, captionStyle }))}
            />
            <Segmented
              options={(Object.keys(CAPTION_SPOTS) as Spot[]).map((s) => ({ value: s, label: t(`editor.spots.${s}`) }))}
              value={spot}
              onChange={(s) => edit((tl) => ({ ...tl, captionY: CAPTION_SPOTS[s] }))}
            />
            {timeline.subtitles.map((s, i) =>
              i === captionIndex ? (
                <View key={i} style={styles.line}>
                  <View style={styles.fill}>
                    <TextField
                      hideLabel
                      autoFocus={!s.text}
                      label={t('editor.subtitleText', { n: i + 1 })}
                      value={s.text}
                      onChangeText={(value) => edit((tl) => updateSubtitle(tl, i, { text: value }), `caption-${i}`)}
                      maxLength={200}
                    />
                  </View>
                  <IconButton
                    plain
                    icon="trash-outline"
                    tone="danger"
                    label={t('editor.tool.delete')}
                    onPress={() => onRemoveCaption(i)}
                  />
                </View>
              ) : (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={t('editor.subtitleText', { n: i + 1 })}
                  onPress={() => onSelectCaption(i)}
                  style={styles.line}
                >
                  <AppText variant="caption">{formatSeconds(s.start)}</AppText>
                  <AppText style={styles.fill} numberOfLines={1}>
                    {s.text || t('editor.textEmpty')}
                  </AppText>
                </Pressable>
              ),
            )}
          </>
        ) : null}
      </Panel>
    );
  }
  return null;
}

/** Eine Zeile zum Auswählen, umbrechend. */
function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <View role="radiogroup" accessibilityLabel={label} style={styles.row}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            role="radio"
            aria-checked={active}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={[
              styles.choice,
              transition,
              {
                borderRadius: radius.pill,
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? colors.primarySoft : colors.surfaceRaised,
              },
            ]}
          >
            <AppText variant="label" style={styles.choiceText}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  choice: {
    minHeight: 44,
    minWidth: 52,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  choiceText: { fontSize: 15 },
});
