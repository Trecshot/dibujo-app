import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { colors } from '../../theme';

const icon = (glyph: string) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 20 }}>{glyph}</Text>;
  };

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.lime,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Timer', tabBarIcon: icon('⏱') }} />
      <Tabs.Screen name="blocks" options={{ title: 'Bloques', tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="works" options={{ title: 'Obras', tabBarIcon: icon('✎') }} />
      <Tabs.Screen name="history" options={{ title: 'Historial', tabBarIcon: icon('☰') }} />
    </Tabs>
  );
}

