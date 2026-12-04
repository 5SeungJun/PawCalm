import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { tokens } from '@/theme/tokens';

export default function TabsLayout() {
  const { t } = useTranslation();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: tokens.app.tabBarBg,
          borderTopColor: tokens.app.tabBarBorder,
        },
        tabBarActiveTintColor: tokens.app.tabActive,
        tabBarInactiveTintColor: tokens.app.tabInactive,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="heart-outline"
              size={size}
              color={focused ? tokens.app.tabActive : tokens.app.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: t('tabs.history'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="analytics-outline"
              size={size}
              color={focused ? tokens.app.tabActive : tokens.app.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="care"
        options={{
          title: t('tabs.care'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="medkit-outline"
              size={size}
              color={focused ? tokens.app.tabActive : tokens.app.tabInactive}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="settings-outline"
              size={size}
              color={focused ? tokens.app.tabActive : tokens.app.tabInactive}
            />
          ),
        }}
      />
    </Tabs>
  );
}
