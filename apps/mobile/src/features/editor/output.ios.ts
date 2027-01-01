import { File as DeviceFile } from 'expo-file-system';

const uriOf = (blob: Blob) => (blob as unknown as { uri: string }).uri;

/** React Native lädt Dateien als Bytes hoch, nicht als Blob. */
export const uploadBody = (blob: Blob): Promise<Blob | ArrayBuffer> => new DeviceFile(uriOf(blob)).arrayBuffer();
export const previewUrl = (blob: Blob): string => uriOf(blob);
