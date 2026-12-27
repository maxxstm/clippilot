import { useEffect, useRef, useState } from 'react';

/** Sprachaufnahme mit dem Mikrofon des Geräts. */
export function useVoice(onDone: (file: File) => void, onError: () => void) {
  const recorder = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false);

  const release = () => recorder.current?.stream.getTracks().forEach((track) => track.stop());
  useEffect(() => release, []);

  const start = async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const next = new MediaRecorder(stream);
      const parts: Blob[] = [];
      next.ondataavailable = (e) => parts.push(e.data);
      next.onstop = () => {
        release();
        setRecording(false);
        const type = next.mimeType || 'audio/webm';
        onDone(new File(parts, `voice-${Date.now()}.${type.includes('mp4') ? 'm4a' : 'webm'}`, { type }));
      };
      recorder.current = next;
      next.start();
      setRecording(true);
      return true;
    } catch {
      release();
      onError();
      return false;
    }
  };
  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };
  return { recording, start, stop };
}
