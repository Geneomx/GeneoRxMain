import React from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/AppIcon';
import { OfflineBanner } from '@/components/OfflineBanner';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { HomeScreen } from '@/screens/HomeScreen';
import { ProgressScreen } from '@/screens/ProgressScreen';
import { ReportScreen } from '@/screens/ReportScreen';
import { FlowScreen } from '@/screens/flow/FlowScreen';
import { ProfileStack } from '@/navigation/ProfileStack';
import { AppTabBar } from '@/navigation/AppTabBar';

/**
 * Four tabs: Home, Progress, Report, Profile.
 * "Guided" holds the numbered steps (first visit, weekly visit, single edits). It has no tab,
 * and the tab bar is hidden while it is open.
 */
export type AppTabsParamList = {
  Home: undefined;
  Progress: undefined;
  Report: undefined;
  Profile: undefined;
  Guided: undefined;
};

const Tabs = createBottomTabNavigator<AppTabsParamList>();
const ICON = 24;

const AppTabsNavigator: React.FC = () => (
  // "history" lets a step screen go back to the tab it was opened from.
  <Tabs.Navigator backBehavior="history" tabBar={(props) => <AppTabBar {...props} />} screenOptions={{ headerShown: false, tabBarShowLabel: false }}>
    <Tabs.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: ({ color }) => <AppIcon name="home" size={ICON} color={color} /> }} />
    <Tabs.Screen name="Progress" component={ProgressScreen} options={{ tabBarIcon: ({ color }) => <AppIcon name="bars" size={ICON} color={color} /> }} />
    <Tabs.Screen name="Report" component={ReportScreen} options={{ tabBarIcon: ({ color }) => <AppIcon name="book" size={ICON} color={color} /> }} />
    <Tabs.Screen name="Profile" component={ProfileStack} options={{ tabBarIcon: ({ color }) => <AppIcon name="account" size={ICON} color={color} /> }} />
    <Tabs.Screen name="Guided" component={FlowScreen} />
  </Tabs.Navigator>
);

export const AppTabs: React.FC = () => (
  <View style={{ flex: 1 }}>
    <OfflineBanner respectStatusBar />
    <SafeAreaProvider style={{ flex: 1 }}>
      <AppTabsNavigator />
    </SafeAreaProvider>
  </View>
);
