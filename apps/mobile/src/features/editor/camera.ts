/** Aufnahme im Browser: Kamera öffnen, Format wählen und die Datei nachträglich spulbar machen. */
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
} from 'mediabunny';

export type Facing = 'user' | 'environment';

export const hasLiveCamera = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

/** Höchste Qualität, die das Gerät hergibt. Im Hochformat dreht der Browser Breite und Höhe selbst. */
export const openCamera = (facing: Facing) =>
  navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
    audio: { echoCancellation: true, noiseSuppression: true },
  });

const TYPES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
export const recordingType = () => TYPES.find((t) => MediaRecorder.isTypeSupported(t));

/**
 * MediaRecorder schreibt Dateien ohne Länge und Sprungmarken, darin lässt sich nicht spulen. Einmal ohne
 * Neuberechnung umpacken behebt das. Klappt es nicht, bleibt die Aufnahme, wie sie ist.
 */
export async function finishRecording(parts: Blob[], mimeType: string, name: string): Promise<File> {
  const mp4 = mimeType.includes('mp4');
  const type = mp4 ? 'video/mp4' : 'video/webm';
  const fileName = `${name}.${mp4 ? 'mp4' : 'webm'}`;
  const raw = new Blob(parts, { type });
  const input = new Input({ source: new BlobSource(raw), formats: ALL_FORMATS });
  try {
    const target = new BufferTarget();
    const format = mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat();
    const conversion = await Conversion.init({ input, output: new Output({ format, target }) });
    if (conversion.isValid && !conversion.discardedTracks.length) {
      await conversion.execute();
      if (target.buffer) return new File([target.buffer], fileName, { type });
    }
  } catch (err) {
    console.warn('Aufnahme konnte nicht umgepackt werden', err);
  } finally {
    input.dispose();
  }
  return new File([raw], fileName, { type });
}
