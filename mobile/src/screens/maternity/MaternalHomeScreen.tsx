import React, { useEffect, useRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MRow } from '@/components/maternity/MaternalUI';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/auth/AuthContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppMode } from '@/store/AppModeContext';
import { claimDoctorCode } from '@/api/careLinks';
import { usePregnancy } from '@/maternity/usePregnancy';
import { postpartumWeeks, pregnancyProgress } from '@/maternity/pregnancy';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

type Nav = NativeStackNavigationProp<MaternityRootParamList>;

/** Screen 1 of the mockup: greeting, health status, and today's tasks. */
export const MaternalHomeScreen: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigation = useNavigation<Nav>();
  useClaimPendingDoctorCode();
  const { pregnancy } = usePregnancy();
  const ppWeeks = pregnancy?.status === 'postpartum' ? postpartumWeeks(pregnancy.deliveryDate) : null;
  const progress = pregnancy?.status === 'pregnant' ? pregnancyProgress(pregnancy.dueDate) : null;
  const stageLine = ppWeeks !== null ? t('maternal.weeks_postpartum', { n: ppWeeks })
    : progress ? t('maternal.weeks_pregnant', { n: progress.week }) : null;
  const first = (user?.name || '').trim().split(/\s+/)[0] || '';
  const hour = new Date().getHours();
  const greetingKey = hour < 12 ? 'maternal.greeting_morning' : hour < 18 ? 'maternal.greeting_afternoon' : 'maternal.greeting_evening';
  const soon = (title: string) => navigation.navigate('ComingSoon', { title });
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.top}>
        <Text style={styles.brand}>GeneoRx</Text>
        <View style={styles.topRight}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('maternal.notifications')} onPress={() => soon(t('maternal.notifications'))} style={styles.iconBtn}>
            <MaternalIcon name="bell" size={22} color={m.textSoft} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={t('maternal.more.profile')} onPress={() => navigation.navigate('Profile')} style={styles.avatar}>
            <Text style={styles.avatarText}>{(first[0] || '•').toUpperCase()}</Text>
          </Pressable>
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.greeting}>{t(greetingKey, { name: first }).replace(/,\s*$/, '')}</Text>
      {stageLine ? <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Tabs', { screen: 'MaternalPregnancy' })} hitSlop={6}>
        <Text style={styles.stage}>{stageLine}</Text>
      </Pressable> : null}
      {pregnancy ? null : <MCard style={{ backgroundColor: m.lavenderSoft, borderColor: '#E2D3EA' }}>
        <Text style={styles.cardTitle}>{t('maternal.setup_title')}</Text>
        <Text style={styles.body}>{t('maternal.setup_body')}</Text>
        <MButton title={t('maternal.setup_title')} onPress={() => navigation.navigate('PregnancySetup')} style={{ marginTop: 4 }} />
      </MCard>}
      <MCard style={styles.status}>
        <View style={styles.statusIcon}><MaternalIcon name="pulse" size={20} color={m.textMuted} strokeWidth={2.2} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.small}>{t('maternal.status_title')}</Text>
          <Text style={styles.statusValue}>{t('maternal.status_none')}</Text>
          <Text style={styles.small}>{t('maternal.status_none_body')}</Text>
        </View>
      </MCard>
      <View style={styles.tasksHead}>
        <Text accessibilityRole="header" style={styles.section}>{t('maternal.tasks')}</Text>
      </View>
      <View style={{ gap: 10 }}>
        <MRow icon="clipboard" iconBg={m.pinkBg} iconColor={m.pink} title={t('maternal.task_checkin')} subtitle={t('maternal.task_checkin_sub')} onPress={() => soon(t('maternal.task_checkin'))} />
        <MRow icon="pill" iconBg={m.successBg} iconColor={m.successFill} title={t('maternal.task_meds')} subtitle={t('maternal.task_meds_sub')} onPress={() => navigation.navigate('Tabs', { screen: 'MaternalMedications' })} />
        <MRow icon="calendar" iconBg={m.lavender} iconColor={m.primary} title={t('maternal.task_appt')} subtitle={t('maternal.task_appt_sub')} onPress={() => soon(t('maternal.more.appointments'))} />
        <MRow icon="mail" iconBg={m.dangerBg} iconColor={m.danger} title={t('maternal.task_msg')} subtitle={t('maternal.task_msg_sub')} onPress={() => navigation.navigate('Tabs', { screen: 'MaternalMessages' })} />
      </View>
    </ScrollView>
  </SafeAreaView>;
};

/**
 * A doctor code typed or scanned before signing in (not used by sign-up) is offered once here.
 * Sharing the health summary is asked separately: only a clear yes sends share: true.
 */
function useClaimPendingDoctorCode() {
  const { t } = useTranslation();
  const toast = useToast();
  const { pendingDoctorCode, clearPendingDoctorCode } = useAppMode();
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingDoctorCode || asked.current === pendingDoctorCode) return;
    const code = pendingDoctorCode;
    asked.current = code;
    const claim = (share: boolean) => {
      clearPendingDoctorCode();
      claimDoctorCode(code, share)
        .then(res => toast.show(t('maternal.linked', { doctor: res.doctor?.name ?? '' })))
        .catch(err => toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error'));
    };
    Alert.alert(t('maternal.doctor_code'), `${code}\n\n${t('maternal.share_with_doctor')}?`, [
      { text: t('common.cancel'), style: 'cancel', onPress: clearPendingDoctorCode },
      { text: t('common.no'), onPress: () => claim(false) },
      { text: t('common.yes'), onPress: () => claim(true) },
    ]);
  }, [pendingDoctorCode]); // eslint-disable-line react-hooks/exhaustive-deps
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brand: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: m.teal },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E9DCEF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '700', color: m.primary },
  stage: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: m.primary, marginTop: -8 },
  greeting: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: m.text },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  body: { fontSize: 14, lineHeight: 20, color: m.textMuted },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: m.segment, alignItems: 'center', justifyContent: 'center' },
  statusValue: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: m.text },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  tasksHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
});
