import { StyleSheet, View } from 'react-native';

import { AppText } from './AppText';

/** Überschrift eines Schritts oder einer Unterseite mit einem erklärenden Satz. */
export function PageHead({ title, body, center }: { title: string; body?: string; center?: boolean }) {
  return (
    <View style={styles.head}>
      <AppText variant="title" center={center}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="muted" center={center}>
          {body}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ head: { gap: 8 } });
