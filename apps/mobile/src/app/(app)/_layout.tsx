import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { useTheme } from '@/theme/useTheme';

export default function AppLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={({ navigation }) => ({
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        contentStyle: { backgroundColor: colors.background },
        // Nach dem Rücksprung von einer Plattform gibt es keinen Verlauf: trotzdem einen Weg zurück in die App anbieten
        ...(navigation.canGoBack()
          ? {}
          : {
              headerLeft: () => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.back')}
                  onPress={() => router.replace('/settings')}
                  hitSlop={12}
                  style={{ paddingHorizontal: 12 }}
                >
                  <Ionicons name="arrow-back" size={24} color={colors.text} />
                </Pressable>
              ),
            }),
      })}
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
      <Stack.Screen
        name="connect/[target]"
        options={{ title: t('connect.header'), headerBackTitle: t('common.back') }}
      />
      <Stack.Screen name="keys" options={{ title: t('connect.moreKeys'), headerBackTitle: t('common.back') }} />
      <Stack.Screen name="brand-new" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="setup" options={{ headerShown: false, presentation: 'modal' }} />
      <Stack.Screen name="project/[id]" options={{ title: t('editor.title'), headerBackTitle: t('common.back') }} />
      <Stack.Screen name="post/[id]" options={{ title: t('tabs.publish'), headerBackTitle: t('common.back') }} />
    </Stack>
  );
}
