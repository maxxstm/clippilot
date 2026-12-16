import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TABS: {
  name: string;
  key: 'today' | 'editor' | 'publish' | 'settings';
  icon: IconName;
}[] = [
  { name: 'index', key: 'today', icon: 'bulb-outline' },
  { name: 'editor', key: 'editor', icon: 'film-outline' },
  { name: 'publish', key: 'publish', icon: 'paper-plane-outline' },
  { name: 'settings', key: 'settings', icon: 'settings-outline' },
];

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(`tabs.${tab.key}`),
            headerShown: tab.name !== 'index',
            tabBarAccessibilityLabel: t(`tabs.${tab.key}`),
            tabBarIcon: ({ color, size }) => (
              <Ionicons name={tab.icon} color={typeof color === 'string' ? color : colors.textMuted} size={size} />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
