import '@/i18n';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppText } from '@/components/AppText';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { useProfile } from '@/features/profile/api';
import { isOnboarded } from '@/features/profile/schema';
import { envResult } from '@/lib/env';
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
 * - ohne Session → Login
 * - mit Session, Onboarding offen → Onboarding
 * - sonst → App (Tabs)
 */
function RootNavigator() {
  const { session, isLoading } = useAuth();
  const profile = useProfile();
  const { colors } = useTheme();

  if (isLoading || (session && profile.isPending)) return <LoadingState />;
  if (session && profile.isError) return <ErrorState onRetry={() => void profile.refetch()} />;

  const signedIn = Boolean(session);
  const onboarded = isOnboarded(profile.data);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && onboarded}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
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
