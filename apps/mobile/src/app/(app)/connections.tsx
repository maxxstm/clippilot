import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useConnectionState, useDisconnectAccount } from '@/features/connect/api';
import { POST_PLATFORMS, type ConnectTarget, type PostPlatform } from '@/features/connect/steps';
import { Notice, Pill, PLATFORM_ICONS, PlatformRow, StatusIcon } from '@/features/connect/ui';
import { useTheme } from '@/theme/useTheme';

/** Übersicht „Wo willst du posten?“ (D-055): ein Status pro Plattform, ein Tipp startet die Führung. */
export default function ConnectionsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const state = useConnectionState();
  const disconnect = useDisconnectAccount();
  const [removing, setRemoving] = useState<PostPlatform | null>(null);

  if (state.isPending) return <LoadingState />;
  if (state.isError) return <ErrorState onRetry={() => void state.refetch()} />;

  const open = (target: ConnectTarget) =>
    router.push({ pathname: '/connect/[target]', params: { target } } as unknown as Href);
  const isOn = (p: PostPlatform) => state.account(p)?.status === 'connected';
  const count = POST_PLATFORMS.filter(isOn).length;
  const next = POST_PLATFORMS.find((p) => !isOn(p));
  const removingAccount = removing ? state.account(removing) : undefined;

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <View style={styles.head}>
        <AppText variant="title">{t(next ? 'connect.title' : 'connect.titleDone')}</AppText>
        <AppText variant="muted">
          {count ? t('connect.progress', { count, total: POST_PLATFORMS.length }) : t('connect.subtitle')}
        </AppText>
      </View>
      {count ? (
        <View style={[styles.track, { backgroundColor: colors.border }]}>
          <View
            style={[
              styles.fill,
              { backgroundColor: colors.primary, width: `${(count / POST_PLATFORMS.length) * 100}%` },
            ]}
          />
        </View>
      ) : null}

      <View style={styles.list}>
        {POST_PLATFORMS.map((p) => {
          const account = state.account(p);
          const on = account?.status === 'connected';
          return (
            <PlatformRow
              key={p}
              testID={`connect-${p}`}
              icon={PLATFORM_ICONS[p]}
              title={t(`platforms.${p}`)}
              subtitle={
                on ? (account.display_name ?? '') : t(account ? 'connect.status.expired' : 'connect.status.off')
              }
              done={on}
              onPress={() => (on ? setRemoving(p) : open(p))}
              right={
                on ? (
                  <StatusIcon name="checkmark-circle" tone="success" />
                ) : (
                  <Pill label={t(account ? 'connect.renew' : 'connect.connect')} />
                )
              }
            />
          );
        })}
        <PlatformRow
          testID="connect-snapchat"
          icon={PLATFORM_ICONS.snapchat}
          title={t('platforms.snapchat')}
          subtitle={t('connect.status.share')}
        />
      </View>
      <Notice icon="information-circle-outline" text={t('connect.snapchatHint')} />

      {state.isAdmin ? (
        <View style={styles.list}>
          <AppText variant="heading">{t('connect.extras')}</AppText>
          <PlatformRow
            testID="connect-gemini"
            icon={PLATFORM_ICONS.gemini}
            title="Gemini"
            subtitle={t('connect.geminiUse')}
            done={state.has('gemini_api_key')}
            onPress={() => open('gemini')}
            right={
              state.has('gemini_api_key') ? (
                <StatusIcon name="checkmark-circle" tone="success" />
              ) : (
                <Pill label={t('connect.connect')} />
              )
            }
          />
          <PlatformRow
            testID="connect-keys"
            icon="options-outline"
            title={t('connect.moreKeys')}
            subtitle={t('connect.moreKeysHint')}
            onPress={() => router.push('/keys' as Href)}
            right={<StatusIcon name="chevron-forward" tone="textMuted" />}
          />
        </View>
      ) : null}

      {next ? (
        <View style={styles.footer}>
          <Button
            label={t(count ? 'connect.continueWith' : 'connect.startWith', { platform: t(`platforms.${next}`) })}
            onPress={() => open(next)}
          />
        </View>
      ) : null}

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

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  footer: { marginTop: 'auto', paddingBottom: 16 },
});
