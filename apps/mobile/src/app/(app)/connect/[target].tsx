import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { errorCode, useConnectionState, useStartConnect, useVerifyAndSaveKeys } from '@/features/connect/api';
import {
  connectSteps,
  ERROR_LINKS,
  GUIDES,
  isConnectTarget,
  LINKS,
  POST_PLATFORMS,
  toConnectError,
  type ConnectErrorCode,
  type ConnectStep,
  type ConnectTarget,
  type GuideStepName,
  type KeyStepName,
  type PostPlatform,
} from '@/features/connect/steps';
import {
  CopyValue,
  GuideStep,
  HeroIcon,
  KeyField,
  LinkButton,
  Notice,
  PLATFORM_ICONS,
  StepBars,
} from '@/features/connect/ui';
import { PickRow } from '@/features/profile/PickList';
import { envResult } from '@/lib/env';

type State = ReturnType<typeof useConnectionState>;

const toOverview = () => router.replace('/connections');
const toTarget = (target: ConnectTarget) => router.replace(`/connect/${target}` as Href);

/** Geführtes Verbinden einer Plattform (D-055): immer nur ein Schritt, am Ende Erfolg oder konkrete Hilfe. */
export default function ConnectScreen() {
  const { t } = useTranslation();
  const { target, result } = useLocalSearchParams<{ target: string; result?: string }>();
  const state = useConnectionState();

  if (!isConnectTarget(target)) return <ErrorState message={t('notFound.title')} />;
  if (state.isPending) return <LoadingState />;
  if (state.isError) return <ErrorState onRetry={() => void state.refetch()} />;
  if (result === 'connected') return <Success target={target} state={state} />;
  if (result) return <Problem target={target} code={toConnectError(result)} onRetry={() => toTarget(target)} />;
  if (target === 'gemini' && !state.isAdmin) return <Problem target={target} code="not_admin" onRetry={toOverview} />;
  return <Wizard key={target} target={target} state={state} />;
}

function Wizard({ target, state }: { target: ConnectTarget; state: State }) {
  const { t } = useTranslation();
  // Beim Öffnen festhalten: gespeicherte Schlüssel sollen die Schrittzahl nicht mittendrin ändern
  const [steps] = useState(() => connectSteps(target, state.isAdmin, state.has));
  const [index, setIndex] = useState(0);
  const [problem, setProblem] = useState<ConnectErrorCode | null>(null);
  const step = steps[index] as ConnectStep;

  if (problem) return <Problem target={target} code={problem} onRetry={() => setProblem(null)} />;
  const next = () => (index < steps.length - 1 ? setIndex(index + 1) : toOverview());
  return (
    <Screen key={step} edges={['left', 'right', 'bottom']}>
      <StepBars index={index} total={steps.length} />
      {step === 'login' ? (
        <Login platform={target as PostPlatform} onProblem={setProblem} />
      ) : step === 'accountType' ? (
        <AccountType onNext={next} />
      ) : isGuide(step) ? (
        <Guide key={step} step={step} onNext={next} />
      ) : (
        <Keys step={step} onNext={next} />
      )}
      {index > 0 ? <Button variant="ghost" label={t('common.back')} onPress={() => setIndex(index - 1)} /> : null}
    </Screen>
  );
}

function Head({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.head}>
      <AppText variant="title">{title}</AppText>
      <AppText variant="muted">{body}</AppText>
    </View>
  );
}

const isGuide = (step: ConnectStep): step is GuideStepName => step in GUIDES;

/** Anleitung für eine Seite außerhalb der App: Link öffnen, Wert kopieren, zurückkommen. */
function Guide({ step, onNext }: { step: GuideStepName; onNext: () => void }) {
  const { t, i18n } = useTranslation();
  const redirect = envResult.ok ? `${envResult.env.supabaseUrl}/functions/v1/social-connect` : '';
  const text = (key: string) => t(`connect.guides.${step}.${key}` as 'connect.guides.metaApp.title');
  const items: readonly { link?: keyof typeof LINKS; copy?: boolean }[] = GUIDES[step];
  return (
    <>
      <Head title={text('title')} body={text('body')} />
      {items.map((item, i) => (
        <GuideStep key={i} n={i + 1} title={text(`s${i + 1}`)} body={text(`s${i + 1}Body`)}>
          {item.copy ? <CopyValue label={t('connect.copyAddress')} value={redirect} /> : null}
          {item.link ? <LinkButton label={t('connect.openPage')} url={LINKS[item.link]} /> : null}
        </GuideStep>
      ))}
      {i18n.exists(`connect.guides.${step}.note`) ? <Notice icon="alert-circle-outline" text={text('note')} /> : null}
      <View style={styles.footer}>
        <Button label={t('connect.doneNext')} onPress={onNext} />
      </View>
    </>
  );
}

function Keys({ step, onNext }: { step: KeyStepName | 'geminiKey'; onNext: () => void }) {
  const { t } = useTranslation();
  const save = useVerifyAndSaveKeys();
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const gemini = step === 'geminiKey';
  const error = save.isError ? t(`connect.errors.${errorCode(save.error)}`) : undefined;
  const change = (set: (v: string) => void) => (v: string) => {
    save.reset();
    set(v);
  };
  return (
    <>
      <Head title={t(`connect.${step}.title`)} body={t(`connect.${step}.body`)} />
      {gemini ? (
        <>
          <GuideStep n={1} title={t('connect.geminiKey.s1')} body={t('connect.geminiKey.s1Body')}>
            <LinkButton label={t('connect.geminiKey.open')} url={LINKS.gemini} />
          </GuideStep>
          <GuideStep n={2} title={t('connect.geminiKey.s2')} body={t('connect.geminiKey.s2Body')} />
          <GuideStep n={3} title={t('connect.pasteHere')} body={t('connect.pasteBody')}>
            <KeyField label={t('connect.keyLabel')} value={id} onChange={change(setId)} error={error} />
          </GuideStep>
        </>
      ) : (
        <>
          <KeyField label={t(`connect.${step}.id`)} value={id} onChange={change(setId)} secret={false} />
          <KeyField label={t(`connect.${step}.secret`)} value={secret} onChange={change(setSecret)} error={error} />
        </>
      )}
      <Notice
        icon={gemini ? 'information-circle-outline' : 'lock-closed-outline'}
        text={t(gemini ? 'connect.geminiKey.note' : 'connect.keyNote')}
      />
      <View style={styles.footer}>
        <Button
          label={t(gemini ? 'connect.checkSave' : 'connect.checkNext')}
          onPress={() => save.mutate({ step, id, secret }, { onSuccess: onNext })}
          loading={save.isPending}
          disabled={!id || (!gemini && !secret)}
        />
      </View>
    </>
  );
}

const ACCOUNT_TYPES = [
  ['pro', 'star-outline'],
  ['personal', 'person-outline'],
  ['unsure', 'help-circle-outline'],
] as const;

function AccountType({ onNext }: { onNext: () => void }) {
  const { t } = useTranslation();
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number][0] | null>(null);
  return (
    <>
      <Head title={t('connect.accountType.title')} body={t('connect.accountType.body')} />
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('connect.accountType.title')}>
        {ACCOUNT_TYPES.map(([key, icon]) => (
          <PickRow
            key={key}
            single
            icon={icon}
            title={t(`connect.accountType.${key}`)}
            subtitle={t(`connect.accountType.${key}Hint`)}
            active={type === key}
            onPress={() => setType(key)}
          />
        ))}
      </View>
      {type === 'personal' || type === 'unsure' ? (
        <View style={styles.list}>
          <AppText variant="label">{t(`connect.accountType.${type}How`)}</AppText>
          <GuideStep n={1} title={t('connect.accountType.s1')} />
          <GuideStep n={2} title={t('connect.accountType.s2')} />
          <GuideStep n={3} title={t(`connect.accountType.${type}S3`)} />
        </View>
      ) : null}
      <View style={styles.footer}>
        <Button label={t(type === 'pro' ? 'common.next' : 'connect.doneNext')} onPress={onNext} disabled={!type} />
      </View>
    </>
  );
}

function Login({ platform, onProblem }: { platform: PostPlatform; onProblem: (code: ConnectErrorCode) => void }) {
  const { t } = useTranslation();
  const start = useStartConnect();
  const name = t(`platforms.${platform}`);
  const onStart = () =>
    start.mutate(platform, {
      onError: (err) => onProblem(errorCode(err)),
    });
  return (
    <>
      <HeroIcon name={PLATFORM_ICONS[platform]} tone="text" />
      <View style={styles.center}>
        <AppText variant="title" style={styles.centerText}>
          {t('connect.login.title', { platform: name })}
        </AppText>
        <AppText variant="muted" style={styles.centerText}>
          {t('connect.login.body')}
        </AppText>
      </View>
      <View style={styles.list}>
        {(['post', 'name', 'password'] as const).map((k) => (
          <AppText key={k}>{`${k === 'password' ? '✕' : '✓'}  ${t(`connect.login.${k}`)}`}</AppText>
        ))}
      </View>
      {platform !== 'instagram' ? (
        <Notice icon="information-circle-outline" text={t(`connect.login.${platform}Note`)} />
      ) : null}
      <View style={styles.footer}>
        {/* Nach dem Start verlässt der Browser die App; der Knopf bleibt so lange im Ladezustand */}
        <Button
          label={t('connect.login.go', { platform: name })}
          onPress={onStart}
          loading={start.isPending || start.isSuccess}
          disabled={Platform.OS !== 'web'}
        />
        <Button variant="ghost" label={t('connect.later')} onPress={toOverview} />
      </View>
    </>
  );
}

function Success({ target, state }: { target: ConnectTarget; state: State }) {
  const { t } = useTranslation();
  const isOn = (p: PostPlatform) => state.account(p)?.status === 'connected';
  const count = POST_PLATFORMS.filter(isOn).length;
  const next = POST_PLATFORMS.find((p) => !isOn(p));
  const name = target === 'gemini' ? 'Gemini' : t(`platforms.${target}`);
  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <HeroIcon name="checkmark-circle" tone="success" />
      <View style={styles.center} role="status">
        <AppText variant="title" style={styles.centerText}>
          {t('connect.success.title', { platform: name })}
        </AppText>
        {target !== 'gemini' ? <AppText variant="muted">{state.account(target)?.display_name}</AppText> : null}
        <AppText variant="muted">{t('connect.progress', { count, total: POST_PLATFORMS.length })}</AppText>
      </View>
      <View style={styles.footer}>
        {next ? (
          <>
            <Button
              label={t('connect.continueWith', { platform: t(`platforms.${next}`) })}
              onPress={() => toTarget(next)}
            />
            <Button variant="ghost" label={t('connect.success.enough')} onPress={toOverview} />
          </>
        ) : (
          <Button label={t('connect.success.done')} onPress={() => router.replace('/publish')} />
        )}
      </View>
    </Screen>
  );
}

function Problem({ target, code, onRetry }: { target: ConnectTarget; code: ConnectErrorCode; onRetry: () => void }) {
  const { t } = useTranslation();
  const link = ERROR_LINKS[code];
  // Hier hilft ein zweiter Versuch nicht
  const final = code === 'not_admin';
  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <HeroIcon name="alert-circle" tone="danger" />
      <View style={styles.center} role="alert">
        <AppText variant="title" style={styles.centerText}>
          {t(final ? 'connect.problem.titleFinal' : 'connect.problem.title', {
            platform: target === 'gemini' ? 'Gemini' : t(`platforms.${target}`),
          })}
        </AppText>
        <AppText variant="muted" style={styles.centerText}>
          {t(`connect.errors.${code}`)}
        </AppText>
      </View>
      {link ? <LinkButton label={t(`connect.links.${link as 'googleApi'}`)} url={LINKS[link]} /> : null}
      <View style={styles.footer}>
        {final ? null : <Button label={t('common.retry')} onPress={onRetry} />}
        <Button variant="ghost" label={t('connect.problem.overview')} onPress={toOverview} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  list: { gap: 10 },
  center: { gap: 8, alignItems: 'center' },
  centerText: { textAlign: 'center' },
  footer: { gap: 8, marginTop: 'auto', paddingBottom: 8 },
});
