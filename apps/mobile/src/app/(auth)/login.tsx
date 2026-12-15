import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { emailSchema, mapAuthError, otpSchema, sendMagicLink, verifyEmailCode } from '@/features/auth/authApi';

export default function LoginScreen() {
  const { t } = useTranslation();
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

  return (
    <Screen>
      <View style={{ gap: 8, marginTop: 32 }}>
        <AppText variant="title">{t('auth.title')}</AppText>
        <AppText variant="muted">{t('auth.subtitle')}</AppText>
      </View>

      {!sentTo ? (
        <View style={{ gap: 16 }}>
          <TextField
            testID="login-email"
            label={t('auth.emailLabel')}
            placeholder={t('auth.emailPlaceholder')}
            value={email}
            onChangeText={setEmail}
            error={fieldError}
            keyboardType="email-address"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            onSubmitEditing={onSend}
          />
          <Button
            testID="login-send"
            label={send.isPending ? t('auth.sending') : t('auth.sendLink')}
            onPress={onSend}
            loading={send.isPending}
          />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <AppText variant="heading">{t('auth.linkSentTitle')}</AppText>
          <AppText>{t('auth.linkSentBody', { email: sentTo })}</AppText>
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
              send.reset();
              verify.reset();
            }}
          />
        </View>
      )}

      {apiErrorText ? (
        <AppText variant="error" role="alert" accessibilityLiveRegion="polite">
          {apiErrorText}
        </AppText>
      ) : null}
    </Screen>
  );
}
