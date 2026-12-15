/**
 * Ausgewählte Rohclips leben nur im Speicher dieser Sitzung (D-034): projectId → clipId → File.
 * Nach einem Neuladen müssen die Clips erneut gewählt werden; die Schnitt-Einstellungen bleiben gespeichert.
 */
const store = new Map<string, Map<string, File>>();

export function filesFor(projectId: string): Map<string, File> {
  let m = store.get(projectId);
  if (!m) {
    m = new Map();
    store.set(projectId, m);
  }
  return m;
}

/** Öffnet den Dateidialog (nur Web). Muss direkt aus einem Tipp heraus aufgerufen werden. */
export function pickVideoFiles(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/*';
    input.multiple = true;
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
