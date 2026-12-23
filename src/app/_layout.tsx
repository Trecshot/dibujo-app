import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider } from 'expo-sqlite';
import { useEffect } from 'react';
import { ConfirmProvider } from '../components/ConfirmDialog';
import { migrate } from '../db/schema';
import { setupNotifications } from '../lib/notifications';
import { colors } from '../theme';

export default function RootLayout() {
  useEffect(() => {
    setupNotifications().catch(() => undefined);
  }, []);

  return (
    <SQLiteProvider databaseName="dubujo.db" onInit={migrate}>
      <ConfirmProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="block/new" options={{ title: 'Nuevo bloque', presentation: 'modal' }} />
          <Stack.Screen name="work/new" options={{ title: 'Nueva obra', presentation: 'modal' }} />
          <Stack.Screen name="work/[id]" options={{ title: 'Obra' }} />
        </Stack>
      </ConfirmProvider>
    </SQLiteProvider>
  );
}
