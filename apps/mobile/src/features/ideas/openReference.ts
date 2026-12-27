import { Linking, Platform } from 'react-native';

import { openPlatformLink } from './deepLinks';

/** Öffnet ein Video in der App der Plattform, im Web in einem neuen Tab. */
export function openReference(url: string, platform: string) {
  void openPlatformLink(url, platform, {
    os: Platform.OS,
    canOpenURL: Linking.canOpenURL,
    openURL: Linking.openURL,
    openWeb: (webUrl) => {
      if (typeof window !== 'undefined') window.open(webUrl, '_blank', 'noopener,noreferrer');
    },
  });
}
