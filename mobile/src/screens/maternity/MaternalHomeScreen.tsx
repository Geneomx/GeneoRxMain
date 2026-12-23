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
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { healthStatus } from '@/maternity/health';
import { useMaternalCare } from '@/maternity/useMaternalCare';
import { appointmentDate, hhmm, nextDose, splitAppointments } from '@/maternity/care';
import { formatTime } from '@/screens/maternity/MaternalMedicationsScreen';
import { useNotices } from '@/maternity/useNotices';
import { latestTurn } from '@/maternity/messages';
import { postpartumWeeks, pregnancyProgress } from '@/maternity/pregnancy';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

type Nav = NativeStackNavigationProp<MaternityRootParamList>;

/** Screen 1 of the mockup: greeting, health status, and today's tasks. */
export const MaternalHomeScreen: React.FC = () => {
  const { t, language } = useTranslation();
  const { user } = useAuth();
  const navigation = useNavigation<Nav>();
  useClaimPendingDoctorCode();
  const { todayDoses, appointments } = useMaternalCare();
  const dose = nextDose(todayDoses, hhmm());
  const allTaken = todayDoses.length > 0 && !dose;
  const medsLine = dose ? t('meds.next', { name: dose.med.name, time: formatTime(dose.time, language) })
    : allTaken ? t('meds.all_taken') : t('maternal.task_meds_sub');
  const nextVisit = splitAppointments(appointments).upcoming[0];
  const visitLine = nextVisit ? (() => {
    const d = appointmentDate(nextVisit.startsAt);
    return `${nextVisit.title} · ${d.toLocaleDateString(language, { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })}`;
  })() : t('appt.none_booked');
  const { threads, unread } = useNotices();
  const waiting = (threads ?? []).filter(th => th.status !== 'closed' && latestTurn(th).from === 'doctor');
  const msgLine = waiting[0] ? t('msg.new_from', { doctor: waiting[0].doctor ?? t('msg.any_doctor') })
    : threads?.length ? t('msg.up_to_date') : t('maternal.task_msg_sub');
  const { pregnancy } = usePregnancy();
  const { health, epds, checkedInToday } = useMaternalHealth();
  const status = healthStatus(health);
  const statusLook = {
    none: { icon: 'pulse' as const, bg: m.segment, color: m.textMuted, title: 'maternal.status_none', body: 'maternal.status_none_body' },
    good: { icon: 'check' as const, bg: m.successBg, color: m.successFill, title: 'maternal.status_good', body: 'maternal.status_good_body' },
    review: { icon: 'warning' as const, bg: m.warningBg, color: m.warning, title: 'home.status_review', body: 'home.status_review_body' },
    urgent: { icon: 'warning' as const, bg: m.dangerBg, color: m.danger, title: 'home.status_urgent', body: 'home.status_urgent_body' },
  }[status];
  const ppWeeks = pregnancy?.status === 'postpartum' ? postpartumWeeks(pregnancy.deliveryDate) : null;
  const progress = pregnancy?.status === 'pregnant' ? pregnancyProgress(pregnancy.dueDate) : null;
  const stageLine = ppWeeks !== null ? t('maternal.weeks_postpartum', { n: ppWeeks })
    : progress ? t('maternal.weeks_pregnant', { n: progress.week }) : null;
  const first = (user?.name || '').trim().split(/\s+/)[0] || '';
  const hour = new Date().getHours();
  const greetingKey = hour < 12 ? 'maternal.greeting_morning' : hour < 18 ? 'maternal.greeting_afternoon' : 'maternal.greeting_evening';
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.top}>
        <Text style={styles.brand}>GeneoRx</Text>
        <View style={styles.topRight}>
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? `${t('maternal.notifications')}. ${t('nt.unread', { n: unread })}` : t('maternal.notifications')}
            onPress={() => navigation.navigate('Notifications')} style={styles.iconBtn}>
            <MaternalIcon name="bell" size={22} color={m.textSoft} />
            {unread ? <View style={styles.bellDot}><Text style={styles.bellDotText}>{unread > 9 ? '9+' : unread}</Text></View> : null}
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
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate(status === 'none' ? 'MyHealth' : 'Alerts')}
        accessibilityLabel={`${t('maternal.status_title')}. ${t(statusLook.title)}. ${t(statusLook.body)}`}>
        <MCard style={[styles.status, status === 'urgent' && { borderColor: '#F3C4C4' }, status === 'review' && { borderColor: '#F2DDB0' }]}>
          <View style={[styles.statusIcon, { backgroundColor: statusLook.bg }]}><MaternalIcon name={statusLook.icon} size={20} color={statusLook.color} strokeWidth={2.4} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.small}>{t('maternal.status_title')}</Text>
            <Text style={[styles.statusValue, { color: status === 'none' ? m.text : statusLook.color }]}>{t(statusLook.title)}</Text>
            <Text style={styles.small}>{t(statusLook.body)}</Text>
          </View>
          <MaternalIcon name="chevron" size={16} color={m.textDim} strokeWidth={2} />
        </MCard>
      </Pressable>
      <View style={styles.tasksHead}>
        <Text accessibilityRole="header" style={styles.section}>{t('maternal.tasks')}</Text>
        <Pressable accessibilityRole="link" accessibilityLabel={t('tasks.view_all_label')} onPress={() => navigation.navigate('TodayTasks')} hitSlop={8} style={styles.viewAll}>
          <Text style={styles.viewAllText}>{t('tasks.view_all')}</Text>
        </Pressable>
      </View>
      <View style={{ gap: 10 }}>
        <MRow icon="clipboard" iconBg={m.pinkBg} iconColor={m.pink} title={t('maternal.task_checkin')} subtitle={t(checkedInToday ? 'home.checkin_done' : 'maternal.task_checkin_sub')} onPress={() => navigation.navigate('DailyCheckIn')}
          right={checkedInToday ? <MaternalIcon name="check" size={20} color={m.successFill} strokeWidth={2.6} /> : undefined} />
        {ppWeeks !== null ? <MRow icon="heart" iconBg={m.lavender} iconColor={m.primary} title={t('well.title')}
          subtitle={epds[0] ? t('well.last_date', { date: new Date(epds[0].takenAt).toLocaleDateString(language, { month: 'short', day: 'numeric' }) }) : t('well.epds_time')}
          onPress={() => navigation.navigate('WellnessCheckIn')} /> : null}
        <MRow icon="pill" iconBg={m.successBg} iconColor={m.successFill} title={t('maternal.task_meds')} subtitle={medsLine} onPress={() => navigation.navigate('Tabs', { screen: 'MaternalMedications' })}
          right={allTaken ? <MaternalIcon name="check" size={20} color={m.successFill} strokeWidth={2.6} /> : undefined} />
        <MRow icon="calendar" iconBg={m.lavender} iconColor={m.primary} title={t('maternal.task_appt')} subtitle={visitLine} onPress={() => navigation.navigate('Appointments')} />
        <MRow icon="mail" iconBg={m.dangerBg} iconColor={m.danger} title={t('maternal.task_msg')} subtitle={msgLine} onPress={() => navigation.navigate('Tabs', { screen: 'MaternalMessages' })}
          right={waiting.length ? <View style={styles.badge}><Text style={styles.badgeText}>{waiting.length}</Text></View> : undefined} />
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
  bellDot: { position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: m.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: m.backgroundSoft },
  bellDotText: { fontSize: 10, lineHeight: 12, fontWeight: '800', color: '#FFFFFF' },
  viewAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  viewAllText: { fontSize: 14, fontWeight: '700', color: m.primary },
  badge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 6, backgroundColor: m.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 12, fontWeight: '800', color: m.onPrimary },
});
