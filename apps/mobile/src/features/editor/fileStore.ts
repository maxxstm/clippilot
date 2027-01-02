import { loadDemoFiles } from '@/features/demo/files';
import { isDemoOn } from '@/features/demo/state';

/**
 * Rohdateien bleiben auf dem Gerät (D-034): im Speicher der Sitzung und zusätzlich in der Datenbank des Browsers,
 * damit ein Projekt nach dem Schließen der App sofort wieder da ist (D-069). projectId → Quelle → Datei.
 */
const store = new Map<string, Map<string, File>>();
const DB = 'clippilot-files';
const TABLE = 'files';
/** Unbenutzte Rohclips räumt die App nach dieser Zeit weg, sonst füllt sich der Speicher des Geräts. */
const KEEP_MS = 30 * 86_400_000;

type Row = { key: string; projectId: string; id: string; file: File; usedAt: number };

export function filesFor(projectId: string): Map<string, File> {
  let m = store.get(projectId);
  if (!m) {
    m = new Map();
    store.set(projectId, m);
  }
  return m;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TABLE, { keyPath: 'key' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(TABLE, mode);
      const req = work(tx.objectStore(TABLE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Merkt sich eine Datei. Ist der Speicher voll, klappt das Projekt trotzdem, nur eben bis zum Neuladen. */
export async function keepFile(projectId: string, id: string, file: File): Promise<void> {
  filesFor(projectId).set(id, file);
  try {
    const row: Row = { key: `${projectId}/${id}`, projectId, id, file, usedAt: Date.now() };
    await run('readwrite', (table) => table.put(row));
  } catch {
    // Kein Platz oder privater Modus: Datei bleibt im Speicher der Sitzung
  }
}

/** Holt die gemerkten Dateien eines Projekts zurück. */
export async function restoreFiles(projectId: string): Promise<void> {
  const files = filesFor(projectId);
  // Ohne die Clips fragt das Studio nach den Dateien, wie sonst auch
  if (isDemoOn()) await loadDemoFiles(files).catch(() => undefined);
  try {
    const keys = await run('readonly', (table) => table.getAllKeys(rangeOf(projectId)));
    if (keys.every((k) => files.has(String(k).slice(projectId.length + 1)))) return;
    const rows = (await run('readonly', (table) => table.getAll(rangeOf(projectId)))) as Row[];
    for (const row of rows) if (!files.has(row.id)) files.set(row.id, row.file);
    await Promise.all(rows.map((row) => run('readwrite', (table) => table.put({ ...row, usedAt: Date.now() }))));
  } catch {
    // Ohne Browser-Datenbank fragt das Studio nach den Dateien
  }
}

const rangeOf = (projectId: string) => IDBKeyRange.bound(`${projectId}/`, `${projectId}/\uffff`);

export async function forgetFiles(projectId: string): Promise<void> {
  store.delete(projectId);
  await run('readwrite', (table) => table.delete(rangeOf(projectId))).catch(() => undefined);
}

/** Räumt lange unbenutzte Dateien weg. */
export async function pruneFiles(now = Date.now()): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(TABLE, 'readwrite');
      const req = tx.objectStore(TABLE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if ((cursor.value as Row).usedAt < now - KEEP_MS) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
    db.close();
  } catch {
    // nichts zu räumen
  }
}

/** Öffnet den Dateidialog oder direkt die Kamera (nur Web). Muss aus einem Tipp heraus aufgerufen werden. */
export function pickFiles(kind: 'video' | 'audio' | 'image', camera = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    // Bilder nur in Formaten, die jeder Browser öffnen kann
    input.accept = kind === 'image' ? 'image/png,image/jpeg,image/webp' : `${kind}/*`;
    input.multiple = kind !== 'audio' && !camera;
    if (camera) input.setAttribute('capture', 'environment');
    input.style.display = 'none';
    input.onchange = () => {
      resolve(Array.from(input.files ?? []));
      input.remove();
    };
    input.addEventListener('cancel', () => {
      resolve([]);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}
