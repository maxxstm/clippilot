import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

export default function AppLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="profile"
        options={{
          title: t('profile.title'),
          headerBackTitle: t('common.back'),
        }}
      />
      <Stack.Screen name="niche/[section]" options={{ headerBackTitle: t('common.back') }} />
      <Stack.Screen name="connections" options={{ title: t('menu.connections'), headerBackTitle: t('common.back') }} />
      <Stack.Screen name="brand-new" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="setup" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="project/[id]" options={{ title: t('editor.title'), headerBackTitle: t('common.back') }} />
      <Stack.Screen name="post/[id]" options={{ title: t('tabs.publish'), headerBackTitle: t('common.back') }} />
    </Stack>
  );
}
