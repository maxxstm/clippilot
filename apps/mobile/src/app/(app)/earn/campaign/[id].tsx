import { Stack, router, type Href, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { useCampaigns, useSaveEntry, useUpdateCampaign } from '@/features/earn/api';
import { amountText, dayText, parseAmount, type CampaignView, type PostedVideo } from '@/features/earn/model';
import { useMoney } from '@/features/earn/useMoney';
import { useCreateProject } from '@/features/editor/api';
import { CustomIdeaError, useCreateCustomIdea } from '@/features/ideas/api';
import { CopyButton } from '@/features/ideas/CopyButton';
import { platformIcon } from '@/features/platformIcons';
import { useTheme } from '@/theme/useTheme';

export default function CampaignScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const campaigns = useCampaigns();
  if (campaigns.isPending) return <LoadingState />;
  if (campaigns.isError) return <ErrorState onRetry={() => void campaigns.refetch()} />;
  const view = campaigns.data.find((c) => c.campaign.id === id);
  return view ? <Detail view={view} /> : <ErrorState message={t('earn.gone')} />;
}

/** Eine Kampagne: Skript erstellen, Videos drehen, einreichen, Einnahmen festhalten. */
function Detail({ view }: { view: CampaignView }) {
  const { t, i18n } = useTranslation();
  const { colors, radius } = useTheme();
  const money = useMoney();
  const script = useCreateCustomIdea();
  const project = useCreateProject();
  const update = useUpdateCampaign();
  const [open, setOpen] = useState<string | null>(null);
  const { campaign: c, videos } = view;
  const limited = script.error instanceof CustomIdeaError && script.error.code === 'limit_reached';
  const cash = (n: number) => money(n, c.currency);
  const rates = [
    c.per_thousand ? t('earn.rate.thousand', { amount: cash(c.per_thousand) }) : null,
    c.per_video ? t('earn.rate.video', { amount: cash(c.per_video) }) : null,
    c.max_per_video ? t('earn.rate.max', { amount: cash(c.max_per_video) }) : null,
  ].filter(Boolean);
  const current = videos.find((v) => v.post.id === open);
  const link = c.url;
  const stateOf = (v: PostedVideo) =>
    v.paid !== null
      ? t('earn.got', { amount: cash(v.paid) })
      : [
          t(v.submitted ? 'earn.submitted' : 'earn.notSubmitted'),
          v.views === null ? null : t('earn.views', { count: v.views, n: v.views.toLocaleString(i18n.language) }),
          v.estimate === null ? null : t('earn.aboutShort', { amount: cash(v.estimate) }),
        ]
          .filter(Boolean)
          .join(' · ');

  return (
    <Screen
      kind="stack"
      footer={
        view.ended ? null : (
          <>
            <Button
              testID="campaign-script"
              icon="sparkles-outline"
              label={t(script.isPending ? 'trends.creating' : 'earn.makeScript')}
              loading={script.isPending}
              disabled={project.isPending}
              onPress={() =>
                script.mutate(
                  { campaignId: c.id },
                  { onSuccess: (id) => router.push({ pathname: '/idea/[id]', params: { id } }) },
                )
              }
            />
            <Button
              testID="campaign-studio"
              variant="ghost"
              label={t('earn.toStudio')}
              loading={project.isPending}
              disabled={script.isPending}
              onPress={() =>
                project.mutate(
                  { campaign: c },
                  { onSuccess: (id) => router.push({ pathname: '/project/[id]', params: { id } }) },
                )
              }
            />
          </>
        )
      }
    >
      <Stack.Screen options={{ title: c.name }} />
      {script.isError ? <Notice tone="danger" text={t(limited ? 'today.customLimit' : 'today.customError')} /> : null}
      {project.isError || update.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      <View style={styles.numbers} testID="campaign-money">
        {[
          { label: t('earn.paidTotal'), value: cash(view.paid) },
          { label: t('earn.estimateTotal'), value: cash(view.estimate) },
        ].map((x) => (
          <View key={x.label} style={[styles.number, { backgroundColor: colors.surface, borderRadius: radius.lg }]}>
            <AppText variant="heading">{x.value}</AppText>
            <AppText variant="caption">{x.label}</AppText>
          </View>
        ))}
      </View>
      {videos.length ? (
        <List title={t('earn.videos')} testID="campaign-videos">
          {videos.map((v) => (
            <ListRow
              key={v.post.id}
              icon={platformIcon(v.post.platform)}
              title={v.title || t('editor.untitled')}
              subtitle={stateOf(v)}
              subtitleTone={v.submitted || v.paid !== null ? undefined : 'danger'}
              onPress={() => setOpen(v.post.id)}
              testID={`entry-${v.post.id}`}
            />
          ))}
        </List>
      ) : null}
      {view.ideas.length || view.drafts.length ? (
        <List title={t('earn.inWork')}>
          {view.drafts.map((p) => (
            <ListRow
              key={p.id}
              icon="cut-outline"
              title={p.title || t('editor.untitled')}
              subtitle={t(p.output_path ? 'earn.readyToPost' : 'earn.inStudio')}
              onPress={() =>
                router.push({ pathname: p.output_path ? '/post/[id]' : '/project/[id]', params: { id: p.id } })
              }
            />
          ))}
          {view.ideas.map((i) => (
            <ListRow
              key={i.id}
              icon="document-text-outline"
              title={i.title}
              subtitle={t('earn.scriptReady')}
              onPress={() => router.push({ pathname: '/idea/[id]', params: { id: i.id } })}
            />
          ))}
        </List>
      ) : null}
      <View style={styles.section}>
        <AppText variant="label">{t('earn.brief')}</AppText>
        <AppText>{c.brief || t('earn.briefEmpty')}</AppText>
        {c.tags ? <AppText variant="muted">{c.tags}</AppText> : null}
        {rates.length ? <AppText variant="muted">{rates.join(' · ')}</AppText> : null}
        {c.ends_on ? <AppText variant="muted">{t('earn.until', { date: dayText(c.ends_on) })}</AppText> : null}
      </View>
      <View style={styles.actions}>
        {link ? (
          <Button
            size="sm"
            variant="secondary"
            external
            label={t('earn.openCampaign')}
            onPress={() => void Linking.openURL(link)}
          />
        ) : null}
        <Button
          testID="edit-campaign"
          size="sm"
          variant="secondary"
          icon="create-outline"
          label={t('earn.form.edit')}
          onPress={() => router.push(`/earn/form?id=${c.id}` as Href)}
        />
        {c.archived_at || !view.ended ? (
          <Button
            testID="archive-campaign"
            size="sm"
            variant="ghost"
            label={t(c.archived_at ? 'earn.reopen' : 'earn.finish')}
            loading={update.isPending}
            onPress={() => update.mutate({ id: c.id, archived_at: c.archived_at ? null : new Date().toISOString() })}
          />
        ) : null}
      </View>
      <AppText variant="caption">{t('earn.estimateNote')}</AppText>
      {current ? <EntrySheet key={current.post.id} video={current} link={link} onClose={() => setOpen(null)} /> : null}
    </Screen>
  );
}

function EntrySheet({ video, link, onClose }: { video: PostedVideo; link: string | null; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveEntry();
  const [submitted, setSubmitted] = useState(video.submitted);
  const [paid, setPaid] = useState(amountText(video.paid));
  const amount = parseAmount(paid, true);
  const { permalink } = video.post;
  return (
    <Sheet
      title={video.title || t('editor.untitled')}
      subtitle={t(`platforms.${video.post.platform as 'instagram'}`)}
      closeLabel={t('common.close')}
      onClose={onClose}
      testID="entry-sheet"
      footer={
        <Button
          testID="save-entry"
          label={t('earn.form.save')}
          loading={save.isPending}
          disabled={amount === undefined}
          onPress={() =>
            amount !== undefined &&
            save.mutate({ postId: video.post.id, submitted, paid: amount }, { onSuccess: onClose })
          }
        />
      }
    >
      <AppText variant="muted">{t('earn.entryHint')}</AppText>
      {permalink || link ? (
        <View style={styles.actions}>
          {permalink ? <CopyButton size="sm" text={permalink} label={t('earn.copyLink')} /> : null}
          {link ? (
            <Button
              size="sm"
              variant="secondary"
              external
              label={t('earn.openCampaign')}
              onPress={() => void Linking.openURL(link)}
            />
          ) : null}
        </View>
      ) : null}
      <List>
        <ListRow
          title={t('earn.submittedLabel')}
          right={
            <Toggle
              testID="entry-submitted"
              label={t('earn.submittedLabel')}
              value={submitted}
              onChange={setSubmitted}
            />
          }
        />
      </List>
      <TextField
        label={t('earn.paidLabel')}
        value={paid}
        onChangeText={setPaid}
        inputMode="decimal"
        error={amount === undefined ? t('earn.form.amountWrong') : undefined}
      />
      {save.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: 'row', gap: 10 },
  number: { flex: 1, padding: 16, gap: 4 },
  section: { gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
