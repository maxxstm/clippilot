import { router, useLocalSearchParams, type Href } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Appear } from '@/components/Appear';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Icon } from '@/components/Icon';
import { Notice } from '@/components/Notice';
import { PageHead } from '@/components/PageHead';
import { StepProgress } from '@/components/Progress';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState, StateIcon } from '@/components/StateViews';
import { StepNumber } from '@/components/StepNumber';
import { errorCode, useConnectionState, useStartConnect, useVerifyAndSaveKeys } from '@/features/connect/api';
import { loadPlace, savePlace } from '@/features/connect/progress';
import {
  connectSteps,
  ERROR_LINKS,
  GUIDES,
  isConnectTarget,
  LINKS,
  metaSecretUrl,
  parseMetaLoginUrl,
  POST_PLATFORMS,
  toConnectError,
  type ConnectErrorCode,
  type ConnectStep,
  type ConnectTarget,
  type CopyKey,
  type GuideItem,
  type GuideStepName,
  type KeyStepName,
  type PostPlatform,
  isService,
  isServiceStep,
  SERVICE_NAMES,
  type ServiceStep,
} from '@/features/connect/steps';
import { CopyValue, Instructions, KeyField, LinkButton } from '@/features/connect/ui';
import { platformIcon } from '@/features/platformIcons';
import { webAppUrl } from '@/lib/basePath';
import { envResult } from '@/lib/env';
import { layout } from '@/theme/tokens';

type State = ReturnType<typeof useConnectionState>;

const redirectUri = envResult.ok ? `${envResult.env.supabaseUrl}/functions/v1/social-connect` : '';
const copyValue = (key: CopyKey) =>
  ({
    redirect: redirectUri,
    site: webAppUrl('/'),
    terms: webAppUrl('/nutzung.html'),
    privacy: webAppUrl('/datenschutz.html'),
  })[key];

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
  if (isService(target) && !state.isAdmin) return <Problem target={target} code="not_admin" onRetry={toOverview} />;
  return <Wizard key={target} target={target} state={state} />;
}

/** Rahmen eines Schritts: Fortschritt oben, Inhalt, feste Aktion unten. Zurück geht einen Schritt, nicht aus dem Ablauf. */
type Frame = { index: number; total: number; onBack?: () => void };

function StepScreen({ frame, action, children }: { frame: Frame; action: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Screen
      kind="stack"
      footer={
        <>
          {action}
          {frame.onBack ? <Button variant="ghost" label={t('common.back')} onPress={frame.onBack} /> : null}
        </>
      }
    >
      <StepProgress index={frame.index} total={frame.total} />
      {children}
    </Screen>
  );
}

function Wizard({ target, state }: { target: ConnectTarget; state: State }) {
  // Beim Öffnen festhalten: gespeicherte Schlüssel sollen die Schrittzahl nicht mittendrin ändern
  const [steps] = useState(() => connectSteps(target, state.isAdmin, state.has));
  const [place, setPlace] = useState(() => {
    const saved = loadPlace(target);
    return saved && steps.includes(saved.step) ? saved : { step: steps[0] as ConnectStep, item: 0 };
  });
  useEffect(() => savePlace(target, place), [target, place]);
  const index = steps.indexOf(place.step);
  const setIndex = (i: number) => setPlace({ step: steps[i] as ConnectStep, item: 0 });
  const [problem, setProblem] = useState<ConnectErrorCode | null>(null);
  const { step } = place;

  if (problem) return <Problem target={target} code={problem} onRetry={() => setProblem(null)} />;
  const next = () => {
    if (index < steps.length - 1) return setIndex(index + 1);
    savePlace(target, null);
    // Nach Apify gleich die erste Suche zeigen
    if (target === 'apify') return router.replace('/trends' as Href);
    toOverview();
  };
  const frame: Frame = { index, total: steps.length, onBack: index > 0 ? () => setIndex(index - 1) : undefined };
  if (step === 'login') return <Login frame={frame} platform={target as PostPlatform} onProblem={setProblem} />;
  if (step === 'accountType') return <AccountType frame={frame} onNext={next} />;
  if (isGuide(step))
    return (
      <Guide
        key={step}
        frame={frame}
        step={step}
        first={steps.find(isGuide) === step}
        current={Math.min(place.item, GUIDES[step].length - 1)}
        onSelect={(item) => setPlace({ step, item })}
        onNext={next}
      />
    );
  if (step === 'metaKeys') return <MetaKeys frame={frame} onNext={next} />;
  return <Keys key={step} frame={frame} step={step} onNext={next} />;
}

const isGuide = (step: ConnectStep): step is GuideStepName => step in GUIDES;

/** Anleitung für eine Seite außerhalb der App: Link öffnen, Wert kopieren, zurückkommen. */
function Guide({
  frame,
  step,
  first,
  current,
  onSelect,
  onNext,
}: {
  frame: Frame;
  step: GuideStepName;
  /** Erste Anleitung der Plattform: Hinweis, dass es am Computer bequemer geht */
  first: boolean;
  current: number;
  onSelect: (item: number) => void;
  onNext: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { width } = useWindowDimensions();
  const text = (key: string) => t(`connect.guides.${step}.${key}` as 'connect.guides.metaApp.title');
  const guide: readonly GuideItem[] = GUIDES[step];
  const last = current === guide.length - 1;
  return (
    <StepScreen
      frame={{ ...frame, onBack: current > 0 ? () => onSelect(current - 1) : frame.onBack }}
      action={
        <Button
          label={t(last ? 'connect.doneNext' : 'connect.nextHint')}
          onPress={() => (last ? onNext() : onSelect(current + 1))}
        />
      }
    >
      <PageHead title={text('title')} body={text('body')} />
      <Instructions
        current={current}
        onSelect={onSelect}
        items={guide.map((item, i) => ({
          title: text(`s${i + 1}`),
          body: text(`s${i + 1}Body`),
          content: item.copy ? (
            <>
              {item.copy.map((key) => (
                <CopyValue key={key} label={t(`connect.copy.${key}`)} value={copyValue(key)} />
              ))}
              {item.appIcon ? (
                <LinkButton label={t('connect.openIcon')} url={webAppUrl('/icons/icon-1024.png')} />
              ) : null}
            </>
          ) : item.link ? (
            <LinkButton
              label={t('connect.openPage')}
              url={LINKS[item.link]}
              help={item.link.startsWith('meta') ? t('connect.linkHelp') : undefined}
            />
          ) : null,
        }))}
      />
      {first && current === 0 && width < layout.wide ? (
        <Notice icon="laptop-outline" text={t('connect.desktopHint')} />
      ) : null}
      {last && i18n.exists(`connect.guides.${step}.note`) ? <Notice text={text('note')} /> : null}
    </StepScreen>
  );
}

/** Bei Meta reicht die „Login URL“: Sie enthält App-ID und Konfiguration, dazu kommt nur noch der Geheimcode. */
function MetaKeys({ frame, onNext }: { frame: Frame; onNext: () => void }) {
  const { t } = useTranslation();
  const save = useVerifyAndSaveKeys();
  const [loginUrl, setLoginUrl] = useState('');
  const [secret, setSecret] = useState('');
  const login = parseMetaLoginUrl(loginUrl);
  const wrongRedirect = !!login?.redirectUri && login.redirectUri !== redirectUri;
  const urlError = !loginUrl
    ? undefined
    : !login
      ? t('connect.metaKeys.urlInvalid')
      : wrongRedirect
        ? t('connect.metaKeys.urlRedirect')
        : undefined;
  return (
    <StepScreen
      frame={frame}
      action={
        <Button
          label={t('connect.checkNext')}
          onPress={() =>
            login &&
            save.mutate({ step: 'metaKeys', id: login.appId, secret, config: login.configId }, { onSuccess: onNext })
          }
          loading={save.isPending}
          disabled={!login || wrongRedirect || !secret}
        />
      }
    >
      <PageHead title={t('connect.metaKeys.title')} body={t('connect.metaKeys.body')} />
      <Card>
        <KeyField
          label={t('connect.metaKeys.id')}
          value={loginUrl}
          onChange={setLoginUrl}
          error={urlError}
          secret={false}
        />
        {login && !wrongRedirect ? (
          <Appear style={styles.list}>
            <AppText variant="muted">{t('connect.metaKeys.secretHow')}</AppText>
            <LinkButton
              label={t('connect.metaKeys.secretOpen')}
              url={metaSecretUrl(login.appId)}
              help={t('connect.linkHelp')}
            />
          </Appear>
        ) : null}
        <KeyField
          label={t('connect.metaKeys.secret')}
          value={secret}
          onChange={(v) => {
            save.reset();
            setSecret(v);
          }}
          error={save.isError ? t(`connect.errors.${errorCode(save.error)}`) : undefined}
        />
      </Card>
      <Notice icon="lock-closed-outline" text={t('connect.keyNote')} />
    </StepScreen>
  );
}

function Keys({
  frame,
  step,
  onNext,
}: {
  frame: Frame;
  step: Exclude<KeyStepName, 'metaKeys'> | ServiceStep;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const save = useVerifyAndSaveKeys();
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [current, setCurrent] = useState(0);
  const service = isServiceStep(step) ? step : null;
  const error = save.isError ? t(`connect.errors.${errorCode(save.error)}`) : undefined;
  const change = (set: (v: string) => void) => (v: string) => {
    save.reset();
    set(v);
  };
  const waiting = service && current < 2;
  return (
    <StepScreen
      frame={frame}
      action={
        waiting ? (
          <Button label={t('connect.nextHint')} onPress={() => setCurrent(current + 1)} />
        ) : (
          <Button
            label={t(service ? 'connect.checkSave' : 'connect.checkNext')}
            onPress={() => save.mutate({ step, id, secret }, { onSuccess: onNext })}
            loading={save.isPending}
            disabled={!id || (!service && !secret)}
          />
        )
      }
    >
      <PageHead title={t(`connect.${step}.title`)} body={t(`connect.${step}.body`)} />
      {service ? (
        <Instructions
          current={current}
          onSelect={setCurrent}
          items={[
            {
              title: t(`connect.${service}.s1`),
              body: t(`connect.${service}.s1Body`),
              content: (
                <LinkButton
                  label={t(`connect.${service}.open`)}
                  url={service === 'apifyKey' ? LINKS.apifySignup : LINKS.gemini}
                />
              ),
            },
            {
              title: t(`connect.${service}.s2`),
              body: t(`connect.${service}.s2Body`),
              content:
                service === 'apifyKey' ? (
                  <LinkButton label={t('connect.apifyKey.openToken')} url={LINKS.apify} />
                ) : undefined,
            },
            {
              title: t('connect.pasteHere'),
              body: t('connect.pasteBody'),
              content: <KeyField label={t('connect.keyLabel')} value={id} onChange={change(setId)} error={error} />,
            },
          ]}
        />
      ) : (
        <Card>
          <KeyField
            label={t(`connect.${step as Exclude<typeof step, ServiceStep>}.id`)}
            value={id}
            onChange={change(setId)}
            secret={false}
          />
          <KeyField
            label={t(`connect.${step as Exclude<typeof step, ServiceStep>}.secret`)}
            value={secret}
            onChange={change(setSecret)}
            error={error}
          />
        </Card>
      )}
      <Notice
        icon={service ? undefined : 'lock-closed-outline'}
        text={service ? t(`connect.${service}.note`) : t('connect.keyNote')}
      />
    </StepScreen>
  );
}

const ACCOUNT_TYPES = [
  ['pro', 'star-outline'],
  ['personal', 'person-outline'],
  ['unsure', 'help-circle-outline'],
] as const;

function AccountType({ frame, onNext }: { frame: Frame; onNext: () => void }) {
  const { t } = useTranslation();
  const [type, setType] = useState<(typeof ACCOUNT_TYPES)[number][0] | null>(null);
  const help = type === 'personal' || type === 'unsure' ? type : null;
  return (
    <StepScreen
      frame={frame}
      action={<Button label={t(help ? 'connect.doneNext' : 'common.next')} onPress={onNext} disabled={!type} />}
    >
      <PageHead title={t('connect.accountType.title')} body={t('connect.accountType.body')} />
      <View style={styles.list} accessibilityRole="radiogroup" accessibilityLabel={t('connect.accountType.title')}>
        {ACCOUNT_TYPES.map(([key, icon]) => (
          <ChoiceRow
            key={key}
            icon={icon}
            title={t(`connect.accountType.${key}`)}
            subtitle={t(`connect.accountType.${key}Hint`)}
            selected={type === key}
            onPress={() => setType(key)}
          />
        ))}
      </View>
      {help ? (
        <Appear key={help}>
          <Card>
            <AppText variant="label">{t(`connect.accountType.${help}How`)}</AppText>
            {[t('connect.accountType.s1'), t('connect.accountType.s2'), t(`connect.accountType.${help}S3`)].map(
              (text, i) => (
                <View key={text} style={styles.line}>
                  <StepNumber n={i + 1} />
                  <AppText style={styles.lineText}>{text}</AppText>
                </View>
              ),
            )}
          </Card>
        </Appear>
      ) : null}
    </StepScreen>
  );
}

const PROMISES = [
  ['post', 'checkmark-circle', 'success'],
  ['name', 'checkmark-circle', 'success'],
  ['password', 'eye-off-outline', 'textMuted'],
] as const;

function Login({
  frame,
  platform,
  onProblem,
}: {
  frame: Frame;
  platform: PostPlatform;
  onProblem: (code: ConnectErrorCode) => void;
}) {
  const { t } = useTranslation();
  const start = useStartConnect();
  const [leaving, setLeaving] = useState(false);
  const [copying, setCopying] = useState<'busy' | 'done' | null>(null);
  const name = t(`platforms.${platform}`);
  return (
    <StepScreen
      frame={frame}
      action={
        <>
          {/* Nach dem Start verlässt der Browser die App; der Knopf bleibt so lange im Ladezustand */}
          <Button
            icon={platformIcon(platform)}
            label={t('connect.login.go', { platform: name })}
            onPress={() =>
              start.mutate(platform, {
                onSuccess: (url) => {
                  setLeaving(true);
                  window.location.assign(url);
                },
                onError: (err) => onProblem(errorCode(err)),
              })
            }
            loading={leaving || (start.isPending && !copying)}
            disabled={Platform.OS !== 'web'}
          />
          {platform === 'instagram' ? (
            <Button
              variant="ghost"
              icon={copying === 'done' ? 'checkmark' : 'copy-outline'}
              label={t(copying === 'done' ? 'connect.login.linkCopied' : 'connect.login.copyLink')}
              disabled={leaving || copying === 'busy'}
              onPress={() => {
                setCopying('busy');
                start.mutate(platform, {
                  onSuccess: (url) =>
                    void Clipboard.setStringAsync(url).then(
                      () => setCopying('done'),
                      () => setCopying(null),
                    ),
                  onError: (err) => onProblem(errorCode(err)),
                });
              }}
            />
          ) : null}
          {frame.onBack ? null : <Button variant="ghost" label={t('connect.later')} onPress={toOverview} />}
        </>
      }
    >
      <View style={styles.center}>
        <StateIcon name={platformIcon(platform)} />
        <PageHead center title={t('connect.login.title', { platform: name })} body={t('connect.login.body')} />
      </View>
      <Card>
        {PROMISES.map(([key, icon, tone]) => (
          <View key={key} style={styles.line}>
            <Icon name={icon} tone={tone} />
            <AppText style={styles.flex}>{t(`connect.login.${key}`)}</AppText>
          </View>
        ))}
      </Card>
      <Notice text={t(`connect.login.${platform}Note`)} />
    </StepScreen>
  );
}

function Success({ target, state }: { target: ConnectTarget; state: State }) {
  const { t } = useTranslation();
  useEffect(() => savePlace(target, null), [target]);
  const isOn = (p: PostPlatform) => state.account(p)?.status === 'connected';
  const count = POST_PLATFORMS.filter(isOn).length;
  const next = POST_PLATFORMS.find((p) => !isOn(p));
  const name = isService(target) ? SERVICE_NAMES[target] : t(`platforms.${target}`);
  const handle = isService(target) ? null : state.account(target)?.display_name;
  return (
    <Screen
      kind="stack"
      footer={
        next ? (
          <>
            <Button
              label={t('connect.continueWith', { platform: t(`platforms.${next}`) })}
              onPress={() => toTarget(next)}
            />
            <Button variant="ghost" label={t('connect.success.enough')} onPress={toOverview} />
          </>
        ) : (
          <Button label={t('connect.success.done')} onPress={() => router.replace('/publish')} />
        )
      }
    >
      <Appear style={styles.middle}>
        <StateIcon name="checkmark" tone="success" />
        <View role="status">
          <PageHead center title={t('connect.success.title', { platform: name })} body={handle ?? undefined} />
        </View>
        <View style={styles.progress}>
          <StepProgress index={count - 1} total={POST_PLATFORMS.length} />
          <AppText variant="caption" center>
            {t('connect.progress', { count, total: POST_PLATFORMS.length })}
          </AppText>
        </View>
      </Appear>
    </Screen>
  );
}

function Problem({ target, code, onRetry }: { target: ConnectTarget; code: ConnectErrorCode; onRetry: () => void }) {
  const { t } = useTranslation();
  const link = ERROR_LINKS[code];
  // Hier hilft ein zweiter Versuch nicht
  const final = code === 'not_admin';
  return (
    <Screen
      kind="stack"
      footer={
        <>
          {final ? null : <Button icon="refresh" label={t('common.retry')} onPress={onRetry} />}
          <Button variant={final ? 'primary' : 'ghost'} label={t('connect.problem.overview')} onPress={toOverview} />
        </>
      }
    >
      <View style={styles.middle}>
        <StateIcon name="alert" tone="danger" />
        <View role="alert">
          <PageHead
            center
            title={t(final ? 'connect.problem.titleFinal' : 'connect.problem.title', {
              platform: isService(target) ? SERVICE_NAMES[target] : t(`platforms.${target}`),
            })}
            body={t(`connect.errors.${code}`)}
          />
        </View>
        {link ? <LinkButton label={t(`connect.links.${link as 'googleApi'}`)} url={LINKS[link]} /> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: 10 },
  center: { alignItems: 'center', gap: 22, paddingTop: 16 },
  middle: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 24 },
  progress: { width: 200, gap: 10 },
  line: { flexDirection: 'row', gap: 12 },
  lineText: { flex: 1, paddingTop: 3 },
});
