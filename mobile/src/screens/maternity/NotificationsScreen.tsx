import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MHeader, MRow } from '@/components/maternity/MaternalUI';
import { useTranslation } from '@/hooks/useTranslation';
import { useProfile } from '@/store/ProfileContext';
import { useNotices } from '@/maternity/useNotices';
import { isUnread, type Notice } from '@/maternity/notifications';
import { appointmentDate } from '@/maternity/care';
import { latestTurn } from '@/maternity/messages';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';
import { shortWhen } from './MaternalMessagesScreen';

type Props = NativeStackScreenProps<MaternityRootParamList, 'Notifications'>;

const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Opened from the bell on Home: alerts, care-team reviews, doctor replies and visits coming up, newest first. */
export const NotificationsScreen: React.FC<Props> = ({ navigation }) => {
  const { t, language } = useTranslation();
  const { refresh: refreshProfile } = useProfile();
  const { notices, seenAt, markSeen, threadsError, refreshing, refresh } = useNotices();
  // What counts as new is fixed when the screen opens, so highlights don't vanish while reading.
  const [since] = useState(seenAt);
  useFocusEffect(useCallback(() => () => markSeen(), [markSeen]));

  const onRefresh = async () => { await Promise.all([refresh(), refreshProfile().catch(() => undefined)]); };

  const when = (iso: string) => shortWhen(iso, language);
  const visitWhen = (startsAt: string) => {
    const d = appointmentDate(startsAt);
    return `${d.toLocaleDateString(language, { weekday: 'short', month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })}`;
  };

  const row = (n: Notice) => {
    const fresh = isUnread(n, since);
    const dot = fresh ? <View style={styles.dot} accessibilityLabel={t('nt.new')} /> : undefined;
    const style = fresh ? styles.freshRow : undefined;
    switch (n.kind) {
      case 'alert': {
        const urgent = n.alert!.severity === 'urgent';
        return <MRow key={n.id} style={style} icon="warning" iconBg={urgent ? m.dangerBg : m.warningBg} iconColor={urgent ? m.danger : m.warning}
          title={t(urgent ? 'al.urgent' : 'al.needs_review')} subtitle={`${t(`al.reason.${n.alert!.reason}`)}\n${when(n.at)}`}
          onPress={() => navigation.navigate('Alerts')} right={dot} />;
      }
      case 'reviewed':
        return <MRow key={n.id} style={style} icon="check" iconBg={m.successBg} iconColor={m.successFill}
          title={t('al.reviewed_by', { doctor: n.alert!.reviewedBy ?? '' })}
          subtitle={`${n.alert!.reviewNote ? `“${n.alert!.reviewNote}”` : t(`al.reason.${n.alert!.reason}`)}\n${when(n.at)}`}
          onPress={() => navigation.navigate('Alerts')} right={dot} />;
      case 'message': {
        const th = n.thread!;
        return <MRow key={n.id} style={style} icon="mail" iconBg={m.lavender} iconColor={m.primary}
          title={t('msg.new_from', { doctor: th.doctor ?? t('msg.any_doctor') })} subtitle={`${clip(latestTurn(th).body)}\n${when(n.at)}`}
          onPress={() => navigation.navigate('MaternalThread', { id: th.id })} right={dot} />;
      }
      case 'appointment': {
        const ap = n.appointment!;
        return <MRow key={n.id} style={style} icon="calendar" iconBg={m.lavender} iconColor={m.primary}
          title={t('nt.appointment_soon', { title: ap.title })} subtitle={[visitWhen(ap.startsAt), ap.location].filter(Boolean).join(' · ')}
          onPress={() => navigation.navigate('Appointments')} right={dot} />;
      }
    }
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <MHeader title={t('maternal.notifications')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
      {threadsError ? <MCard>
        <Text style={styles.body}>{t('nt.messages_failed')}</Text>
        <MButton title={t('msg.retry')} variant="outline" onPress={onRefresh} />
      </MCard> : null}
      {notices.length === 0 ? <MCard style={{ alignItems: 'center', gap: 10 }}>
        <MaternalIcon name="bell" size={34} color={m.primary} strokeWidth={1.4} />
        <Text style={styles.title}>{t('nt.empty_title')}</Text>
        <Text style={[styles.body, { textAlign: 'center' }]}>{t('nt.empty_body')}</Text>
      </MCard> : <View style={{ gap: 10 }}>{notices.map(row)}</View>}
      <Text style={styles.note}>{t('nt.window')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingBottom: 32, gap: 12 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  body: { fontSize: 14, lineHeight: 20, color: m.textMuted },
  note: { fontSize: 12, lineHeight: 17, color: m.textMuted, textAlign: 'center' },
  freshRow: { borderColor: m.primary, backgroundColor: m.lavenderSoft },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: m.primary },
});
