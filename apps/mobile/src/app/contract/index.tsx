import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Disclosure } from '@/components/Disclosure';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { DemoGate } from '@/features/demo/DemoGate';
import { useContracts, useDeclare, type Contract, type Receipt } from '@/features/plans/billing';
import { canWithdraw, formatPrice } from '@/features/plans/model';
import { useBillingError } from '@/features/plans/useBillingError';

/**
 * Kündigen (§ 312k BGB) und Widerrufen (§ 356a BGB) in zwei Schritten: Angaben, dann bestätigen.
 * Geht auch ohne Anmeldung; dann wird die Erklärung vermerkt und von Hand bearbeitet.
 */
export default function ContractScreen() {
  const { t } = useTranslation();
  return (
    <DemoGate body={t('demo.contractBody')}>
      <ContractForm />
    </DemoGate>
  );
}

function ContractForm() {
  const { t, i18n } = useTranslation();
  const { session, isLoading } = useAuth();
  const params = useLocalSearchParams<{ kind?: string }>();
  const kind = params.kind === 'withdraw' ? 'withdraw' : 'cancel';
  const contracts = useContracts();
  const declare = useDeclare();
  const errorText = useBillingError();

  const [picked, setPicked] = useState<string | null>(null);
  const [ref, setRef] = useState('');
  const [name, setName] = useState('');
  const [typedEmail, setEmail] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (isLoading || (session && contracts.isPending)) return <LoadingState />;

  const mine = (contracts.data ?? []).filter((c) =>
    kind === 'withdraw'
      ? canWithdraw(c.paid_at, c.status)
      : c.kind === 'subscription' && c.status === 'paid' && !c.cancel_at_period_end,
  );
  const contract = mine.find((c) => c.id === picked) ?? mine[0] ?? null;
  const email = typedEmail ?? session?.user.email ?? '';
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long', year: 'numeric' });
  const label = (c: Contract) =>
    c.kind === 'coins'
      ? t('billing.coins', { count: c.coins ?? 0 })
      : `Max Media AI ${t(`plans.${c.plan as 'creator'}.name`)}`;

  const errors = {
    ref: !contract && !ref.trim(),
    name: !name.trim(),
    email: !/^\S+@\S+\.\S+$/.test(email.trim()),
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const next = () => {
    setTried(true);
    if (!errors.ref && !errors.name && !errors.email) setConfirming(true);
  };
  const send = () =>
    declare.mutate({
      kind,
      contractId: contract?.id ?? null,
      ref: ref.trim(),
      name: name.trim(),
      email: email.trim(),
      reason: reason.trim(),
    });

  const what = contract ? label(contract) : ref.trim();
  const head = (title: string) => (
    <View style={styles.head}>
      <AppText variant="title" style={styles.title}>
        {title}
      </AppText>
      <IconButton icon="close" label={t('plans.close')} onPress={close} />
    </View>
  );

  if (declare.data) {
    const r = declare.data;
    const lines = receiptLines(r);
    return (
      <Screen footer={<Button label={t('contract.close')} onPress={close} />}>
        {head(t(`contract.${kind}.done`))}
        <Notice tone="success" text={outcome(r)} />
        <List testID="receipt">
          {lines.map(([title, value]) => (
            <ListRow key={title} title={title} subtitle={value} />
          ))}
        </List>
        {Platform.OS === 'web' ? (
          <Button
            variant="secondary"
            icon="download-outline"
            label={t('contract.save')}
            onPress={() =>
              saveText(
                `${t(`contract.${kind}.done`)}\n\n${outcome(r)}\n\n${lines.map((l) => l.join(': ')).join('\n')}\n`,
              )
            }
          />
        ) : null}
      </Screen>
    );
  }

  if (confirming)
    return (
      <Screen
        footer={
          <>
            {declare.isError ? <Notice tone="danger" text={errorText(declare.error)} /> : null}
            <Button
              testID="contract-confirm"
              label={t(`contract.${kind}.confirm`)}
              loading={declare.isPending}
              onPress={send}
            />
            <Button variant="ghost" label={t('common.back')} onPress={() => setConfirming(false)} />
          </>
        }
      >
        {head(t(`contract.${kind}.title`))}
        <AppText>{t(`contract.${kind}.${contract ? 'effect' : 'effectManual'}`)}</AppText>
        <List>
          <ListRow title={t('contract.contract')} subtitle={what} />
          <ListRow title={t('contract.name')} subtitle={name.trim()} />
          <ListRow title={t('contract.email')} subtitle={email.trim()} />
          {reason.trim() ? <ListRow title={t('contract.reason')} subtitle={reason.trim()} /> : null}
        </List>
      </Screen>
    );

  return (
    <Screen footer={<Button label={t('contract.next')} onPress={next} testID="contract-next" />}>
      {head(t(`contract.${kind}.title`))}
      <AppText variant="muted">{t(`contract.${kind}.intro`)}</AppText>
      {session && !mine.length ? <Notice text={t(`contract.${kind}.none`)} /> : null}
      {mine.length ? (
        <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={t('contract.contract')}>
          {mine.map((c) => (
            <ChoiceRow
              key={c.id}
              title={label(c)}
              subtitle={`${formatPrice(c.amount_cents, i18n.language)} · ${t('contract.since', { date: day(c.paid_at ?? '') })}`}
              selected={c.id === contract?.id}
              onPress={() => setPicked(c.id)}
            />
          ))}
        </View>
      ) : (
        <TextField
          label={t('contract.ref')}
          hint={t('contract.refHint')}
          value={ref}
          onChangeText={setRef}
          maxLength={120}
          error={tried && errors.ref ? t('contract.required') : undefined}
        />
      )}
      <TextField
        label={t('contract.name')}
        value={name}
        onChangeText={setName}
        autoComplete="name"
        maxLength={120}
        error={tried && errors.name ? t('contract.required') : undefined}
      />
      <TextField
        label={t('contract.email')}
        hint={t('contract.emailHint')}
        value={email}
        onChangeText={setEmail}
        autoComplete="email"
        keyboardType="email-address"
        autoCapitalize="none"
        maxLength={254}
        error={tried && errors.email ? t('contract.emailInvalid') : undefined}
      />
      {kind === 'cancel' ? (
        <Disclosure title={t('contract.reasonOpen')}>
          <TextField
            label={t('contract.reason')}
            hint={t('contract.reasonHint')}
            value={reason}
            onChangeText={setReason}
            multiline
            limit={1000}
            maxLength={1000}
          />
        </Disclosure>
      ) : null}
    </Screen>
  );

  function outcome(r: Receipt): string {
    if (r.manual) return t(`contract.${kind}.manual`);
    if (kind === 'withdraw')
      return r.refundCents
        ? t('contract.withdraw.refund', { price: formatPrice(r.refundCents, i18n.language) })
        : t('contract.withdraw.noRefund');
    return r.endsAt ? t('contract.cancel.ends', { date: day(r.endsAt) }) : t('contract.cancel.manual');
  }

  function receiptLines(r: Receipt): [string, string][] {
    return [
      [t('contract.contract'), contract ? `${what} (${contract.id})` : what],
      [t('contract.name'), name.trim()],
      [t('contract.email'), email.trim()],
      [
        t('contract.receivedAt'),
        new Date(r.receivedAt).toLocaleString(i18n.language, { dateStyle: 'long', timeStyle: 'medium' }),
      ],
      [t('contract.number'), r.id],
    ];
  }
}

function saveText(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'clippilot.txt';
  a.click();
  URL.revokeObjectURL(url);
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { flex: 1 },
  group: { gap: 8 },
});
