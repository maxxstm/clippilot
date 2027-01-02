import { useQueryClient } from '@tanstack/react-query';
import { router, useNavigation } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Icon } from '@/components/Icon';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { useIdea } from '@/features/ideas/api';
import { parseShotList } from '@/features/ideas/model';
import { useActiveBrand } from '@/features/profile/brands';
import { layout } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { addTrack as addOwnTrack, runAutocut, type AutocutResult, type AutocutStep } from '../autocutRun';
import { soundFile, type SoundName } from '../sfx';
import type { TrackName } from '../music';
import { TranscribeError, transcribeTimeline, useArchiveProject, useSaveProject, type useProject } from '../api';
import { filesFor, keepFile, pickFiles, pruneFiles, restoreFiles } from '../fileStore';
import { fitZoom } from '../compose';
import { commit, redo, startHistory, undo } from '../history';
import { coverImage, probeDuration, RenderError, speechTrack } from '../renderEngine';
import { speechRanges } from '../silence';
import { spokenText } from '../teleprompter';
import { activeVersions, keepVersions, versionPaths } from '../versions';
import {
  addAudio,
  addBroll,
  addClip,
  addSubtitle,
  addText,
  clipOffset,
  duplicateClip,
  formatSeconds,
  keepRanges,
  MAX_DURATION,
  moveClip,
  parseTimeline,
  removeAudio,
  removeBroll,
  removeClip,
  removeSubtitle,
  removeText,
  shiftBroll,
  shiftSpan,
  sourcesOf,
  splitAt,
  totalDuration,
  trimClip,
  updateAudio,
  updateClip,
  updateSubtitle,
  updateText,
  type Timeline,
} from '../timeline';
import { CameraRecorder } from './CameraRecorder';
import { AddClips, ScenePlan, SceneHint } from './Scenes';
import { ExportView } from './ExportView';
import { ToolPanel, type PanelName } from './ToolPanel';
import { Preview } from './Preview';
import type { Selection } from './selection';
import { Toolbar, type Tool } from './Toolbar';
import { Tracks } from './Tracks';
import { usePlayer, usePlayerTime, usePlaying } from './usePlayer';
import { VersionsView } from './VersionsView';
import { useVoice } from './useVoice';

type Project = NonNullable<ReturnType<typeof useProject>['data']>;
type Message = { text: string; tone: 'danger' | 'info' | 'success' };

const newId = () => crypto.randomUUID();
const ZOOMS = [16, 28, 44, 70, 110, 170];

const captionError = (code: TranscribeError['code']) =>
  (
    ({
      no_transcriber: 'editor.noTranscriber',
      limit: 'editor.transcribeLimit',
      busy: 'editor.transcribeBusy',
      failed: 'editor.transcribeFailed',
    }) as const
  )[code];

/** Schnitt-Studio (D-069): Livebild, Zeitleiste und Werkzeuge auf einem Bildschirm. */
export function Studio({ project, startCamera }: { project: Project; startCamera?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const navigation = useNavigation();
  const queryClient = useQueryClient();
  const save = useSaveProject();
  const archive = useArchiveProject();
  const { brand } = useActiveBrand();
  const idea = useIdea(project.idea_id ?? undefined);
  const shots = useMemo(() => parseShotList(idea.data?.shot_list), [idea.data?.shot_list]);

  const files = useMemo(() => filesFor(project.id), [project.id]);
  const [filesVersion, setFilesVersion] = useState(0);
  const [restoring, setRestoring] = useState(true);
  const [history, setHistory] = useState(() => startHistory(parseTimeline(project.timeline_json)));
  const timeline = history.present;
  const [title, setTitle] = useState(project.title);
  const [caption, setCaption] = useState(project.caption);
  const [outputPath, setOutputPath] = useState(project.output_path);
  const [selection, setSelection] = useState<Selection>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [sheet, setSheet] = useState<'add' | 'details' | 'script' | 'delete' | null>(null);
  const [exporting, setExporting] = useState(false);
  const [versioning, setVersioning] = useState(false);
  const [working, setWorking] = useState<'captions' | 'pauses' | 'auto' | null>(null);
  const [step, setStep] = useState<AutocutStep>('cut');
  const [message, setMessage] = useState<Message | null>(null);
  const [zoom, setZoom] = useState(2);
  const [camera, setCamera] = useState(!!startCamera);
  const { player, canvasRef } = usePlayer(timeline, files, filesVersion);
  const playing = usePlaying(player);
  const gesture = useRef<{ key: string; base: Timeline } | null>(null);

  const total = totalDuration(timeline);
  const empty = !timeline.clips.length;
  const missing = restoring ? [] : sourcesOf(timeline).filter((s) => !files.has(s.id));
  const tooLong = total > MAX_DURATION;
  const pps = ZOOMS[zoom] as number;

  /** Jede Änderung am Schnitt läuft hier durch, damit Rückgängig alles kennt. */
  const edit = useCallback((next: (current: Timeline) => Timeline, key: string | null = null) => {
    setHistory((h) => {
      const changed = next(h.present);
      return changed === h.present ? h : commit(h, { ...keepVersions(h.present, changed), exported: false }, key);
    });
  }, []);
  /** Ziehen: immer vom Stand beim Anfassen aus rechnen, sonst summieren sich Rundungen. */
  const drag = (key: string, next: (base: Timeline) => Timeline) => {
    if (gesture.current?.key !== key) gesture.current = { key, base: timeline };
    const { base } = gesture.current;
    edit(() => next(base), key);
  };

  useEffect(() => {
    let alive = true;
    void restoreFiles(project.id).then(() => {
      if (!alive) return;
      setRestoring(false);
      setFilesVersion((v) => v + 1);
    });
    void pruneFiles();
    return () => {
      alive = false;
    };
  }, [project.id]);

  // Automatisch speichern: kurz nach der letzten Änderung und beim Verlassen
  const latest = useRef({ title, caption, timeline });
  const saved = useRef({ title, caption, timeline });
  const flush = useRef(() => {});
  useEffect(() => {
    latest.current = { title, caption, timeline };
    flush.current = () => {
      const now = latest.current;
      const was = saved.current;
      if (now.title === was.title && now.caption === was.caption && now.timeline === was.timeline) return;
      saved.current = now;
      save.mutate({ id: project.id, ...now });
    };
    const handle = setTimeout(() => flush.current(), 1000);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save ist bei jedem Rendern neu
  }, [title, caption, timeline, project.id]);
  useEffect(() => () => flush.current(), []);

  // Hinweise verschwinden von selbst, Fehler bleiben bis zur nächsten Aktion
  useEffect(() => {
    if (!message || message.tone === 'danger') return;
    const handle = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(handle);
  }, [message]);

  const addFiles = async (picked: File[]) => {
    setMessage(null);
    let last = timeline;
    const at = totalDuration(timeline);
    for (const file of picked) {
      // Fehlende Dateien wieder zuordnen (gleicher Name und gleiche Größe)
      const lost = sourcesOf(last).find((s) => !files.has(s.id) && s.name === file.name && s.size === file.size);
      if (lost) {
        await keepFile(project.id, lost.id, file);
        continue;
      }
      try {
        const duration = await probeDuration(file);
        const id = newId();
        await keepFile(project.id, id, file);
        last = addClip(last, { id, name: file.name, size: file.size, duration });
      } catch {
        setMessage({ text: t('editor.unreadable', { name: file.name }), tone: 'danger' });
      }
    }
    const added = last.clips.slice(timeline.clips.length);
    if (added.length) {
      const cover = timeline.cover ?? (await coverImage(last, files).catch(() => undefined));
      edit((tl) => ({ ...tl, clips: [...tl.clips, ...added], cover }));
    }
    setFilesVersion((v) => v + 1);
    if (added.length) setTimeout(() => player?.seek(at), 50);
  };
  const onPick = (camera: boolean) => {
    // Der Dateidialog muss direkt aus dem Tipp heraus aufgehen
    const picking = pickFiles('video', camera);
    setSheet(null);
    void picking.then(addFiles);
  };

  const openCameraView = () => {
    player?.pause();
    setSheet(null);
    setCamera(true);
  };

  const addTrack = async (file: File, kind: 'music' | 'voice', at = 0) => {
    try {
      const duration = await probeDuration(file, 'audio');
      const id = newId();
      await keepFile(project.id, id, file);
      edit((tl) => addAudio(tl, { id, kind, name: file.name.replace(/\.\w+$/, ''), size: file.size, duration, at }));
      setFilesVersion((v) => v + 1);
      setSelection({ kind: 'audio', id });
      setPanel('volume');
    } catch {
      setMessage({ text: t('editor.unreadable', { name: file.name }), tone: 'danger' });
    }
  };
  /** Legt den Effekt an die Stelle unter dem Abspielkopf und spielt ihn einmal zum Anhören. */
  const addSound = async (sound: SoundName) => {
    const at = player?.time ?? 0;
    const label = t(`editor.sounds.${sound}`);
    const { file, duration } = soundFile(sound, label);
    const url = URL.createObjectURL(file);
    const preview = new Audio(url);
    preview.onended = () => URL.revokeObjectURL(url);
    void preview.play().catch(() => URL.revokeObjectURL(url));
    const id = newId();
    await keepFile(project.id, id, file);
    edit((tl) => addAudio(tl, { id, kind: 'sfx', name: label, size: file.size, duration, at }));
    setFilesVersion((v) => v + 1);
  };
  const voiceAt = useRef(0);
  const voice = useVoice(
    (file) => {
      player?.pause();
      void addTrack(file, 'voice', voiceAt.current);
    },
    () => setMessage({ text: t('editor.noMic'), tone: 'danger' }),
  );
  const onVoice = async () => {
    if (voice.recording) return voice.stop();
    setMessage(null);
    if (!player) return;
    if (player.time >= total - 0.2) player.seek(0);
    voiceAt.current = player.time;
    if (await voice.start()) player.play();
  };

  const onCaptions = async () => {
    setMessage(null);
    setWorking('captions');
    try {
      const subtitles = await transcribeTimeline(timeline, files, brand?.language === 'en' ? 'en' : 'de');
      if (subtitles.length) edit((tl) => ({ ...tl, subtitles, subtitlesEnabled: true }));
      else setMessage({ text: t('editor.noSpeech'), tone: 'info' });
    } catch (err) {
      const code = err instanceof TranscribeError ? err.code : 'failed';
      setMessage({ text: t(captionError(code)), tone: 'danger' });
    } finally {
      setWorking(null);
    }
  };

  const onPauses = async () => {
    setMessage(null);
    setWorking('pauses');
    try {
      const ranges = speechRanges(await speechTrack(timeline, files), 16000);
      const next = keepRanges(timeline, ranges, newId);
      const gone = total - totalDuration(next);
      if (gone < 0.3) setMessage({ text: t('editor.noPauses'), tone: 'info' });
      else {
        edit(() => next);
        setSelection(null);
        setMessage({ text: t('editor.pausesCut', { seconds: formatNumber(gone) }), tone: 'success' });
      }
    } catch (err) {
      const lost = err instanceof RenderError && err.code === 'missing_file';
      setMessage({ text: t(lost ? 'editor.reselect' : 'editor.pausesFailed'), tone: 'danger' });
    } finally {
      setWorking(null);
    }
  };

  /** Ein Tipp: Pausen raus, Untertitel, B-Roll, Musik. Ein Schritt zurück nimmt alles zurück. */
  const onAuto = async () => {
    setMessage(null);
    setWorking('auto');
    setStep('cut');
    setSelection(null);
    setPanel(null);
    player?.pause();
    try {
      const done = await runAutocut({
        projectId: project.id,
        timeline,
        files,
        language: brand?.language === 'en' ? 'en' : 'de',
        topic: brand?.niche || title,
        musicLabel: t('editor.tracks.warm'),
        onStep: setStep,
      });
      edit((tl) => (tl === timeline ? done.timeline : tl));
      setFilesVersion((v) => v + 1);
      setMessage(autocutMessage(done));
    } catch (err) {
      const lost = err instanceof RenderError && err.code === 'missing_file';
      setMessage({ text: t(lost ? 'editor.reselect' : 'editor.autoFailed'), tone: 'danger' });
    } finally {
      setWorking(null);
    }
  };

  /** Nur nennen, was wirklich passiert ist; warum etwas fehlt, steht dabei und bleibt stehen. */
  const autocutMessage = (done: AutocutResult): Message => {
    const parts = [
      done.cutSeconds >= 0.3 ? t('editor.autoCut', { seconds: formatNumber(done.cutSeconds) }) : t('editor.noPauses'),
    ];
    if (done.captions === 'no_speech') parts.push(t('editor.noSpeech'));
    else parts.push(done.captions ? t(captionError(done.captions)) : t('editor.autoCaptions'));
    if (done.broll) parts.push(t('editor.autoBroll', { count: done.broll }));
    if (done.brollError) parts.push(t(`editor.stockError.${done.brollError}`));
    if (done.music) parts.push(t('editor.autoMusic'));
    parts.push(t('editor.autoUndo'));
    const failed = done.brollError || (done.captions && done.captions !== 'no_speech');
    return { text: parts.join(' '), tone: failed ? 'danger' : 'success' };
  };

  /** Eigene Zusatzclips: direkt an die Stelle unter dem Abspielkopf oder in den Vorrat für Autocut. */
  const addCutaways = async (place: boolean) => {
    const picked = await pickFiles('video');
    const at = player?.time ?? 0;
    for (const file of place ? picked.slice(0, 1) : picked) {
      try {
        const duration = await probeDuration(file);
        const src = newId();
        const source = { src, name: file.name, size: file.size, duration };
        await keepFile(project.id, src, file);
        edit((tl) =>
          place ? addBroll(tl, { ...source, id: newId() }, at) : { ...tl, brollPool: [...tl.brollPool, source] },
        );
      } catch {
        setMessage({ text: t('editor.unreadable', { name: file.name }), tone: 'danger' });
      }
    }
    setFilesVersion((v) => v + 1);
  };

  const chooseTrack = async (track: TrackName) => {
    const next = await addOwnTrack(project.id, timeline, track, t(`editor.tracks.${track}`));
    edit((tl) => (tl === timeline ? next : tl));
    setFilesVersion((v) => v + 1);
  };

  const select = (next: Selection) => {
    setSelection(next);
    setPanel(next?.kind === 'caption' ? 'captions' : null);
    if (next?.kind === 'text') {
      const item = timeline.texts.find((x) => x.id === next.id);
      if (item && player && (player.time < item.start || player.time >= item.end)) player.seek(item.start);
    }
    if (next?.kind === 'caption' && player) player.seek((timeline.subtitles[next.index]?.start ?? 0) + 0.01);
    if (next?.kind === 'clip' && player) {
      const i = timeline.clips.findIndex((c) => c.id === next.id);
      const from = clipOffset(timeline, i);
      const to = clipOffset(timeline, i + 1);
      if (player.time < from || player.time > to) player.seek(from + 0.01);
    }
  };

  const split = () => player && edit((tl) => splitAt(tl, player.time, newId()));
  const remove = (next: (tl: Timeline) => Timeline) => {
    edit(next);
    setSelection(null);
    setPanel(null);
  };
  const newText = () => {
    const id = newId();
    player?.pause();
    edit((tl) => addText(tl, id, player?.time ?? 0));
    setSelection({ kind: 'text', id });
    setPanel('text');
  };
  const open = (name: PanelName) => () => setPanel(name);

  const clip = selection?.kind === 'clip' ? timeline.clips.find((c) => c.id === selection.id) : undefined;
  const text = selection?.kind === 'text' ? timeline.texts.find((x) => x.id === selection.id) : undefined;
  const audio = selection?.kind === 'audio' ? timeline.audio.find((a) => a.id === selection.id) : undefined;
  const cutaway = selection?.kind === 'broll' ? timeline.broll.find((b) => b.id === selection.id) : undefined;
  const clipIndex = clip ? timeline.clips.indexOf(clip) : -1;
  const blocked = empty || missing.length > 0;

  let tools: Tool[];
  if (clip)
    tools = [
      {
        id: 'split',
        icon: 'cut-outline',
        label: t('editor.tool.split'),
        disabled: playing,
        onPress: () => void split(),
      },
      { id: 'speed', icon: 'speedometer-outline', label: t('editor.tool.speed'), onPress: open('speed') },
      { id: 'volume', icon: 'volume-high-outline', label: t('editor.tool.volume'), onPress: open('volume') },
      { id: 'crop', icon: 'crop-outline', label: t('editor.tool.crop'), onPress: open('crop') },
      { id: 'filter', icon: 'color-filter-outline', label: t('editor.tool.filter'), onPress: open('filter') },
      {
        id: 'copy',
        icon: 'copy-outline',
        label: t('editor.tool.copy'),
        onPress: () => edit((tl) => duplicateClip(tl, clip.id, newId())),
      },
      {
        id: 'left',
        icon: 'arrow-back-outline',
        label: t('editor.tool.left'),
        disabled: clipIndex === 0,
        onPress: () => edit((tl) => moveClip(tl, clip.id, -1)),
      },
      {
        id: 'right',
        icon: 'arrow-forward-outline',
        label: t('editor.tool.right'),
        disabled: clipIndex === timeline.clips.length - 1,
        onPress: () => edit((tl) => moveClip(tl, clip.id, 1)),
      },
      {
        id: 'delete',
        icon: 'trash-outline',
        label: t('editor.tool.delete'),
        danger: true,
        onPress: () => remove((tl) => removeClip(tl, clip.id)),
      },
    ];
  else if (text)
    tools = [
      { id: 'edit', icon: 'create-outline', label: t('editor.tool.edit'), onPress: open('text') },
      {
        id: 'delete',
        icon: 'trash-outline',
        label: t('editor.tool.delete'),
        danger: true,
        onPress: () => remove((tl) => removeText(tl, text.id)),
      },
    ];
  else if (cutaway)
    tools = [
      {
        id: 'delete',
        icon: 'trash-outline',
        label: t('editor.tool.delete'),
        danger: true,
        onPress: () => remove((tl) => removeBroll(tl, cutaway.id)),
      },
    ];
  else if (audio)
    tools = [
      { id: 'volume', icon: 'volume-high-outline', label: t('editor.tool.volume'), onPress: open('volume') },
      {
        id: 'delete',
        icon: 'trash-outline',
        label: t('editor.tool.delete'),
        danger: true,
        onPress: () => remove((tl) => removeAudio(tl, audio.id)),
      },
    ];
  else
    tools = [
      {
        id: 'auto',
        icon: 'flash',
        highlight: true,
        label: t('editor.tool.auto'),
        disabled: blocked || !!working,
        busy: working === 'auto',
        onPress: () => void onAuto(),
      },
      {
        id: 'split',
        icon: 'cut-outline',
        label: t('editor.tool.split'),
        disabled: empty || playing,
        onPress: () => void split(),
      },
      {
        id: 'versions',
        icon: 'phone-portrait-outline',
        label: t('editor.tool.versions'),
        disabled: blocked || tooLong || !!working,
        onPress: () => {
          player?.pause();
          setPanel(null);
          setVersioning(true);
        },
      },
      { id: 'text', icon: 'text-outline', label: t('editor.tool.text'), disabled: empty, onPress: newText },
      {
        id: 'captions',
        icon: 'chatbox-ellipses-outline',
        label: t('editor.tool.captions'),
        disabled: empty,
        onPress: open('captions'),
      },
      {
        id: 'music',
        icon: 'musical-notes-outline',
        label: t('editor.tool.music'),
        disabled: empty,
        onPress: open('music'),
      },
      {
        id: 'sfx',
        icon: 'notifications-outline',
        label: t('editor.tool.sfx'),
        disabled: empty,
        onPress: open('sfx'),
      },
      { id: 'broll', icon: 'film-outline', label: 'B-Roll', disabled: empty, onPress: open('broll') },
      {
        id: 'voice',
        icon: voice.recording ? 'stop-circle-outline' : 'mic-outline',
        label: t(voice.recording ? 'editor.tool.stop' : 'editor.tool.voice'),
        danger: voice.recording,
        disabled: blocked,
        onPress: () => void onVoice(),
      },
      {
        id: 'pauses',
        icon: 'sparkles-outline',
        label: t(working === 'pauses' ? 'editor.tool.working' : 'editor.tool.pauses'),
        disabled: blocked,
        busy: working === 'pauses',
        onPress: () => void onPauses(),
      },
      {
        id: 'filter',
        icon: 'color-filter-outline',
        label: t('editor.tool.filter'),
        disabled: empty,
        onPress: open('filter'),
      },
    ];

  const back = () => (navigation.canGoBack() ? router.back() : router.replace('/editor'));
  const canPost = !!outputPath && timeline.exported;
  const toPost = () => router.push({ pathname: '/post/[id]', params: { id: project.id } });
  const lost = missing.length > 0;
  const small = height < 700;

  if (exporting)
    return (
      <ExportView
        projectId={project.id}
        title={title}
        caption={caption}
        timeline={timeline}
        files={files}
        previousPaths={[...new Set([...(outputPath ? [outputPath] : []), ...versionPaths(timeline)])]}
        onBack={() => setExporting(false)}
        onPost={toPost}
        onDone={(path, done) => {
          setOutputPath(path);
          // Der Export hat den Stand schon gespeichert
          saved.current = { title, caption, timeline: done };
          setHistory((h) => ({ ...h, present: done }));
          void queryClient.invalidateQueries({ queryKey: ['project', project.id] });
          void queryClient.invalidateQueries({ queryKey: ['projects'] });
        }}
      />
    );

  if (versioning)
    return (
      <VersionsView
        projectId={project.id}
        title={title}
        caption={caption}
        hook={idea.data?.hook ?? ''}
        wanted={brand?.platforms ?? []}
        timeline={timeline}
        files={files}
        onChange={(versions, base) => edit((tl) => (tl.clips === base.clips ? { ...tl, versions } : tl), 'versions')}
        onBack={() => setVersioning(false)}
        onExport={() => {
          setVersioning(false);
          setExporting(true);
        }}
      />
    );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]} testID="studio">
      <View style={styles.head}>
        <IconButton plain icon="chevron-back" label={t('common.back')} onPress={back} />
        <View style={styles.title}>
          <Pressable
            testID="studio-title"
            accessibilityRole="button"
            accessibilityLabel={title || t('editor.untitled')}
            accessibilityHint={t('editor.details')}
            onPress={() => setSheet('details')}
            style={styles.titlePress}
          >
            <AppText variant="label" numberOfLines={1} style={styles.titleText}>
              {title || t('editor.untitled')}
            </AppText>
            <Icon name="chevron-down" size={16} tone="textMuted" />
          </Pressable>
        </View>
        {canPost ? (
          <Button size="sm" testID="to-publish" icon="paper-plane-outline" label={t('editor.post')} onPress={toPost} />
        ) : (
          <Button
            size="sm"
            testID="export"
            label={t('editor.export')}
            disabled={blocked || tooLong || !!working || voice.recording}
            onPress={() => {
              player?.pause();
              // Passen gemerkte Stellen nicht mehr, erst dorthin statt etwas anderes als gezeigt zu erstellen
              if (activeVersions(timeline).some((p) => timeline.versions?.[p]?.stale)) setVersioning(true);
              else setExporting(true);
            }}
          />
        )}
      </View>

      {message ? (
        <View style={styles.message}>
          <Notice tone={message.tone} text={message.text} />
        </View>
      ) : lost ? (
        <View style={styles.message}>
          <Notice tone="danger" text={t('editor.reselect')}>
            <Button size="sm" variant="secondary" label={t('editor.findFiles')} onPress={() => onPick(false)} />
          </Notice>
        </View>
      ) : tooLong ? (
        <View style={styles.message}>
          <Notice tone="danger" text={t('editor.tooLong', { max: MAX_DURATION })} />
        </View>
      ) : null}

      <View style={styles.stage}>
        {/* Die Zeichenfläche bleibt immer eingehängt, sonst verlöre der Player beim ersten Clip sein Bild */}
        <View style={[styles.canvas, empty && styles.hidden]} aria-hidden={empty}>
          <Preview
            player={player}
            canvasRef={canvasRef}
            selection={selection}
            onSelect={select}
            onMoveText={(id, dx, dy, key) =>
              drag(key, (base) => {
                const item = base.texts.find((x) => x.id === id);
                return item
                  ? updateText(base, id, { x: within(item.x + dx, 0, 1), y: within(item.y + dy, 0, 1) })
                  : base;
              })
            }
            onMoveClip={(id, dx, dy, key) =>
              drag(key, (base) => {
                const item = base.clips.find((c) => c.id === id);
                // Je stärker die Vergrößerung, desto feiner folgt der Ausschnitt dem Finger
                const pull = 2 / Math.max(0.6, Math.abs((item?.zoom ?? 1) - 1) + 0.6);
                return item
                  ? updateClip(base, id, { x: within(item.x - dx * pull, -1, 1), y: within(item.y - dy * pull, -1, 1) })
                  : base;
              })
            }
          />
        </View>
        {empty && !restoring ? (
          <AddClips
            shots={shots}
            hook={idea.data?.hook}
            onPick={onPick}
            onRecord={openCameraView}
            onScript={() => setSheet('script')}
          />
        ) : null}
      </View>

      {empty ? null : (
        <>
          {shots.length && !panel ? (
            <SceneHint
              shots={shots}
              count={new Set(timeline.clips.map((c) => c.src ?? c.id)).size}
              onScript={() => setSheet('script')}
              onAdd={() => setSheet('add')}
            />
          ) : null}
          <Transport
            player={player}
            playing={playing}
            total={total}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onUndo={() => {
              setHistory(undo);
              setSelection(null);
              setPanel(null);
            }}
            onRedo={() => setHistory(redo)}
            zoom={zoom}
            onZoom={setZoom}
          />
          <View style={{ height: small ? (panel ? 92 : 128) : 164 }}>
            <Tracks
              timeline={timeline}
              player={player}
              files={files}
              selection={selection}
              zoom={pps}
              onSelect={select}
              onAdd={() => {
                player?.pause();
                setSheet('add');
              }}
              onTrim={(id, edge, by, key) =>
                drag(key, (base) => {
                  const item = base.clips.find((c) => c.id === id);
                  return item ? trimClip(base, id, edge, item[edge] + by * item.speed) : base;
                })
              }
              onShift={(s, part, by, key) =>
                drag(key, (base) => {
                  const length = totalDuration(base);
                  if (s.kind === 'text') {
                    const item = base.texts.find((x) => x.id === s.id);
                    return item ? updateText(base, s.id, shiftSpan(item, part, by, length)) : base;
                  }
                  if (s.kind === 'caption') {
                    const item = base.subtitles[s.index];
                    return item ? updateSubtitle(base, s.index, shiftSpan(item, part, by, length)) : base;
                  }
                  if (s.kind === 'audio') {
                    const item = base.audio.find((a) => a.id === s.id);
                    return item ? updateAudio(base, s.id, { at: within(item.at + by, 0, length - 0.2) }) : base;
                  }
                  if (s.kind === 'broll') return shiftBroll(base, s.id, part, by);
                  return base;
                })
              }
            />
          </View>
        </>
      )}
      {empty ? null : (
        <View style={{ paddingBottom: Math.max(insets.bottom, 6), backgroundColor: colors.background }}>
          {panel ? (
            <ToolPanel
              name={panel}
              timeline={timeline}
              clip={clip}
              text={text}
              audio={audio}
              captionIndex={selection?.kind === 'caption' ? selection.index : null}
              busy={working === 'captions'}
              canTranscribe={!blocked}
              fit={() => {
                const size = player?.frameSize();
                return size ? fitZoom(size.width, size.height) : 1;
              }}
              edit={edit}
              onAutoCaptions={() => void onCaptions()}
              onAddCaption={() => {
                const added = addSubtitle(timeline, player?.time ?? 0);
                edit(() => added.timeline);
                setSelection({ kind: 'caption', index: added.index });
              }}
              onSelectCaption={(index) => select({ kind: 'caption', index })}
              onRemoveCaption={(index) => {
                edit((tl) => removeSubtitle(tl, index));
                setSelection(null);
              }}
              onAddCutaway={() => void addCutaways(true)}
              onAddPool={() => void addCutaways(false)}
              onTrack={(track) => void chooseTrack(track)}
              onOwnMusic={() => void pickFiles('audio').then(([file]) => file && addTrack(file, 'music'))}
              onSound={(sound) => void addSound(sound)}
              onClose={() => {
                setPanel(null);
                // Leer gebliebene Texte nicht stehen lassen
                if (text && !text.text.trim()) remove((tl) => removeText(tl, text.id));
                if (selection?.kind === 'caption') setSelection(null);
              }}
            />
          ) : (
            <Toolbar tools={tools} onBack={selection ? () => select(null) : undefined} />
          )}
        </View>
      )}

      {working === 'auto' ? (
        <View style={styles.busy} testID="autocut-busy" role="status">
          <View style={[styles.busyCard, { backgroundColor: colors.autocut }]}>
            <Icon name="flash" size={28} />
            <AppText variant="heading">{t('editor.autoRunning')}</AppText>
            <AppText>{t(`editor.autoStep.${step}`)}</AppText>
          </View>
        </View>
      ) : null}

      {camera && !restoring && !(project.idea_id && idea.isPending) ? (
        <CameraRecorder
          shots={shots}
          script={spokenText(idea.data?.script ?? '')}
          taken={new Set(timeline.clips.map((c) => c.src ?? c.id)).size}
          onTake={(file) => addFiles([file])}
          onClose={() => setCamera(false)}
          onUseSystemCamera={() => {
            onPick(true);
            setCamera(false);
          }}
        />
      ) : null}
      {sheet === 'add' ? (
        <Sheet
          title={t('editor.addClips')}
          closeLabel={t('common.close')}
          onClose={() => setSheet(null)}
          testID="add-sheet"
        >
          <AddClips compact shots={[]} onPick={onPick} onRecord={openCameraView} />
        </Sheet>
      ) : null}
      {sheet === 'script' && idea.data ? (
        <Sheet
          title={t('editor.script')}
          subtitle={idea.data.title}
          closeLabel={t('common.close')}
          onClose={() => setSheet(null)}
          testID="script-sheet"
        >
          <ScenePlan shots={shots} hook={idea.data.hook} script={idea.data.script} />
        </Sheet>
      ) : null}
      {sheet === 'details' ? (
        <Sheet
          title={t('editor.details')}
          closeLabel={t('common.close')}
          onClose={() => setSheet(null)}
          footer={<Button label={t('common.done')} onPress={() => setSheet(null)} testID="details-done" />}
        >
          <TextField label={t('editor.projectTitle')} value={title} onChangeText={setTitle} maxLength={200} />
          <TextField label={t('editor.caption')} value={caption} onChangeText={setCaption} multiline maxLength={2200} />
          <List>
            <ListRow
              icon="pricetag-outline"
              title={t('earn.label.title')}
              subtitle={t('earn.label.hint')}
              right={
                <Toggle
                  testID="ad-label"
                  label={t('earn.label.title')}
                  value={timeline.adLabel}
                  onChange={(adLabel) => edit((tl) => ({ ...tl, adLabel }))}
                />
              }
            />
          </List>
          {outputPath && !canPost ? (
            <Button variant="ghost" size="sm" label={t('editor.postOld')} onPress={toPost} />
          ) : null}
          <Button
            size="sm"
            variant="danger"
            icon="trash-outline"
            label={t('editor.delete')}
            onPress={() => setSheet('delete')}
          />
        </Sheet>
      ) : null}
      <ConfirmDialog
        visible={sheet === 'delete'}
        title={t('editor.deleteTitle')}
        body={t('editor.deleteBody')}
        confirmLabel={t('editor.delete')}
        cancelLabel={t('common.cancel')}
        loading={archive.isPending}
        onCancel={() => setSheet(null)}
        onConfirm={() => archive.mutate(project.id, { onSuccess: back })}
      />
    </View>
  );
}

function Transport({
  player,
  playing,
  total,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoom,
}: {
  player: ReturnType<typeof usePlayer>['player'];
  playing: boolean;
  total: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoom: (zoom: number) => void;
}) {
  const { t } = useTranslation();
  const time = usePlayerTime(player);
  return (
    <View style={styles.transport}>
      <View style={styles.side}>
        <IconButton plain icon="arrow-undo-outline" label={t('editor.undo')} disabled={!canUndo} onPress={onUndo} />
        <IconButton plain icon="arrow-redo-outline" label={t('editor.redo')} disabled={!canRedo} onPress={onRedo} />
      </View>
      <View style={styles.play}>
        <IconButton
          testID="play"
          icon={playing ? 'pause' : 'play'}
          label={t(playing ? 'editor.pause' : 'editor.play')}
          onPress={() => player?.toggle()}
        />
        <AppText variant="caption" tone="text" testID="studio-time">
          {`${formatSeconds(Math.min(time, total))} / ${formatSeconds(total)}`}
        </AppText>
      </View>
      <View style={[styles.side, styles.right]}>
        <IconButton
          plain
          icon="remove-outline"
          label={t('editor.zoomOut')}
          disabled={zoom === 0}
          onPress={() => onZoom(zoom - 1)}
        />
        <IconButton
          plain
          icon="add-outline"
          label={t('editor.zoomIn')}
          disabled={zoom === ZOOMS.length - 1}
          onPress={() => onZoom(zoom + 1)}
        />
      </View>
    </View>
  );
}

const within = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const formatNumber = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 });

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 56, paddingLeft: 6, paddingRight: 12 },
  title: { flex: 1, minWidth: 0 },
  titlePress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  titleText: { flexShrink: 1 },
  message: { width: '100%', maxWidth: layout.column, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 8 },
  stage: { flex: 1, minHeight: 0, paddingHorizontal: 12, paddingBottom: 4 },
  canvas: { flex: 1, minHeight: 0 },
  busy: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(3, 3, 4, 0.7)',
  },
  busyCard: { alignItems: 'center', gap: 8, paddingVertical: 24, paddingHorizontal: 32, borderRadius: 20 },
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  transport: { flexDirection: 'row', alignItems: 'center', height: 48, paddingHorizontal: 8 },
  side: { flex: 1, flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  play: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
