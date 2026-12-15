import { Tabs } from 'expo-router';

import { NavRail } from '@/components/nav-rail';
import { TabBar } from '@/components/tab-bar';
import { useLayout } from '@/theme/use-layout';

export default function TabsLayout() {
  const { navMode } = useLayout();
  const isRail = navMode === 'rail';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: isRail ? 'left' : 'bottom',
      }}
      tabBar={(props) => (isRail ? <NavRail {...props} /> : <TabBar {...props} />)}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="playlists" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="moments" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
