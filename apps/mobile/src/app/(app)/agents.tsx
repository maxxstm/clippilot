import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { Toggle } from '@/components/Toggle';
import { useAgentKeys, useCreateAgentKey, useSubmissions, useUpdateAgentKey } from '@/features/agents/api';
import { ApprovalCard, formatWhen } from '@/features/agents/ApprovalCard';
import { agentState, hermesConfig } from '@/features/agents/model';
import { useDemo } from '@/features/demo/useDemo';
import { CopyButton } from '@/features/ideas/CopyButton';
import { envResult } from '@/lib/env';

/** Eigene Agents: was auf Freigabe wartet, ihre Schlüssel und wie man sie verbindet (D-111 bis D-114). */
export default function AgentsScreen() {
  const { t, i18n } = useTranslation();
  const demo = useDemo();
  const keys = useAgentKeys();
  const submissions = useSubmissions();
  const create = useCreateAgentKey();
  const update = useUpdateAgentKey();
  const [name, setName] = useState('');
  const [revoking, setRevoking] = useState<string | null>(null);

  if (keys.isPending || submissions.isPending) return <LoadingState />;
  if (keys.isError || submissions.isError)
    return (
      <ErrorState
        onRetry={() => {
          void keys.refetch();
          void submissions.refetch();
        }}
      />
    );

  const waiting = submissions.data.filter((s) => s.status === 'pending');
  const recent = submissions.data.filter((s) => s.status !== 'pending').slice(0, 10);
  const url = envResult.ok ? `${envResult.env.supabaseUrl}/functions/v1/agent/mcp` : '';
  const secret = create.data;

  return (
    <Screen kind="stack">
      <PageHead title={t('agents.intro')} body={t('agents.introBody')} />

      {waiting.length ? (
        <>
          <AppText variant="caption" accessibilityRole="header" aria-level={2}>
            {t('agents.waiting', { count: waiting.length })}
          </AppText>
          {waiting.map((item) => (
            <ApprovalCard key={item.id} item={item} />
          ))}
        </>
      ) : null}

      {keys.data.length ? (
        <List title={t('agents.keys.title')} testID="agent-keys">
          {keys.data.map((key) => (
            <ListRow
              key={key.id}
              title={key.name}
              subtitle={`${key.key_prefix}… · ${
                key.last_used_at
                  ? t('agents.keys.used', { when: formatWhen(key.last_used_at, i18n.language) })
                  : t('agents.keys.unused')
              }`}
            >
              <View style={styles.mode}>
                <AppText variant="muted" style={styles.grow}>
                  {t(key.post_mode === 'direct' ? 'agents.keys.direct' : 'agents.keys.review')}
                </AppText>
                <Toggle
                  label={t('agents.keys.directLabel', { name: key.name })}
                  value={key.post_mode === 'direct'}
                  onChange={(on) => update.mutate({ id: key.id, post_mode: on ? 'direct' : 'review' })}
                />
              </View>
              <Button
                size="sm"
                variant="ghost"
                icon="trash-outline"
                label={t('agents.keys.revoke')}
                onPress={() => setRevoking(key.id)}
              />
            </ListRow>
          ))}
        </List>
      ) : null}
      {update.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}

      <Card>
        {secret ? (
          <View style={styles.block} testID="agent-secret">
            <Notice tone="success" text={t('agents.keys.once')} />
            <AppText variant="body" selectable>
              {secret}
            </AppText>
            <CopyButton text={secret} label={t('agents.keys.copy')} />
            <Button size="sm" variant="ghost" label={t('agents.keys.done')} onPress={() => create.reset()} />
          </View>
        ) : (
          <View style={styles.block}>
            <TextField
              label={t('agents.keys.name')}
              placeholder={t('agents.keys.namePlaceholder')}
              value={name}
              onChangeText={setName}
              maxLength={80}
            />
            {create.isError ? <Notice tone="danger" text={t('agents.keys.failed')} /> : null}
            {demo ? <Notice text={t('agents.keys.demo')} /> : null}
            <Button
              icon="key-outline"
              testID="agent-create-key"
              variant={waiting.length ? 'secondary' : 'primary'}
              label={t('agents.keys.create')}
              disabled={demo || !name.trim()}
              loading={create.isPending}
              onPress={() => create.mutate({ name: name.trim(), mode: 'review' }, { onSuccess: () => setName('') })}
            />
          </View>
        )}
      </Card>

      <Card>
        <AppText variant="label">{t('agents.connect.title')}</AppText>
        <AppText variant="muted">{t('agents.connect.body')}</AppText>
        <AppText variant="caption" selectable>
          {hermesConfig(url)}
        </AppText>
        <CopyButton text={hermesConfig(url)} label={t('agents.connect.copy')} />
      </Card>

      {recent.length ? (
        <List title={t('agents.recent')}>
          {recent.map((item) => (
            <ListRow
              key={item.id}
              title={item.project?.title ?? ''}
              subtitle={`${t(`platforms.${item.platform as 'instagram'}`)} · ${t(
                `agents.state.${agentState(item.status, item.postStatus)}`,
              )} · ${formatWhen(item.publish_at ?? item.created_at, i18n.language)}`}
            />
          ))}
        </List>
      ) : null}

      <ConfirmDialog
        visible={revoking !== null}
        title={t('agents.keys.revokeTitle')}
        body={t('agents.keys.revokeBody')}
        confirmLabel={t('agents.keys.revoke')}
        cancelLabel={t('common.cancel')}
        loading={update.isPending}
        onCancel={() => setRevoking(null)}
        onConfirm={() =>
          revoking &&
          update.mutate({ id: revoking, revoked_at: new Date().toISOString() }, { onSuccess: () => setRevoking(null) })
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 10 },
  mode: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
});
