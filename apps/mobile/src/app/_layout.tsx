import '@/lib/polyfills';
import '@/i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Intro } from '@/components/Intro';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { AiConsentGate } from '@/features/account/AiConsentGate';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useStart } from '@/features/formats/useStart';
import { Paywall } from '@/features/plans/Paywall';
import { TrialGate } from '@/features/plans/TrialGate';
import { usePaywall } from '@/features/plans/usePaywall';
import { useTrialGate } from '@/features/plans/useTrialGate';
import { useProfile } from '@/features/profile/api';
import { isOnboarded } from '@/features/profile/schema';
import { envResult } from '@/lib/env';
import { STORE_APP } from '@/lib/storeApp';
import { FONT_FILES } from '@/theme/fonts';
import { useTheme } from '@/theme/useTheme';

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
      }),
  );
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  // Ohne Schrift lieber mit Systemschrift starten als gar nicht
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="light" />
          {envResult.ok ? <RootNavigator /> : <MissingConfig />}
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

/**
 * Routen-Schutz per Stack.Protected:
 * - erstes Öffnen ohne Session → Auswahl der Vorlage (D-073)
 * - ohne Session → Login
 * - mit Session, Onboarding offen → Onboarding
 * - sonst → App (Tabs), beim Öffnen einmal am Tag davor die Abos (D-079)
 */
function RootNavigator() {
  const { session, isLoading } = useAuth();
  const profile = useProfile();
  const { colors } = useTheme();
  const { start, isPending: startPending, save } = useStart();
  const pathname = usePathname();
  // Nur beim normalen Öffnen der App, nicht bei Login-Links, Erinnerungen oder Neuladen einer Unterseite
  const [opened] = useState(() => ['/', '/login', '/welcome'].includes(pathname));
  const [intro, setIntro] = useState(opened);

  const onboarded = isOnboarded(profile.data);
  // Die Auswahl gilt nur bis zum fertigen Setup
  const used = Boolean(session) && onboarded && (!start.seen || start.format !== null);
  useEffect(() => {
    if (!startPending && used) save({ seen: true, format: null });
  });

  // In der Store-Ausgabe gibt es keine Abo-Seite (D-087)
  const paywall = usePaywall(opened && !STORE_APP);

  const gate = useTrialGate(pathname);

  if (startPending) return null;
  const loading = isLoading || (Boolean(session) && profile.isPending) || paywall.isPending || gate.isPending;
  const needsAiConsent = Platform.OS !== 'web' && Boolean(session) && !session?.user.user_metadata?.ai_consent_at;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {needsAiConsent && !loading ? (
        <AiConsentGate />
      ) : gate.visible && !loading ? (
        <TrialGate trial={gate.trial} />
      ) : paywall.visible && !loading ? (
        <Paywall onClose={paywall.close} />
      ) : (
        <Routes loading={loading} onboarded={onboarded} seen={start.seen} />
      )}
      {intro ? <Intro duration={session ? 1500 : 2600} ready={!loading} onDone={() => setIntro(false)} /> : null}
    </View>
  );
}

function Routes({ loading, onboarded, seen }: { loading: boolean; onboarded: boolean; seen: boolean }) {
  const { session } = useAuth();
  const profile = useProfile();
  const { colors } = useTheme();

  if (loading) return <LoadingState />;
  if (session && profile.isError) return <ErrorState onRetry={() => void profile.refetch()} />;

  const signedIn = Boolean(session);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={!signedIn && !seen}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn && seen}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
      {/*
        Kündigen und Widerrufen müssen auch ohne Anmeldung erreichbar sein (D-084).
        Als „contract/index“, weil Expo Router nach dem Anmelden sonst hier landet: Fällt die offene Seite weg, nimmt er
        die erlaubte Route mit dem kürzesten Namen. Freie Routen brauchen deshalb einen längeren Namen als „onboarding“.
      */}
      <Stack.Screen name="contract/index" />
      {/* Konto löschen geht auch ohne Anmeldung, das verlangt Google Play (D-087) */}
      <Stack.Screen name="delete-account/index" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

function MissingConfig() {
  const { t } = useTranslation();
  return (
    <Screen>
      <AppText variant="title">{t('config.missingTitle')}</AppText>
      <AppText>{t('config.missingBody')}</AppText>
    </Screen>
  );
}
