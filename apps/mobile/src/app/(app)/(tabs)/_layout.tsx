import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TABS: {
  name: string;
  key: 'today' | 'editor' | 'publish' | 'settings';
  icon: IconName;
  active: IconName;
}[] = [
  { name: 'index', key: 'today', icon: 'bulb-outline', active: 'bulb' },
  { name: 'editor', key: 'editor', icon: 'film-outline', active: 'film' },
  { name: 'publish', key: 'publish', icon: 'paper-plane-outline', active: 'paper-plane' },
  { name: 'settings', key: 'settings', icon: 'person-circle-outline', active: 'person-circle' },
];

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        // Jede Tab-Seite zeigt ihren eigenen großen Titel (ScreenHeader)
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 68,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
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
            tabBarAccessibilityLabel: t(`tabs.${tab.key}`),
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons
                name={focused ? tab.active : tab.icon}
                color={typeof color === 'string' ? color : colors.textMuted}
                size={size}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
