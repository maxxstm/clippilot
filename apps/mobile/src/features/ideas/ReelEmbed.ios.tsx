import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

/** iPhone: offizieller Player der Plattform in einer WebView. Lädt erst nach Zustimmung (D-097). */
export function ReelEmbed({ src, title }: { src: string; title: string }) {
  return (
    <WebView
      source={{ uri: src }}
      accessibilityLabel={title}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      style={styles.frame}
    />
  );
}

const styles = StyleSheet.create({ frame: { flex: 1, backgroundColor: '#000' } });
