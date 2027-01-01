import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { File as DeviceFile } from 'expo-file-system';
import { useState } from 'react';

import { nativeFile } from '../nativeFiles';

/** Sprachaufnahme mit dem Mikrofon des iPhones. */
export function useVoice(onDone: (file: File) => void, onError: () => void) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);

  const start = async (): Promise<boolean> => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) throw new Error('denied');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      return true;
    } catch {
      onError();
      return false;
    }
  };

  const stop = () => {
    if (!recording) return;
    setRecording(false);
    void recorder
      .stop()
      .then(() => setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }))
      .then(() => {
        const uri = recorder.uri;
        if (!uri) return onError();
        onDone(nativeFile(uri, `voice-${Date.now()}.m4a`, new DeviceFile(uri).size, 'audio/mp4'));
      })
      .catch(onError);
  };

  return { recording, start, stop };
}
