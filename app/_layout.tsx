import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useDbMigrations } from '@/db/hooks/useDbMigrations';
import { MigrationRecoveryScreen } from '@/features/onboarding/MigrationRecoveryScreen';
import { initI18n } from '@/i18n';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const { success, error } = useDbMigrations();
  const hasHydrated = useAppPrefsStore((s) => s._hasHydrated);
  const localeOverride = useAppPrefsStore((s) => s.localeOverride);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(tokens.measure.bg).catch(
      () => undefined,
    );
  }, []);

  useEffect(() => {
    if (hasHydrated) {
      void initI18n(localeOverride);
    }
  }, [hasHydrated, localeOverride]);

  const isBootReady = hasHydrated && (success || Boolean(error));

  useEffect(() => {
    if (isBootReady) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [isBootReady]);

  if (!isBootReady) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={styles.bootBlank} />
      </SafeAreaProvider>
    );
  }

  if (error) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <MigrationRecoveryScreen errorMessage={error.message} />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: tokens.app.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="measure"
          options={{
            presentation: 'fullScreenModal',
            animation: 'fade',
            gestureEnabled: false,
            contentStyle: { backgroundColor: tokens.measure.bg },
          }}
        />
      </Stack>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootBlank: {
    flex: 1,
    backgroundColor: tokens.measure.bg,
  },
});
