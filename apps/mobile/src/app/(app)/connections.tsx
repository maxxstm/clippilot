import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Icon } from '@/components/Icon';
import { List, ListRow } from '@/components/List';
import { PageHead } from '@/components/PageHead';
import { StepProgress } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { ListSkeleton } from '@/components/Skeleton';
import { ErrorState } from '@/components/StateViews';
import { AccountSheet } from '@/features/connect/AccountSheet';
import { useConnectionState, useDisconnectAccount } from '@/features/connect/api';
import { useMainAccount } from '@/features/connect/mainAccount';
import { MainAccountPrompt } from '@/features/connect/MainAccountPrompt';
import {
  POST_PLATFORMS,
  SERVICE_NAMES,
  SERVICE_STEPS,
  type ConnectTarget,
  type PostPlatform,
} from '@/features/connect/steps';
import { platformIcon } from '@/features/platformIcons';

/** Übersicht „Wo willst du posten?“ (D-055): ein Status pro Plattform, ein Tipp startet die Führung. */
export default function ConnectionsScreen() {
  const { t } = useTranslation();
  const state = useConnectionState();
  const disconnect = useDisconnectAccount();
  const { mainId } = useMainAccount();
  const [selected, setSelected] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  if (state.isPending)
    return (
      <Screen kind="stack">
        <ListSkeleton rows={4} />
      </Screen>
    );
  if (state.isError) return <ErrorState onRetry={() => void state.refetch()} />;

  const open = (target: ConnectTarget) =>
    router.push({ pathname: '/connect/[target]', params: { target } } as unknown as Href);
  const isOn = (p: PostPlatform) => state.account(p)?.status === 'connected';
  const count = POST_PLATFORMS.filter(isOn).length;
  const next = POST_PLATFORMS.find((p) => !isOn(p));
  const all = POST_PLATFORMS.flatMap(state.accounts);
  const selectedAccount = all.find((a) => a.id === selected);
  const removingAccount = all.find((a) => a.id === removing);
  const speaks = (l: string | null) => (l ? t(`profile.languages.${l as 'de'}`) : null);
  const connected = <Icon name="checkmark-circle" size={24} tone="success" />;

  return (
    <Screen
      kind="stack"
      footer={
        next ? (
          <Button
            label={t(count ? 'connect.continueWith' : 'connect.startWith', { platform: t(`platforms.${next}`) })}
            onPress={() => open(next)}
          />
        ) : null
      }
    >
      <PageHead
        title={t(next ? 'connect.title' : 'connect.titleDone')}
        body={count ? t('connect.progress', { count, total: POST_PLATFORMS.length }) : t('connect.subtitle')}
      />
      {count ? <StepProgress index={count - 1} total={POST_PLATFORMS.length} /> : null}

      <List>
        {POST_PLATFORMS.flatMap((p) => {
          const accounts = state.accounts(p);
          if (!accounts.length)
            return (
              <ListRow
                key={p}
                testID={`connect-${p}`}
                icon={platformIcon(p)}
                title={t(`platforms.${p}`)}
                subtitle={t('connect.status.off')}
                onPress={() => open(p)}
                right={<Badge tone="primary" label={t('connect.connect')} />}
              />
            );
          return accounts.map((account, i) => {
            const on = account.status === 'connected';
            // Ein einzelnes Konto ohne Sprache gilt für alles; erst bei mehreren muss man wählen
            const missing = on && accounts.length > 1 && !account.language;
            const name = account.display_name || t(`platforms.${p}`);
            return (
              <ListRow
                key={account.id}
                testID={i ? `connect-${p}-${i + 1}` : `connect-${p}`}
                icon={platformIcon(p)}
                title={t(`platforms.${p}`)}
                subtitle={
                  on
                    ? [
                        name,
                        account.id === mainId ? t('mainAccount.name') : null,
                        missing ? t('connect.assign.missing') : speaks(account.language),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : `${name} · ${t('connect.status.expired')}`
                }
                subtitleTone={!on || missing ? 'danger' : undefined}
                onPress={() => (on ? setSelected(account.id) : open(p))}
                right={
                  on && !missing ? (
                    connected
                  ) : (
                    <Badge tone="primary" label={t(on ? 'connect.assign.action' : 'connect.renew')} />
                  )
                }
              />
            );
          });
        })}
        <ListRow
          testID="connect-snapchat"
          icon={platformIcon('snapchat')}
          title={t('platforms.snapchat')}
          subtitle={t('connect.status.share')}
        />
      </List>

      {state.isAdmin ? (
        <List title={t('connect.extras')}>
          {Object.values(SERVICE_STEPS).map(({ service, secret }) => (
            <ListRow
              key={service}
              testID={`connect-${service}`}
              icon={platformIcon(service)}
              title={SERVICE_NAMES[service]}
              subtitle={t(`connect.${service}Use`)}
              onPress={() => open(service)}
              right={state.has(secret) ? connected : <Badge tone="primary" label={t('connect.connect')} />}
            />
          ))}
          <ListRow
            testID="connect-keys"
            icon="options-outline"
            title={t('connect.moreKeys')}
            subtitle={t('connect.moreKeysHint')}
            onPress={() => router.push('/keys' as Href)}
          />
        </List>
      ) : null}
      <AppText variant="caption">{t('connect.snapchatHint')}</AppText>

      <MainAccountPrompt />
      {selectedAccount && !removing ? (
        <AccountSheet
          key={selectedAccount.id}
          account={selectedAccount}
          onClose={() => setSelected(null)}
          onAddAnother={() => {
            setSelected(null);
            open(selectedAccount.platform as PostPlatform);
          }}
          onDisconnect={() => {
            setSelected(null);
            setRemoving(selectedAccount.id);
          }}
        />
      ) : null}
      <ConfirmDialog
        visible={!!removingAccount}
        title={t('connect.disconnectTitle', {
          platform:
            removingAccount?.display_name ||
            t(`platforms.${(removingAccount?.platform ?? 'instagram') as PostPlatform}`),
        })}
        body={disconnect.isError ? t('common.errorGeneric') : t('connect.disconnectBody')}
        confirmLabel={t('connect.disconnect')}
        cancelLabel={t('common.cancel')}
        loading={disconnect.isPending}
        onCancel={() => {
          disconnect.reset();
          setRemoving(null);
        }}
        onConfirm={() =>
          removingAccount && disconnect.mutate(removingAccount.id, { onSuccess: () => setRemoving(null) })
        }
      />
    </Screen>
  );
}
