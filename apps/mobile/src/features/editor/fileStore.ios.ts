/**
 * Rohdateien auf dem iPhone: Kopien im Ordner der App (`Documents/clips/<Projekt>/`), damit ein Projekt
 * nach dem Schließen wieder da ist. Sie verlassen das Gerät nicht (wie im Web, D-034/D-069).
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File as DeviceFile, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import { DEMO_CLIPS } from '@/features/demo/files';
import { isDemoOn } from '@/features/demo/state';
import { publicUrl } from '@/lib/basePath';
import { nativeFile, uriOf } from './nativeFiles';

const store = new Map<string, Map<string, File>>();
const KEEP_MS = 30 * 86_400_000;
/** Merkt sich, wann das Projekt zuletzt offen war, und die ursprünglichen Dateinamen */
const INDEX = 'index.json';

type Index = { usedAt: number; files: Record<string, { file: string; name: string; type: string }> };

const root = () => new Directory(Paths.document, 'clips');
const folder = (projectId: string) => new Directory(root(), projectId);

export function filesFor(projectId: string): Map<string, File> {
  let m = store.get(projectId);
  if (!m) {
    m = new Map();
    store.set(projectId, m);
  }
  return m;
}

async function readIndex(projectId: string): Promise<Index> {
  const file = new DeviceFile(folder(projectId), INDEX);
  try {
    if (file.exists) return JSON.parse(await file.text()) as Index;
  } catch {
    // beschädigt: neu anfangen, die Dateien fragt das Studio dann erneut ab
  }
  return { usedAt: Date.now(), files: {} };
}

async function writeIndex(projectId: string, index: Index): Promise<void> {
  await new DeviceFile(folder(projectId), INDEX).write(JSON.stringify({ ...index, usedAt: Date.now() }));
}

// Mehrere Dateien kurz nacheinander dürfen sich den Index nicht gegenseitig überschreiben
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(work: () => Promise<T>): Promise<T> => {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
};

export function keepFile(projectId: string, id: string, file: File): Promise<void> {
  filesFor(projectId).set(id, file);
  return serial(async () => {
    try {
      folder(projectId).create({ intermediates: true, idempotent: true });
      const ext = /\.(\w{1,5})$/.exec(uriOf(file))?.[1] ?? /\.(\w{1,5})$/.exec(file.name)?.[1] ?? 'mov';
      const target = new DeviceFile(folder(projectId), `${id}.${ext}`);
      const source = new DeviceFile(uriOf(file));
      if (source.uri !== target.uri) await source.copy(target, { overwrite: true });
      filesFor(projectId).set(id, nativeFile(target.uri, file.name, file.size, file.type));
      const index = await readIndex(projectId);
      index.files[id] = { file: `${id}.${ext}`, name: file.name, type: file.type };
      await writeIndex(projectId, index);
    } catch {
      // Kein Platz: Datei bleibt für diese Sitzung an ihrem alten Ort
    }
  });
}

/** Demo-Modus (D-083): die eigenen Loops der Web-App als Beispielclips. */
async function loadDemo(files: Map<string, File>): Promise<void> {
  const cache = new Directory(Paths.cache, 'demo');
  cache.create({ intermediates: true, idempotent: true });
  for (const clip of DEMO_CLIPS) {
    if (files.has(clip.id)) continue;
    const target = new DeviceFile(cache, clip.name);
    if (!target.exists) await DeviceFile.downloadFileAsync(publicUrl(`/loops/${clip.name}`), target);
    files.set(clip.id, nativeFile(target.uri, clip.name, clip.size, 'video/mp4'));
  }
}

export async function restoreFiles(projectId: string): Promise<void> {
  if (isDemoOn()) await loadDemo(filesFor(projectId)).catch(() => undefined);
  await serial(async () => {
    try {
      if (!folder(projectId).exists) return;
      const files = filesFor(projectId);
      const index = await readIndex(projectId);
      for (const [id, entry] of Object.entries(index.files)) {
        // Adresse jedes Mal neu bilden: iOS ändert den Pfad des App-Ordners bei Updates
        const file = new DeviceFile(folder(projectId), entry.file);
        if (file.exists) files.set(id, nativeFile(file.uri, entry.name, file.size, entry.type));
      }
      await writeIndex(projectId, index);
    } catch {
      // Ohne Dateien fragt das Studio danach
    }
  });
}

export async function forgetFiles(projectId: string): Promise<void> {
  store.delete(projectId);
  try {
    if (folder(projectId).exists) folder(projectId).delete();
  } catch {
    // nichts zu löschen
  }
}

export async function pruneFiles(now = Date.now()): Promise<void> {
  try {
    if (!root().exists) return;
    for (const entry of root().list()) {
      if (!(entry instanceof Directory)) continue;
      const projectId = entry.uri.replace(/\/+$/, '').split('/').pop() ?? '';
      if ((await readIndex(projectId)).usedAt < now - KEEP_MS) entry.delete();
    }
  } catch {
    // nichts zu räumen
  }
}

/** Ein offenes Sheet schließt gerade; erst danach darf iOS die Auswahl zeigen, sonst verschwindet sie mit. */
const afterSheet = () => new Promise((resolve) => setTimeout(resolve, 450));

export async function pickFiles(kind: 'video' | 'audio', camera = false): Promise<File[]> {
  await afterSheet();
  try {
    if (kind === 'audio') {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
      return (result.assets ?? []).map((a) => nativeFile(a.uri, a.name, a.size ?? 0, a.mimeType ?? 'audio/mpeg'));
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['videos'],
      allowsMultipleSelection: !camera,
      videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
    };
    if (camera) await ImagePicker.requestCameraPermissionsAsync();
    const result = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    return (result.assets ?? []).map((a, i) =>
      nativeFile(
        a.uri,
        a.fileName ?? `video-${Date.now()}-${i}.mov`,
        a.fileSize ?? new DeviceFile(a.uri).size,
        a.mimeType ?? 'video/quicktime',
      ),
    );
  } catch {
    return [];
  }
}
