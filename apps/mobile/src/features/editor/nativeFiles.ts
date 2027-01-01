/**
 * Auf dem iPhone sind Dateien Adressen auf dem Gerät. Für das Studio sehen sie wie ein `File` aus dem Browser
 * aus (Name und Größe), dazu kommt `uri` für das native Videomodul (D-126).
 */
export type NativeFile = File & { uri: string };

export function nativeFile(uri: string, name: string, size: number, type: string): NativeFile {
  return { uri, name, size, type } as unknown as NativeFile;
}

export const uriOf = (file: File): string => (file as NativeFile).uri;
