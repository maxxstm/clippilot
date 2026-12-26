import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';

import type { Kpi } from './reel';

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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
