import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';

import { allKpis, type Kpi, type SourceRef } from './reel';

const ICONS: Record<Kpi['key'], IconName> = {
  views: 'eye-outline',
  likes: 'heart-outline',
  comments: 'chatbubble-outline',
  shares: 'arrow-redo-outline',
};

/** Aufrufe, Likes, Kommentare und Shares der Vorlage. */
export function KpiRow({ items, testID }: { items: Kpi[]; testID?: string }) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <View style={styles.row} testID={testID}>
      {items.map((item) => (
        <View
          key={item.key}
          style={styles.item}
          accessible
          accessibilityLabel={t(`ideas.kpis.${item.key}`, { value: item.value })}
        >
          <Icon name={ICONS[item.key]} size={15} />
          <AppText variant="caption" tone="text">
            {item.value}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** Alle vier Zahlen groß mit Beschriftung, beim Ansehen eines Reels. Fehlt eine, steht das offen da. */
export function KpiTiles({ reel }: { reel: SourceRef }) {
  const { t } = useTranslation();
  const items = allKpis(reel);
  return (
    <View style={styles.tiles} testID="reel-kpis">
      {items.map(({ key, value }) => (
        <View
          key={key}
          testID={`kpi-${key}`}
          style={styles.tile}
          accessible
          accessibilityLabel={value ? t(`ideas.kpis.${key}`, { value }) : t(`ideas.kpiUnknown.${key}`)}
        >
          <View style={styles.item}>
            <Icon name={ICONS[key]} size={17} tone={value ? 'text' : 'textMuted'} />
            <AppText variant="label" tone={value ? 'text' : 'textMuted'} numberOfLines={1}>
              {value ?? t('ideas.kpiMissing')}
            </AppText>
          </View>
          <AppText variant="caption" numberOfLines={1}>
            {t(`ideas.kpiNames.${key}`)}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  tile: { flexShrink: 1, gap: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
