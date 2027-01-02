import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

import { AUTOPILOT_VIDEOS, COMPARISON, EXPORTS, LOYALTY, type PaidPlan, type PlanId } from './model';

const COLUMNS: PlanId[] = ['free', 'creator', 'autopilot'];

/** Gratis, Creator und Autopilot nebeneinander. Die Spalte des gewählten Abos ist hervorgehoben. */
export function Comparison({ plan }: { plan: PaidPlan }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const values = {
    creator: EXPORTS.creator,
    autopilot: EXPORTS.autopilot,
    videos: AUTOPILOT_VIDEOS,
    creatorFrom: LOYALTY.creator[0],
    creatorTo: LOYALTY.creator.at(-1),
    autopilotFrom: LOYALTY.autopilot[0],
    autopilotTo: LOYALTY.autopilot.at(-1),
  };
  const line = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border };
  const tint = (id: PlanId) => id === plan && { backgroundColor: colors.surfaceRaised };
  return (
    <View style={styles.section}>
      <AppText variant="heading">{t('plans.compare')}</AppText>
      <View
        role="table"
        accessibilityLabel={t('plans.compare')}
        style={[styles.table, { backgroundColor: colors.surface, borderRadius: radius.lg }]}
      >
        <View role="row" style={styles.row}>
          <View role="columnheader" aria-label={t('plans.feature')} style={styles.label} />
          {COLUMNS.map((id) => (
            <View key={id} role="columnheader" style={[styles.cell, styles.first, tint(id)]}>
              <AppText variant="caption" tone={id === plan ? 'highlight' : 'text'} center style={styles.name}>
                {t(`plans.${id}.name`)}
              </AppText>
            </View>
          ))}
        </View>
        {COMPARISON.map((row, i) => (
          <View key={row.key} role="row" style={styles.row}>
            <View role="rowheader" style={[styles.label, line]}>
              <AppText variant="caption" tone="text">
                {t(`plans.rows.${row.key}`)}
              </AppText>
            </View>
            {COLUMNS.map((id) => {
              const value = row[id];
              return (
                <View
                  key={id}
                  role="cell"
                  style={[styles.cell, line, tint(id), i === COMPARISON.length - 1 && styles.last]}
                >
                  {typeof value === 'string' ? (
                    <AppText variant="caption" tone={id === plan ? 'text' : 'textMuted'} center>
                      {t(`plans.values.${value}`, values)}
                    </AppText>
                  ) : (
                    <View role="img" accessibilityLabel={t(value ? 'plans.included' : 'plans.missing')}>
                      <Icon
                        name={value ? 'checkmark' : 'remove'}
                        size={18}
                        tone={value && id === plan ? 'highlight' : 'textMuted'}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>
      <AppText variant="caption">{t('plans.compareNote')}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  table: { paddingLeft: 16, paddingRight: 8, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  label: { flex: 1.45, justifyContent: 'center', paddingVertical: 14, paddingRight: 8 },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 2 },
  first: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  last: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  name: { fontSize: 14 },
});
