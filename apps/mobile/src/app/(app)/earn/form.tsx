import { Stack, router, type Href, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { useCampaigns, useDeleteCampaign, useSaveCampaign } from '@/features/earn/api';
import { amountText, dayText, parseAmount, parseDay, type Campaign } from '@/features/earn/model';
import { programOf } from '@/features/earn/programs';

/** Kampagne eintragen oder ändern. */
export default function CampaignFormScreen() {
  const { t } = useTranslation();
  const { id, program } = useLocalSearchParams<{ id?: string; program?: string }>();
  const campaigns = useCampaigns();
  if (!id) return <Form program={programOf(program)?.id ?? 'other'} />;
  if (campaigns.isPending) return <LoadingState />;
  if (campaigns.isError) return <ErrorState onRetry={() => void campaigns.refetch()} />;
  const found = campaigns.data.find((c) => c.campaign.id === id)?.campaign;
  return found ? <Form program={found.program} campaign={found} /> : <ErrorState message={t('earn.gone')} />;
}

function Form({ program, campaign }: { program: string; campaign?: Campaign }) {
  const { t } = useTranslation();
  const save = useSaveCampaign();
  const remove = useDeleteCampaign();
  const [asking, setAsking] = useState(false);
  const [tried, setTried] = useState(false);
  const [v, setV] = useState({
    name: campaign?.name ?? '',
    url: campaign?.url ?? '',
    brief: campaign?.brief ?? '',
    tags: campaign?.tags ?? '',
    currency: campaign?.currency ?? programOf(program)?.campaign ?? 'EUR',
    thousand: amountText(campaign?.per_thousand ?? null),
    video: amountText(campaign?.per_video ?? null),
    max: amountText(campaign?.max_per_video ?? null),
    ends: dayText(campaign?.ends_on ?? null),
  });
  const set = (key: keyof typeof v) => (value: string) => setV((s) => ({ ...s, [key]: value }));

  const amounts = { thousand: parseAmount(v.thousand), video: parseAmount(v.video), max: parseAmount(v.max) };
  const ends = parseDay(v.ends);
  const url = v.url.trim() && !/^https?:\/\//.test(v.url.trim()) ? `https://${v.url.trim()}` : v.url.trim();
  const errors = {
    name: v.name.trim() ? undefined : t('earn.form.nameMissing'),
    url: !url || /^https:\/\/[^\s/]+\.[^\s]+$/.test(url) ? undefined : t('earn.form.urlWrong'),
    thousand: amounts.thousand === undefined ? t('earn.form.amountWrong') : undefined,
    video: amounts.video === undefined ? t('earn.form.amountWrong') : undefined,
    max: amounts.max === undefined ? t('earn.form.amountWrong') : undefined,
    ends: ends === undefined ? t('earn.form.dayWrong') : undefined,
  };
  const shown = tried ? errors : ({} as Partial<typeof errors>);

  const submit = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean) || ends === undefined) return;
    save.mutate(
      {
        id: campaign?.id,
        program,
        name: v.name.trim(),
        url: url || null,
        brief: v.brief.trim(),
        tags: v.tags.trim(),
        currency: v.currency,
        per_thousand: amounts.thousand ?? null,
        per_video: amounts.video ?? null,
        max_per_video: amounts.max ?? null,
        ends_on: ends,
      },
      {
        onSuccess: (id) => (campaign ? router.back() : router.replace(`/earn/campaign/${id}` as Href)),
      },
    );
  };

  return (
    <Screen
      kind="stack"
      footer={<Button testID="save-campaign" label={t('earn.form.save')} loading={save.isPending} onPress={submit} />}
    >
      <Stack.Screen options={{ title: t(campaign ? 'earn.form.edit' : 'earn.form.title') }} />
      <AppText variant="muted">{t('earn.form.intro')}</AppText>
      {save.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      <TextField
        label={t('earn.form.name')}
        value={v.name}
        onChangeText={set('name')}
        maxLength={120}
        error={shown.name}
        placeholder={t('earn.form.namePlaceholder')}
      />
      <TextField
        label={t('earn.form.brief')}
        value={v.brief}
        onChangeText={set('brief')}
        multiline
        limit={3000}
        maxLength={3000}
        hint={t('earn.form.briefHint')}
      />
      <TextField
        label={t('earn.form.tags')}
        value={v.tags}
        onChangeText={set('tags')}
        maxLength={300}
        autoCapitalize="none"
        placeholder="#marke @marke"
      />
      <View style={styles.section}>
        <AppText variant="label">{t('earn.form.money')}</AppText>
        <Segmented
          value={v.currency}
          onChange={set('currency')}
          options={[
            { value: 'EUR', label: 'Euro' },
            { value: 'USD', label: 'Dollar' },
          ]}
        />
        {(['thousand', 'video', 'max'] as const).map((key) => (
          <TextField
            key={key}
            label={t(`earn.form.${key}`)}
            value={v[key]}
            onChangeText={set(key)}
            inputMode="decimal"
            error={shown[key]}
          />
        ))}
      </View>
      <TextField
        label={t('earn.form.ends')}
        value={v.ends}
        onChangeText={set('ends')}
        error={shown.ends}
        placeholder="31.01.2027"
      />
      <TextField
        label={t('earn.form.url')}
        value={v.url}
        onChangeText={set('url')}
        maxLength={480}
        inputMode="url"
        autoCapitalize="none"
        error={shown.url}
      />
      {campaign ? (
        <Button
          size="sm"
          variant="danger"
          icon="trash-outline"
          label={t('earn.form.delete')}
          onPress={() => setAsking(true)}
        />
      ) : null}
      <ConfirmDialog
        visible={asking}
        title={t('earn.form.deleteTitle')}
        body={t('earn.form.deleteBody')}
        confirmLabel={t('earn.form.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onCancel={() => setAsking(false)}
        onConfirm={() => campaign && remove.mutate(campaign.id, { onSuccess: () => router.dismissTo('/earn' as Href) })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { gap: 14 } });
