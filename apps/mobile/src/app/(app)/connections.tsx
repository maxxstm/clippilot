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
import { useConnectionState, useDisconnectAccount } from '@/features/connect/api';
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
  const [removing, setRemoving] = useState<PostPlatform | null>(null);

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
  const removingAccount = removing ? state.account(removing) : undefined;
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
        {POST_PLATFORMS.map((p) => {
          const account = state.account(p);
          const on = account?.status === 'connected';
          return (
            <ListRow
              key={p}
              testID={`connect-${p}`}
              icon={platformIcon(p)}
              title={t(`platforms.${p}`)}
              subtitle={
                on ? (account.display_name ?? '') : t(account ? 'connect.status.expired' : 'connect.status.off')
              }
              subtitleTone={account && !on ? 'danger' : undefined}
              onPress={() => (on ? setRemoving(p) : open(p))}
              right={on ? connected : <Badge tone="primary" label={t(account ? 'connect.renew' : 'connect.connect')} />}
            />
          );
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

      <ConfirmDialog
        visible={!!removingAccount}
        title={t('connect.disconnectTitle', { platform: removing ? t(`platforms.${removing}`) : '' })}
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
