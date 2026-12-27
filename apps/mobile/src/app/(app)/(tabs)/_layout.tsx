import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FloatingSpaceProvider } from '@/components/FloatingSpace';
import { DOCK_HEIGHT, dockMargin, TabBar } from '@/components/TabBar';
import { ConnectAlert } from '@/features/connect/ConnectAlert';
import { useSocialAccounts } from '@/features/settings/api';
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

/** Abstand zwischen Hinweis und Navigation */
const GAP = 10;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const accounts = useSocialAccounts();
  // Weggetippt bleibt der Hinweis bis zum nächsten Öffnen der App weg
  const [closed, setClosed] = useState(false);
  const [height, setHeight] = useState(0);
  const alert = !closed && accounts.data?.length === 0;
  const rail = width >= layout.wide;
  return (
    <FloatingSpaceProvider value={alert ? height + GAP : 0}>
      <Tabs
        tabBar={(props) => <TabBar {...props} icons={ICONS} />}
        screenOptions={{
          // Jede Tab-Seite zeigt ihren eigenen großen Titel (ScreenHeader)
          headerShown: false,
          tabBarPosition: rail ? 'left' : 'bottom',
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: t(`tabs.${tab.key}`) }} />
        ))}
      </Tabs>
      {alert ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.alert,
            rail
              ? { left: layout.rail, bottom: insets.bottom + 24 }
              : { bottom: dockMargin(insets.bottom) + DOCK_HEIGHT + GAP },
          ]}
        >
          <ConnectAlert
            onOpen={() => router.push('/connections')}
            onClose={() => setClosed(true)}
            onHeight={setHeight}
          />
        </View>
      ) : null}
    </FloatingSpaceProvider>
  );
}

const styles = StyleSheet.create({
  alert: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 16, alignItems: 'center' },
});
