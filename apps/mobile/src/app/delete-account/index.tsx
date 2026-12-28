import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button, IconButton } from '@/components/Button';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { Screen } from '@/components/Screen';
import { LoadingState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { useDeleteAccount } from '@/features/account/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { emailSchema, mapAuthError, otpSchema, sendMagicLink, verifyEmailCode } from '@/features/auth/authApi';
import { DemoGate } from '@/features/demo/DemoGate';
import { FunctionError } from '@/lib/functions';

/**
 * Konto und Daten löschen (D-087). Apple und Google verlangen das in der App; Google zusätzlich eine Web-Adresse,
 * die ohne installierte App funktioniert. Deshalb geht die Seite auch ohne Anmeldung.
 */
export default function DeleteAccountScreen() {
  const { t } = useTranslation();
  return (
    <DemoGate body={t('account.demo')}>
      <DeleteAccount />
    </DemoGate>
  );
}

const ITEMS = ['profile', 'content', 'connections', 'purchases'] as const;

function DeleteAccount() {
  const { t } = useTranslation();
  const { session, isLoading } = useAuth();
  const remove = useDeleteAccount();
  const [asking, setAsking] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const head = (title: string) => (
    <View style={styles.head}>
      <AppText variant="title" style={styles.title}>
        {title}
      </AppText>
      <IconButton icon="close" label={t('common.close')} onPress={close} />
    </View>
  );

  if (remove.isSuccess)
    return (
      <Screen footer={<Button label={t('common.done')} onPress={() => router.replace('/')} />}>
        {head(t('account.doneTitle'))}
        <Notice tone="success" text={t('account.doneBody')} />
      </Screen>
    );
  if (isLoading) return <LoadingState />;
  if (!session)
    return (
      <Screen>
        {head(t('account.delete'))}
        <AppText variant="muted">{t('account.signInFirst')}</AppText>
        <SignIn />
      </Screen>
    );

  const code = remove.error instanceof FunctionError ? remove.error.code : null;
  return (
    <Screen
      footer={
        <>
          {remove.isError ? (
            <Notice
              tone="danger"
              text={
                code === 'admin_account'
                  ? t('account.errorAdmin')
                  : code === 'subscription_active'
                    ? t('account.errorSubscription')
                    : t('common.errorGeneric')
              }
            />
          ) : null}
          <Button
            variant="danger"
            icon="trash-outline"
            label={t('account.confirm')}
            loading={remove.isPending}
            onPress={() => setAsking(true)}
            testID="delete-account"
          />
        </>
      }
    >
      {head(t('account.delete'))}
      <AppText variant="muted">{t('account.intro', { email: session.user.email ?? '' })}</AppText>
      <List>
        {ITEMS.map((item) => (
          <ListRow key={item} title={t(`account.items.${item}.title`)} subtitle={t(`account.items.${item}.body`)} />
        ))}
      </List>
      <ConfirmDialog
        visible={asking}
        title={t('account.askTitle')}
        body={t('account.askBody')}
        confirmLabel={t('account.askConfirm')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          remove.mutate();
        }}
      />
    </Screen>
  );
}

/** Anmelden nur zum Löschen: legt nie ein neues Konto an. */
function SignIn() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState<string>();
  const send = useMutation({ mutationFn: (to: string) => sendMagicLink(to, false) });
  const verify = useMutation({ mutationFn: (token: string) => verifyEmailCode(send.variables ?? '', token) });
  const error = verify.error ?? send.error;

  const onSend = () => {
    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) return setInvalid(t('auth.emailInvalid'));
    setInvalid(undefined);
    send.mutate(parsed.data);
  };
  const onVerify = () => {
    const parsed = otpSchema.safeParse(code.trim());
    if (!parsed.success) return setInvalid(t('auth.codeInvalid'));
    setInvalid(undefined);
    verify.mutate(parsed.data);
  };

  return (
    <View style={styles.form}>
      {send.isSuccess ? (
        <>
          <Notice text={t('account.codeSent', { email: send.variables })} />
          <TextField
            label={t('auth.codeLabel')}
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            error={invalid}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={6}
            onSubmitEditing={onVerify}
          />
        </>
      ) : (
        <TextField
          label={t('auth.emailLabel')}
          placeholder={t('auth.emailPlaceholder')}
          value={email}
          onChangeText={setEmail}
          error={invalid}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          onSubmitEditing={onSend}
        />
      )}
      {error ? (
        <Notice tone="danger" text={t(`auth.errors.${mapAuthError(error as { status?: number; code?: string })}`)} />
      ) : null}
      <Button
        label={t(send.isSuccess ? 'auth.verify' : 'account.sendCode')}
        loading={send.isPending || verify.isPending}
        onPress={send.isSuccess ? onVerify : onSend}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
  form: { gap: 16 },
});
