import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, type NativeStackNavigationProp, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { useNavigation, type NavigatorScreenParams } from '@react-navigation/native';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon, type MaternalIconName } from '@/components/maternity/MaternalIcon';
import { MHeader, MRow } from '@/components/maternity/MaternalUI';
import { MaternalHomeScreen } from '@/screens/maternity/MaternalHomeScreen';
import { MyPregnancyScreen } from '@/screens/maternity/MyPregnancyScreen';
import { PregnancySetupScreen } from '@/screens/maternity/PregnancySetupScreen';
import { PregnancyTopicScreen } from '@/screens/maternity/PregnancyTopicScreen';
import { MyHealthScreen } from '@/screens/maternity/MyHealthScreen';
import { DailyCheckInScreen } from '@/screens/maternity/DailyCheckInScreen';
import { AlertsScreen, UrgentHelpScreen } from '@/screens/maternity/AlertsScreen';
import { MaternalMedicationsScreen } from '@/screens/maternity/MaternalMedicationsScreen';
import { AppointmentsScreen } from '@/screens/maternity/AppointmentsScreen';
import { SupportNowScreen, WellnessCheckInScreen } from '@/screens/maternity/WellnessCheckInScreen';
import { PostpartumTopicScreen } from '@/screens/maternity/PostpartumTopicScreen';
import { MaternalMessagesScreen, MaternalThreadScreen } from '@/screens/maternity/MaternalMessagesScreen';
import { CareTeamScreen } from '@/screens/maternity/CareTeamScreen';
import { NotificationsScreen } from '@/screens/maternity/NotificationsScreen';
import { TodayTasksScreen } from '@/screens/maternity/TodayTasksScreen';
import type { PostpartumTopic } from '@/maternity/postpartumContent';
import { ProfileStack } from '@/navigation/ProfileStack';
import { useAuth } from '@/auth/AuthContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppMode } from '@/store/AppModeContext';
import { maternity as m } from '@/theme/maternity';

/** The five tabs from the mockup's tab bar. */
export type MaternityTabsParamList = {
  MaternalHome: undefined;
  MaternalPregnancy: undefined;
  MaternalMedications: undefined;
  MaternalMessages: undefined;
  MaternalMore: undefined;
};

export type PregnancyTopic = 'baby' | 'symptoms' | 'care' | 'education';

/** Tabs plus the screens opened over them. */
export type MaternityRootParamList = {
  Tabs: NavigatorScreenParams<MaternityTabsParamList> | undefined;
  ComingSoon: { title: string };
  Profile: undefined;
  PregnancySetup: { status?: 'pregnant' | 'postpartum' } | undefined;
  PregnancyTopic: { topic: PregnancyTopic; week: number };
  MyHealth: undefined;
  Appointments: undefined;
  WellnessCheckIn: undefined;
  SupportNow: undefined;
  PostpartumTopic: { topic: PostpartumTopic };
  DailyCheckIn: undefined;
  Alerts: undefined;
  UrgentHelp: undefined;
  CareTeam: undefined;
  MaternalThread: { id?: number; doctorId?: number; doctorName?: string };
  Notifications: undefined;
  TodayTasks: undefined;
};

const Tabs = createBottomTabNavigator<MaternityTabsParamList>();
const Root = createNativeStackNavigator<MaternityRootParamList>();

const TAB_ICONS: Record<keyof MaternityTabsParamList, { icon: MaternalIconName; label: string }> = {
  MaternalHome: { icon: 'home', label: 'maternal.tab.home' },
  MaternalPregnancy: { icon: 'mother', label: 'maternal.tab.maternal' },
  MaternalMedications: { icon: 'pill', label: 'maternal.tab.medications' },
  MaternalMessages: { icon: 'message', label: 'maternal.tab.messages' },
  MaternalMore: { icon: 'more', label: 'maternal.tab.more' },
};

const MaternalTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]} accessibilityRole="tablist">
    {state.routes.map((route, index) => {
      const focused = state.index === index;
      const meta = TAB_ICONS[route.name as keyof MaternityTabsParamList];
      const color = focused ? m.primary : '#6B6472';
      return <Pressable
        key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={t(meta.label)}
        onPress={() => { if (!focused) navigation.navigate(route.name); }}
        style={styles.tab}
      >
        <MaternalIcon name={meta.icon} size={24} color={color} strokeWidth={focused ? 2 : 1.8} />
        <Text style={[styles.tabLabel, { color }, focused && { fontWeight: '700' }]} numberOfLines={1}>{t(meta.label)}</Text>
      </Pressable>;
    })}
  </View>;
};

/** A screen the next builds fill in; it keeps every mockup destination reachable meanwhile. */
const ComingSoonBody: React.FC<{ title: string; onBack?: () => void }> = ({ title, onBack }) => {
  const { t } = useTranslation();
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <View style={styles.padded}>
      <MHeader title={title} onBack={onBack} backLabel={t('nav.back')} />
      <View style={styles.soon}>
        <View style={styles.soonIcon}><MaternalIcon name="mother" size={40} color={m.primary} strokeWidth={1.4} /></View>
        <Text style={styles.soonText}>{t('maternal.next_build')}</Text>
      </View>
    </View>
  </SafeAreaView>;
};

const ComingSoonScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'ComingSoon'>> = ({ route, navigation }) =>
  <ComingSoonBody title={route.params.title} onBack={() => navigation.goBack()} />;


const MoreScreen: React.FC = () => {
  const { t } = useTranslation();
  const { signOut } = useAuth();
  const { setMode } = useAppMode();
  const navigation = useNavigationRoot();
  const rows: { icon: MaternalIconName; key: string; onPress: () => void }[] = [
    { icon: 'mother', key: 'maternal.edit_details', onPress: () => navigation.navigate('PregnancySetup') },
    { icon: 'pulse', key: 'maternal.more.health', onPress: () => navigation.navigate('MyHealth') },
    { icon: 'warning', key: 'maternal.more.alerts', onPress: () => navigation.navigate('Alerts') },
    { icon: 'calendar', key: 'maternal.more.appointments', onPress: () => navigation.navigate('Appointments') },
    { icon: 'team', key: 'maternal.more.care_team', onPress: () => navigation.navigate('CareTeam') },
    { icon: 'heart', key: 'maternal.more.wellness', onPress: () => navigation.navigate('WellnessCheckIn') },
    { icon: 'user', key: 'maternal.more.profile', onPress: () => navigation.navigate('Profile') },
  ];
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={[styles.padded, { gap: 10, paddingBottom: 32 }]}>
      <MHeader title={t('maternal.tab.more')} />
      {rows.map(r => <MRow key={r.key} icon={r.icon} iconBg={m.lavender} iconColor={m.primary} title={t(r.key)} onPress={r.onPress} />)}
      <MRow icon="swap" iconBg={m.blueBg} iconColor={m.blue} title={t('mode.switch_to_medication')} onPress={() => setMode('medication')} />
      <MRow icon="logout" iconBg={m.dangerBg} iconColor={m.danger} title={t('maternal.more.sign_out')} onPress={() => {
        Alert.alert(t('maternal.more.sign_out'), undefined, [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('maternal.more.sign_out'), style: 'destructive', onPress: () => { void signOut(); } },
        ]);
      }} />
    </ScrollView>
  </SafeAreaView>;
};

// The More tab opens screens on the root stack above the tabs.
function useNavigationRoot() { return useNavigation<NativeStackNavigationProp<MaternityRootParamList>>(); }

const MaternityTabBarScreens: React.FC = () => (
  <Tabs.Navigator screenOptions={{ headerShown: false }} tabBar={props => <MaternalTabBar {...props} />}>
    <Tabs.Screen name="MaternalHome" component={MaternalHomeScreen} />
    <Tabs.Screen name="MaternalPregnancy" component={MyPregnancyScreen} />
    <Tabs.Screen name="MaternalMedications" component={MaternalMedicationsScreen} />
    <Tabs.Screen name="MaternalMessages" component={MaternalMessagesScreen} />
    <Tabs.Screen name="MaternalMore" component={MoreScreen} />
  </Tabs.Navigator>
);

/** Signed-in GeneoRx Maternal: the five tabs, with Profile and the not-yet-built screens opened on top. */
export const MaternityTabs: React.FC = () => (
  <Root.Navigator screenOptions={{ headerShown: false }}>
    <Root.Screen name="Tabs" component={MaternityTabBarScreens} />
    <Root.Screen name="ComingSoon" component={ComingSoonScreen} />
    <Root.Screen name="Profile" component={ProfileStack} />
    <Root.Screen name="PregnancySetup" component={PregnancySetupScreen} />
    <Root.Screen name="PregnancyTopic" component={PregnancyTopicScreen} />
    <Root.Screen name="MyHealth" component={MyHealthScreen} />
    <Root.Screen name="Appointments" component={AppointmentsScreen} />
    <Root.Screen name="WellnessCheckIn" component={WellnessCheckInScreen} />
    <Root.Screen name="SupportNow" component={SupportNowScreen} />
    <Root.Screen name="PostpartumTopic" component={PostpartumTopicScreen} />
    <Root.Screen name="DailyCheckIn" component={DailyCheckInScreen} />
    <Root.Screen name="Alerts" component={AlertsScreen} />
    <Root.Screen name="CareTeam" component={CareTeamScreen} />
    <Root.Screen name="MaternalThread" component={MaternalThreadScreen} />
    <Root.Screen name="Notifications" component={NotificationsScreen} />
    <Root.Screen name="TodayTasks" component={TodayTasksScreen} />
    <Root.Screen name="UrgentHelp" component={UrgentHelpScreen} options={{ gestureEnabled: false }} />
  </Root.Navigator>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  padded: { paddingHorizontal: 18, paddingTop: 8 },
  bar: { flexDirection: 'row', backgroundColor: m.surface, borderTopWidth: 1, borderTopColor: m.border, paddingTop: 8, paddingHorizontal: 4 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, lineHeight: 14 },
  soon: { alignItems: 'center', gap: 16, paddingTop: 64, paddingHorizontal: 24 },
  soonIcon: { width: 88, height: 88, borderRadius: 44, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  soonText: { fontSize: 16, lineHeight: 23, color: m.textMuted, textAlign: 'center' },
});
