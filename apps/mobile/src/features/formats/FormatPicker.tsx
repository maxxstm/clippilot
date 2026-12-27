import { LinearGradient } from 'expo-linear-gradient';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { Viewfinder } from '@/components/Viewfinder';
import { comic, lightFor } from '@/theme/colors';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Coin } from './Coin';
import { FORMATS, type FormatId } from './formats';
import { useLoop } from './useLoop';

const GAP = 12;
/** Eigene Zeichnungen (Quelle: gleichnamige SVG-Dateien), frei von Rechten Dritter */
const PICTURES = {
  follow_the_money: require('../../../assets/formats/follow-the-money.jpg'),
  custom: require('../../../assets/formats/individuell.jpg'),
} as const;

/** Auswahl beim ersten Öffnen und bei „Neue Nische“: zwei Vorlagen oben, darunter mittig „Individuell“ (D-072). */
export function FormatPicker({ value, onChange }: { value: FormatId; onChange: (id: FormatId) => void }) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  // Alle drei Kacheln sollen ohne Scrollen auf ein übliches Handy passen
  const height = Math.max(178, Math.min(250, (window.height - 372) / 2));
  return (
    <View style={styles.root}>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('formats.label')}>
        {FORMATS.map(({ id, ready }) => (
          <Tile key={id} id={id} ready={ready} height={height} selected={id === value} onPress={() => onChange(id)} />
        ))}
      </View>
      <AppText variant="muted" center style={styles.text} accessibilityLiveRegion="polite">
        {t(`formats.${value}.body`)}
      </AppText>
    </View>
  );
}

function Tile({
  id,
  ready,
  height,
  selected,
  onPress,
}: {
  id: FormatId;
  ready: boolean;
  height: number;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const name = t(`formats.${id}.name`);
  return (
    <Pressable
      testID={`format-${id}`}
      accessibilityRole="radio"
      accessibilityLabel={ready ? name : `${name}, ${t('formats.soon')}`}
      aria-checked={selected}
      aria-disabled={!ready}
      disabled={!ready}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        transition,
        {
          height,
          borderRadius: radius.xl,
          borderColor: selected ? colors.primary : 'transparent',
          backgroundColor: selected ? colors.primarySoft : colors.surfaceRaised,
          transform: [{ scale: pressed ? 0.975 : 1 }],
        },
      ]}
    >
      <View aria-hidden style={[styles.picture, { borderRadius: radius.xl - 6 }]}>
        <Picture id={id} />
      </View>
      <AppText variant="label" tone={ready ? 'text' : 'textMuted'} center numberOfLines={1} style={styles.name}>
        {name}
      </AppText>
      {selected ? (
        <View aria-hidden style={[styles.check, { backgroundColor: colors.primary }]}>
          <Icon name="checkmark" size={17} tone="onPrimary" />
        </View>
      ) : null}
    </Pressable>
  );
}

function Picture({ id }: { id: FormatId }) {
  const { t } = useTranslation();
  const time = useLoop(4200);
  if (id === 'second') {
    return (
      <LinearGradient colors={lightFor(2).scene} style={[styles.fill, styles.open]}>
        <Viewfinder color={comic.white} size={18} stroke={2.5} style={styles.finder}>
          <AppText variant="caption" tone="textMuted" center>
            {t('formats.soon')}
          </AppText>
        </Viewfinder>
      </LinearGradient>
    );
  }
  return (
    <>
      <Image source={PICTURES[id]} resizeMode="cover" style={styles.image} />
      {id === 'follow_the_money' ? (
        <View style={styles.coin}>
          <Coin size={50} time={time} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14 },
  // Zwei Kacheln pro Reihe; die dritte rutscht durch die Zentrierung mittig darunter
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: GAP,
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
  },
  tile: { width: '48%', borderWidth: 2, padding: 4 },
  picture: { flex: 1, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  name: { paddingVertical: 9 },
  fill: { flex: 1 },
  open: { alignItems: 'center', justifyContent: 'center' },
  finder: { width: 84, height: 100, alignItems: 'center', justifyContent: 'center' },
  coin: { position: 'absolute', left: 4, bottom: 6 },
  check: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Zwei Zeilen Platz, damit beim Wechseln nichts springt
  text: { minHeight: 42 },
});
