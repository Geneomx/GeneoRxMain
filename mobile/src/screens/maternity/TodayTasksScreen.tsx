import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MCard, MHeader, MIconTile, MProgress, MRow } from '@/components/maternity/MaternalUI';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalCare } from '@/maternity/useMaternalCare';
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { usePregnancy } from '@/maternity/usePregnancy';
import { useDoctorThreads } from '@/screens/maternity/MaternalMessagesScreen';
import { appointmentDate, doseKey, splitAppointments } from '@/maternity/care';
import { latestTurn } from '@/maternity/messages';
import { todayIso } from '@/maternity/pregnancy';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';
import { formatTime } from './MaternalMedicationsScreen';

type Props = NativeStackScreenProps<MaternityRootParamList, 'TodayTasks'>;

/** "View All" from Today's Tasks: every task for today, with each dose ticked off here. */
export const TodayTasksScreen: React.FC<Props> = ({ navigation }) => {
  const { t, language } = useTranslation();
  const { todayDoses, setDoseTaken, appointments } = useMaternalCare();
  const { health, epds, checkedInToday } = useMaternalHealth();
  const { pregnancy } = usePregnancy();
  const { threads } = useDoctorThreads();
  const [busy, setBusy] = useState<string | null>(null);

  const postpartum = pregnancy?.status === 'postpartum';
  const wellnessDue = postpartum && !(epds[0] && Date.now() - Date.parse(epds[0].takenAt) < 7 * 24 * 60 * 60 * 1000);
  const today = todayIso();
  const upcoming = splitAppointments(appointments).upcoming;
  const todays = upcoming.filter(a => a.startsAt.slice(0, 10) === today);
  const next = todays.length ? null : upcoming[0] ?? null;
  const waiting = (threads ?? []).filter(th => th.status !== 'closed' && latestTurn(th).from === 'doctor');
  const openAlerts = health.alerts.filter(a => a.status === 'open');

  // Ticked tasks: the check-in, the wellness check-in when due, and each dose.
  const total = 1 + (wellnessDue ? 1 : 0) + todayDoses.length;
  const done = (checkedInToday ? 1 : 0) + todayDoses.filter(d => d.takenAt).length;

  const toggle = async (medId: string, time: string, taken: boolean) => {
    setBusy(doseKey(medId, time));
    try { await setDoseTaken(medId, time, taken); } finally { setBusy(null); }
  };
  const visitWhen = (startsAt: string) => {
    const d = appointmentDate(startsAt);
    return d.toLocaleString(language, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  };
  const check = <MaternalIcon name="check" size={20} color={m.successFill} strokeWidth={2.6} />;

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t('maternal.tasks')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
      <MCard style={{ gap: 10 }}>
        <Text style={styles.title}>{t('tasks.progress', { done, total })}</Text>
        <MProgress value={total ? done / total : 0} label={t('tasks.progress', { done, total })} />
      </MCard>

      <Text accessibilityRole="header" style={styles.section}>{t('tasks.checkins')}</Text>
      <MRow icon="clipboard" iconBg={m.pinkBg} iconColor={m.pink} title={t('maternal.task_checkin')}
        subtitle={t(checkedInToday ? 'home.checkin_done' : 'maternal.task_checkin_sub')} onPress={() => navigation.navigate('DailyCheckIn')}
        right={checkedInToday ? check : undefined} />
      {postpartum ? <MRow icon="heart" iconBg={m.lavender} iconColor={m.primary} title={t('well.title')}
        subtitle={epds[0] ? t('well.last_date', { date: new Date(epds[0].takenAt).toLocaleDateString(language, { month: 'short', day: 'numeric' }) }) : t('well.epds_time')}
        onPress={() => navigation.navigate('WellnessCheckIn')} right={wellnessDue ? undefined : check} /> : null}

      <Text accessibilityRole="header" style={styles.section}>{t('maternal.task_meds')}</Text>
      {todayDoses.length ? todayDoses.map(d => {
        const key = doseKey(d.med.id, d.time);
        const taken = Boolean(d.takenAt);
        return <MCard key={key} style={styles.doseRow}>
          <MIconTile name="pill" bg={m.successBg} color={m.successFill} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name}>{d.med.name}</Text>
            <Text style={styles.small}>{[d.med.dose, formatTime(d.time, language)].filter(Boolean).join(' · ')}</Text>
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: taken, busy: busy === key }}
            accessibilityLabel={t('meds.mark_taken', { name: d.med.name, time: formatTime(d.time, language) })}
            disabled={busy === key} onPress={() => { void toggle(d.med.id, d.time, !taken); }} style={styles.tickHit}>
            <View style={[styles.tick, taken && styles.tickOn]}>{taken ? <MaternalIcon name="check" size={18} color="#FFFFFF" strokeWidth={3} /> : null}</View>
          </Pressable>
        </MCard>;
      }) : <MRow icon="pill" iconBg={m.successBg} iconColor={m.successFill} title={t('tasks.no_doses')} subtitle={t('maternal.task_meds_sub')}
        onPress={() => navigation.navigate('Tabs', { screen: 'MaternalMedications' })} />}

      <Text accessibilityRole="header" style={styles.section}>{t('maternal.task_appt')}</Text>
      {todays.map(a => <MRow key={a.id} icon="calendar" iconBg={m.lavender} iconColor={m.primary} title={a.title}
        subtitle={[t('tasks.today_at', { time: formatTime(a.startsAt.slice(11), language) }), a.provider, a.location].filter(Boolean).join(' · ')}
        onPress={() => navigation.navigate('Appointments')} />)}
      {next ? <MRow icon="calendar" iconBg={m.lavender} iconColor={m.primary} title={t('tasks.none_today')}
        subtitle={t('tasks.next_visit', { title: next.title, when: visitWhen(next.startsAt) })} onPress={() => navigation.navigate('Appointments')} /> : null}
      {!todays.length && !next ? <MRow icon="calendar" iconBg={m.lavender} iconColor={m.primary} title={t('appt.none_booked')}
        onPress={() => navigation.navigate('Appointments')} /> : null}

      <Text accessibilityRole="header" style={styles.section}>{t('tasks.care_team')}</Text>
      {waiting.map(th => <MRow key={th.id} icon="mail" iconBg={m.dangerBg} iconColor={m.danger}
        title={t('msg.new_from', { doctor: th.doctor ?? t('msg.any_doctor') })} subtitle={t('tasks.reply')}
        onPress={() => navigation.navigate('MaternalThread', { id: th.id })} />)}
      {openAlerts.length ? <MRow icon="warning" iconBg={m.warningBg} iconColor={m.warning}
        title={t('tasks.open_alerts', { n: openAlerts.length })} subtitle={t('tasks.open_alerts_sub')} onPress={() => navigation.navigate('Alerts')} /> : null}
      {!waiting.length && !openAlerts.length ? <MRow icon="mail" iconBg={m.lavender} iconColor={m.primary} title={t('msg.up_to_date')}
        onPress={() => navigation.navigate('Tabs', { screen: 'MaternalMessages' })} /> : null}
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingBottom: 32, gap: 10 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text, marginTop: 8 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  tickHit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: '#A89DB0', alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: m.successFill, borderColor: m.successFill },
});
