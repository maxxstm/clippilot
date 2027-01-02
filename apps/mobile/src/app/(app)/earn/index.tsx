import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/Skeleton';
import { useCampaigns } from '@/features/earn/api';
import type { CampaignView } from '@/features/earn/model';
import { CHECKED_ON, GROUPS, programsFor } from '@/features/earn/programs';
import { useMoney } from '@/features/earn/useMoney';
import { useActiveBrand } from '@/features/profile/brands';

/** Geld verdienen: eigene Kampagnen und geprüfte Programme, bezahlt wird beim Anbieter (D-150). */
export default function EarnScreen() {
  const { t, i18n } = useTranslation();
  const { brand } = useActiveBrand();
  const campaigns = useCampaigns();
  const go = (href: string) => () => router.push(href as Href);
  const running = (campaigns.data ?? []).filter((c) => !c.ended);
  const ended = (campaigns.data ?? []).filter((c) => c.ended);
  return (
    <Screen kind="stack">
      <AppText variant="muted">{t('earn.intro')}</AppText>
      {campaigns.isPending ? <Skeleton height={72} radius={20} /> : null}
      {campaigns.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      <List title={t('earn.mine')} testID="my-campaigns">
        {running.map((c) => (
          <CampaignRow key={c.campaign.id} view={c} onPress={go(`/earn/campaign/${c.campaign.id}`)} />
        ))}
        <ListRow
          icon="add"
          title={t('earn.addOwn')}
          subtitle={t('earn.addOwnHint')}
          onPress={go('/earn/form')}
          testID="add-campaign"
        />
      </List>
      {GROUPS.map((group) => (
        <List key={group} title={t(`earn.groups.${group}`)}>
          {programsFor(group, brand?.platforms ?? []).map((p) => (
            <ListRow
              key={p.id}
              icon={p.icon}
              title={t(`earn.programs.${p.id}.name`)}
              subtitle={t(`earn.programs.${p.id}.short`)}
              onPress={go(`/earn/program/${p.id}`)}
              testID={`program-${p.id}`}
            />
          ))}
        </List>
      ))}
      {ended.length ? (
        <List title={t('earn.ended')}>
          {ended.map((c) => (
            <CampaignRow key={c.campaign.id} view={c} onPress={go(`/earn/campaign/${c.campaign.id}`)} />
          ))}
        </List>
      ) : null}
      <View style={styles.foot}>
        <AppText variant="caption">
          {t('earn.checked', { date: new Date(CHECKED_ON).toLocaleDateString(i18n.language) })}
        </AppText>
        <AppText variant="caption">{t('earn.tax')}</AppText>
      </View>
    </Screen>
  );
}

function CampaignRow({ view, onPress }: { view: CampaignView; onPress: () => void }) {
  const { t } = useTranslation();
  const money = useMoney();
  const { campaign: c, videos, toSubmit } = view;
  const parts = [
    t('earn.videoCount', { count: videos.length }),
    view.paid ? t('earn.gotShort', { amount: money(view.paid, c.currency) }) : null,
    view.estimate ? t('earn.aboutShort', { amount: money(view.estimate, c.currency) }) : null,
  ];
  return (
    <ListRow
      icon={toSubmit && !view.ended ? 'alert-circle-outline' : 'cash-outline'}
      title={c.name}
      subtitle={toSubmit && !view.ended ? t('earn.toSubmit', { count: toSubmit }) : parts.filter(Boolean).join(' · ')}
      onPress={onPress}
      testID={`campaign-${c.id}`}
    />
  );
}

const styles = StyleSheet.create({ foot: { gap: 8 } });
