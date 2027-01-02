import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppHeader } from '@/components/AppHeader';
import { useTheme } from '@/theme/useTheme';

export default function AppLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        header: (props) => <AppHeader {...props} />,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ title: t('menu.edit') }} />
      <Stack.Screen name="connections" options={{ title: t('menu.connections') }} />
      <Stack.Screen name="connect/[target]" options={{ title: t('connect.header') }} />
      <Stack.Screen name="reminders" options={{ title: t('reminders.title') }} />
      <Stack.Screen name="keys" options={{ title: t('connect.moreKeys') }} />
      <Stack.Screen name="trends/index" options={{ title: t('trends.title') }} />
      <Stack.Screen name="trends/topic/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="trends/[id]" options={{ title: t('trends.reel') }} />
      <Stack.Screen name="earn/index" options={{ title: t('earn.title') }} />
      <Stack.Screen name="earn/program/[id]" options={{ title: t('earn.title') }} />
      <Stack.Screen name="earn/form" options={{ title: t('earn.form.title') }} />
      <Stack.Screen name="earn/campaign/[id]" options={{ title: t('earn.title') }} />
      <Stack.Screen name="series/index" options={{ title: t('series.template') }} />
      <Stack.Screen name="series/setup" options={{ title: t('series.setup') }} />
      <Stack.Screen name="series/topics" options={{ title: t('series.topics') }} />
      <Stack.Screen name="episode/[id]" options={{ title: t('series.episode') }} />
      <Stack.Screen name="brand-new" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="plans" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="subscription" options={{ title: t('billing.title') }} />
      <Stack.Screen name="setup" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="project/[id]" options={{ title: t('tabs.editor') }} />
      <Stack.Screen name="post/[id]" options={{ title: t('publish.title') }} />
      <Stack.Screen name="insight/[id]" options={{ title: t('tabs.insights') }} />
      <Stack.Screen name="publish" options={{ headerShown: false }} />
    </Stack>
  );
}
