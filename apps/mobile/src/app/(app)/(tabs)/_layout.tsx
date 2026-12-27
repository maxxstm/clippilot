import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions } from 'react-native';

import { TabBar } from '@/components/TabBar';
import { layout } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

const TABS = [
  { name: 'index', key: 'today' },
  { name: 'plan', key: 'plan' },
  { name: 'editor', key: 'editor' },
  { name: 'insights', key: 'insights' },
  { name: 'settings', key: 'settings' },
] as const;

const ICONS = {
  index: { icon: 'sunny-outline', active: 'sunny' },
  plan: { icon: 'calendar-outline', active: 'calendar' },
  editor: { icon: 'film-outline', active: 'film' },
  insights: { icon: 'stats-chart-outline', active: 'stats-chart' },
  settings: { icon: 'person-outline', active: 'person' },
} as const;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} icons={ICONS} />}
      screenOptions={{
        // Jede Tab-Seite zeigt ihren eigenen großen Titel (ScreenHeader)
        headerShown: false,
        tabBarPosition: width >= layout.wide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: t(`tabs.${tab.key}`) }} />
      ))}
    </Tabs>
  );
}
