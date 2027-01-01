/* eslint-disable import/no-duplicates -- die Regel hält Web- und iPhone-Datei für dieselbe */
/**
 * TypeScript sieht beim Import immer nur die Web-Datei. Diese Prüfung stellt sicher, dass die iPhone-Fassungen
 * dieselbe Schnittstelle bieten. Wird von niemandem importiert und landet nicht in der App.
 */
import type * as CameraWeb from './camera';
import type * as CameraIos from './camera.ios';
import type * as FilesWeb from './fileStore';
import type * as FilesIos from './fileStore.ios';
import type * as PlayerWeb from './player';
import type * as PlayerIos from './player.ios';
import type * as OutputWeb from './output';
import type * as OutputIos from './output.ios';
import type * as RenderWeb from './renderEngine';
import type * as RenderIos from './renderEngine.ios';
import type * as VoiceWeb from './studio/useVoice';
import type * as VoiceIos from './studio/useVoice.ios';

type Fits<Ios extends Pick<Web, Keys>, Web, Keys extends keyof Web> = Ios;

/** Was Studio und Zeitleiste vom Player benutzen */
type PlayerUse =
  'time' | 'playing' | 'boxes' | 'subscribe' | 'seek' | 'play' | 'pause' | 'toggle' | 'showEdge' | 'frameSize';

export type Contract = [
  Fits<PlayerIos.Player, PlayerWeb.Player, PlayerUse>,
  Fits<typeof CameraIos, typeof CameraWeb, 'hasLiveCamera'>,
  Fits<typeof FilesIos, typeof FilesWeb, keyof typeof FilesWeb>,
  Fits<typeof OutputIos, typeof OutputWeb, keyof typeof OutputWeb>,
  Fits<
    typeof RenderIos,
    typeof RenderWeb,
    'probeDuration' | 'speechTrack' | 'thumbnails' | 'coverImage' | 'canRenderInBrowser'
  >,
  Fits<typeof VoiceIos, typeof VoiceWeb, 'useVoice'>,
];
