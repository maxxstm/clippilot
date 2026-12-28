import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { LightCards } from '@/components/LightCards';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { StateIcon } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { emailSchema, mapAuthError, otpSchema, sendMagicLink, verifyEmailCode } from '@/features/auth/authApi';
import { useStart } from '@/features/formats/useStart';
import { LegalLinks } from '@/features/plans/LegalLinks';
import { lightFor } from '@/theme/colors';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { start, save } = useStart();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string>();

  const send = useMutation({
    mutationFn: sendMagicLink,
    onSuccess: (_d, sent) => setSentTo(sent),
  });
  const verify = useMutation({
    mutationFn: ({ e, c }: { e: string; c: string }) => verifyEmailCode(e, c),
  });

  const onSend = () => {
    const parsed = emailSchema.safeParse(email.trim().toLowerCase());
    if (!parsed.success) return setFieldError(t('auth.emailInvalid'));
    setFieldError(undefined);
    send.mutate(parsed.data);
  };

  const onVerify = () => {
    if (!sentTo) return;
    const parsed = otpSchema.safeParse(code.trim());
    if (!parsed.success) return setFieldError(t('auth.codeInvalid'));
    setFieldError(undefined);
    verify.mutate({ e: sentTo, c: parsed.data });
  };

  const apiError = send.error ?? verify.error;
  const apiErrorText = apiError
    ? t(`auth.errors.${mapAuthError(apiError as { status?: number; code?: string })}`)
    : null;

  const error = apiErrorText ? <Notice tone="danger" text={apiErrorText} /> : null;

  if (sentTo) {
    return (
      <Screen glow={lightFor(1).scene[0]}>
        <Appear style={[styles.column, styles.sent]}>
          <StateIcon name="mail-outline" />
          <PageHead center title={t('auth.linkSentTitle')} body={t('auth.linkSentBody', { email: sentTo })} />
          <View style={styles.form}>
            <TextField
              label={t('auth.codeLabel')}
              placeholder={t('auth.codePlaceholder')}
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
              error={fieldError}
              hint={t('auth.codeHint')}
              keyboardType="number-pad"
              inputMode="numeric"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              onSubmitEditing={onVerify}
            />
            {error}
            <Button
              label={verify.isPending ? t('auth.verifying') : t('auth.verify')}
              onPress={onVerify}
              loading={verify.isPending}
            />
            <Button
              variant="ghost"
              label={t('auth.useOtherEmail')}
              onPress={() => {
                setSentTo(null);
                setCode('');
                setFieldError(undefined);
                send.reset();
                verify.reset();
              }}
            />
          </View>
        </Appear>
      </Screen>
    );
  }

  return (
    <Screen glow={lightFor(1).scene[0]}>
      <View style={styles.column}>
        <Logo />
        <Appear style={styles.hero}>
          <LightCards />
        </Appear>
        <View style={styles.text}>
          <AppText variant="display">{t('auth.title')}</AppText>
          <AppText tone="textMuted">{t('auth.subtitle')}</AppText>
        </View>
        <View style={styles.form}>
          <TextField
            testID="login-email"
            label={t('auth.emailLabel')}
            placeholder={t('auth.emailPlaceholder')}
            value={email}
            onChangeText={setEmail}
            error={fieldError}
            hint={t('auth.emailHint')}
            keyboardType="email-address"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            onSubmitEditing={onSend}
          />
          {error}
          <Button
            testID="login-send"
            label={send.isPending ? t('auth.sending') : t('auth.sendLink')}
            onPress={onSend}
            loading={send.isPending}
          />
          {start.format ? (
            <Button
              variant="ghost"
              label={t('formats.change', { name: t(`formats.${start.format}.name`) })}
              onPress={() => save({ ...start, seen: false })}
            />
          ) : null}
        </View>
        <LegalLinks />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: 440, alignSelf: 'center', flexGrow: 1, gap: 28 },
  hero: { paddingVertical: 12 },
  text: { gap: 10 },
  form: { gap: 16, alignSelf: 'stretch' },
  sent: { alignItems: 'center', justifyContent: 'center' },
});
