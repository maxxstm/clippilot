/** Bild einer Nische auf dem iPhone wählen und verkleinern (D-103). Gespeichert wird nur das kleine Quadrat. */
import { File as DeviceFile, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { nativeFile, uriOf } from '@/features/editor/nativeFiles';

const SIZE = 192;

export async function pickPicture(): Promise<File | null> {
  // Ein offenes Sheet darf stehen bleiben, die Auswahl legt sich darüber
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  const asset = result.assets?.[0];
  return asset
    ? nativeFile(asset.uri, asset.fileName ?? 'bild.jpg', asset.fileSize ?? 0, asset.mimeType ?? 'image/jpeg')
    : null;
}

/** Mittiger quadratischer Ausschnitt als JPEG-Data-URL. */
export async function squarePicture(source: File | string): Promise<string> {
  let uri = typeof source === 'string' ? source : uriOf(source);
  if (uri.startsWith('http'))
    uri = (await DeviceFile.downloadFileAsync(uri, new DeviceFile(Paths.cache, 'avatar'), { idempotent: true })).uri;
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const side = Math.min(original.width, original.height);
  const square = await ImageManipulator.manipulate(uri)
    .crop({ originX: (original.width - side) / 2, originY: (original.height - side) / 2, width: side, height: side })
    .resize({ width: SIZE, height: SIZE })
    .renderAsync();
  const saved = await square.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  return `data:image/jpeg;base64,${saved.base64}`;
}
