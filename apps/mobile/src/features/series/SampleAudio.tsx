import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { Button } from '@/components/Button';

import { useVideoUrl } from './api';

/** Spielt nur den Ton der Musterfolge */
export function SampleAudio({ path, label }: { path: string; label: string }) {
  const { t } = useTranslation();
  const url = useVideoUrl(path);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);
  if (Platform.OS !== 'web') return null;
  const onPress = () => {
    if (playing) {
      audio.current?.pause();
      return setPlaying(false);
    }
    if (!url.data) return;
    if (!audio.current) {
      audio.current = new Audio(url.data);
      audio.current.onended = () => setPlaying(false);
    }
    audio.current.currentTime = 0;
    setPlaying(true);
    audio.current.play().catch(() => setPlaying(false));
  };
  return (
    <Button
      size="sm"
      variant="secondary"
      icon={playing ? 'stop' : 'play'}
      label={label}
      accessibilityLabel={`${label}, ${t(playing ? 'series.stop' : 'series.listen')}`}
      disabled={!url.data}
      onPress={onPress}
    />
  );
}
