import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

import { AUTOPILOT_VIDEOS, COMPARISON, EXPORTS, type PaidPlan, type PlanId } from './model';

const COLUMNS: PlanId[] = ['free', 'creator', 'autopilot'];

/** Gratis, Creator und Autopilot nebeneinander. Die Spalte des gewählten Abos ist hervorgehoben. */
export function Comparison({ plan }: { plan: PaidPlan }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const values = { creator: EXPORTS.creator, autopilot: EXPORTS.autopilot, videos: AUTOPILOT_VIDEOS };
  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('plans.compare')}</AppText>
      <View
        role="table"
        accessibilityLabel={t('plans.compare')}
        style={[styles.table, { backgroundColor: colors.surface, borderRadius: radius.lg }]}
      >
        <View role="row" style={styles.head}>
          {COLUMNS.map((id) => (
            <View key={id} role="columnheader" style={styles.cell}>
              <AppText variant="label" tone={id === plan ? 'highlight' : 'text'} center style={styles.column}>
                {t(`plans.${id}.name`)}
              </AppText>
            </View>
          ))}
        </View>
        {COMPARISON.map((row) => (
          <View key={row.key} style={[styles.group, { borderTopColor: colors.border }]}>
            <AppText variant="caption" center>
              {t(`plans.rows.${row.key}`)}
            </AppText>
            <View role="row" accessibilityLabel={t(`plans.rows.${row.key}`)} style={styles.cells}>
              {COLUMNS.map((id) => {
                const value = row[id];
                return (
                  <View key={id} role="cell" style={styles.cell}>
                    {typeof value === 'string' ? (
                      <AppText variant="muted" tone={id === 'free' ? 'textMuted' : 'text'} center>
                        {t(`plans.values.${value}`, values)}
                      </AppText>
                    ) : (
                      <View role="img" accessibilityLabel={t(value ? 'plans.included' : 'plans.missing')}>
                        <Icon
                          name={value ? 'checkmark' : 'remove'}
                          size={20}
                          tone={value ? 'highlight' : 'textMuted'}
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  table: { paddingHorizontal: 8, paddingTop: 14, paddingBottom: 6 },
  head: { flexDirection: 'row', paddingBottom: 12 },
  column: { fontSize: 15 },
  group: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 10, gap: 4 },
  cells: { flexDirection: 'row', alignItems: 'center' },
  cell: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
});
