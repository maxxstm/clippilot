/** Natives Videomodul (nur iOS). Nur aus `.ios.ts(x)`-Dateien importieren. */
import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType, Ref } from 'react';
import type { ViewProps } from 'react-native';

type Subscription = { remove: () => void };

type ClipRender = {
  probe(uri: string, audio: boolean): Promise<number>;
  stills(uri: string, times: number[], width: number, height: number): Promise<string[]>;
  /** 16 kHz mono, 16 Bit, als Base64 */
  speech(plan: string): Promise<string>;
  /** Adresse der fertigen MP4-Datei */
  render(plan: string): Promise<string>;
  addListener(event: 'onProgress', listener: (e: { ratio: number }) => void): Subscription;
};

export const clipRender = requireNativeModule<ClipRender>('ClipRender');

export type PreviewState = {
  time: number;
  playing: boolean;
  /** Text-ID → [x, y, Breite, Höhe] in 1080 × 1920 */
  boxes: Record<string, [number, number, number, number]>;
  width: number;
  height: number;
};

export type PreviewHandle = {
  seek(time: number): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
};

export const ClipPreviewView = requireNativeView('ClipRender') as ComponentType<
  ViewProps & {
    ref?: Ref<PreviewHandle>;
    plan: string;
    onState: (e: { nativeEvent: PreviewState }) => void;
  }
>;
