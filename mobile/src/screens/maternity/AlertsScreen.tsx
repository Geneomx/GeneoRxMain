import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MHeader, MIconTile, MRow, MSegment } from '@/components/maternity/MaternalUI';
import { Sparkline } from '@/components/maternity/MaternalHealthUI';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { withinRange, type MaternalAlert } from '@/maternity/health';
import { EMERGENCY_NUMBER } from '@/maternity/config';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';
import { formatWhen } from './MyHealthScreen';

/** Screen 5 of the mockup: recent alerts and trends, with "When to Get Help" always on screen. */
export const AlertsScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'Alerts'>> = ({ navigation }) => {
  const { t, language } = useTranslation();
  const { health, setAlertStatus } = useMaternalHealth();
  const [tab, setTab] = useState<'recent' | 'trends'>('recent');
  const [open, setOpen] = useState<string | null>(null);
  const bp30 = withinRange(health.vitals.filter(v => v.type === 'bp'), v => v.measuredAt, '30d').reverse();
  const alerts30 = withinRange(health.alerts, a => a.createdAt, '30d');

  const detail = (a: MaternalAlert) => a.reason === 'symptom_watch' && a.detail
    ? a.detail.split(',').map(k => t(`ci.sym.${k}`)).join(', ')
    : a.detail;

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t('al.title')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
      <MSegment label={t('al.title')} value={tab} onChange={setTab} options={[{ value: 'recent', label: t('al.tab.recent') }, { value: 'trends', label: t('al.tab.trends') }]} />
      {tab === 'recent' ? (health.alerts.length ? health.alerts.slice(0, 20).map(a => {
        const urgent = a.severity === 'urgent';
        const expanded = open === a.id;
        const done = a.status !== 'open';
        return <MCard key={a.id} style={done ? undefined : urgent ? styles.urgentCard : styles.reviewCard}>
          <View style={styles.alertTop}>
            <MIconTile name="warning" bg={urgent ? '#FFFFFF' : m.warningBg} color={urgent ? m.danger : m.warning} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.badge, { color: urgent ? m.danger : m.warning }]}>{t(urgent ? 'al.urgent' : 'al.needs_review')}</Text>
              <Text style={styles.small}>{formatWhen(a.createdAt, language)}</Text>
            </View>
          </View>
          <Text style={styles.body}>{t(`al.reason.${a.reason}`)}</Text>
          {done ? <Text style={styles.small}>✓ {a.status === 'reviewed' && a.reviewedBy ? t('al.reviewed_by', { doctor: a.reviewedBy }) : t(a.status === 'reviewed' ? 'al.reviewed' : 'al.acknowledged')}</Text> : null}
          {a.reviewNote ? <Text style={styles.detail}>“{a.reviewNote}”</Text> : null}
          {!done && a.notifiedAt ? <Text style={styles.small}>{t('al.notified')}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : a.id)} style={styles.link}>
            <Text style={styles.linkText}>{t(expanded ? 'al.hide_details' : 'al.view_details')}</Text>
          </Pressable>
          {expanded ? <View style={{ gap: 10 }}>
            {detail(a) ? <Text style={styles.detail}>{detail(a)}</Text> : null}
            <Text style={styles.small}>{t('al.contact_team')}</Text>
            {a.status === 'open' ? <MButton title={t('al.mark_contacted')} variant="outline" onPress={() => { void setAlertStatus(a.id, 'acknowledged'); }} /> : null}
          </View> : null}
        </MCard>;
      }) : <MCard><Text style={styles.body}>{t('al.none')}</Text></MCard>) : <>
        <MCard>
          <Text style={styles.cardTitle}>{t('al.trend_bp')}</Text>
          {bp30.length > 1
            ? <Sparkline points={bp30.map(v => v.systolic ?? 0)} second={bp30.map(v => v.diastolic ?? 0)} width={300} height={90} label={t('al.trend_bp')} />
            : <Text style={styles.small}>{t('mh.none_in_range')}</Text>}
          {bp30[bp30.length - 1] ? <Text style={styles.small}>{bp30[bp30.length - 1].systolic}/{bp30[bp30.length - 1].diastolic} mmHg · {formatWhen(bp30[bp30.length - 1].measuredAt, language)}</Text> : null}
        </MCard>
        <MCard><Text style={styles.body}>{t('al.trend_count', { n: alerts30.length })}</Text></MCard>
      </>}

      <Text accessibilityRole="header" style={styles.section}>{t('al.help')}</Text>
      <WhenToGetHelp onCareTeam={() => navigation.navigate('CareTeam')} />
      <Text style={styles.note}>{t('al.not_diagnosis')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

export const WhenToGetHelp: React.FC<{ onCareTeam: () => void }> = ({ onCareTeam }) => {
  const { t } = useTranslation();
  return <View style={{ gap: 10 }}>
    <MCard style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
      <MIconTile name="warning" bg={m.dangerBg} color={m.danger} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.cardTitle}>{t('al.urgent_symptoms')}</Text>
        <Text style={styles.small}>{t('al.urgent_examples')}</Text>
      </View>
    </MCard>
    <MRow icon="phone" iconBg={m.lavender} iconColor={m.primary} title={t('al.call_team')} subtitle={t('al.call_team_sub')} onPress={onCareTeam} />
    <MRow icon="phone" iconBg={m.danger} iconColor="#FFFFFF" title={t('al.emergency')} subtitle={t('al.emergency_sub', { number: EMERGENCY_NUMBER })}
      onPress={() => { void Linking.openURL(`tel:${EMERGENCY_NUMBER}`); }}
      right={<Text style={styles.callText}>{t('al.call', { number: EMERGENCY_NUMBER })}</Text>} />
  </View>;
};

/** Shown straight after an urgent reading or check-in. */
export const UrgentHelpScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'UrgentHelp'>> = ({ navigation }) => {
  const { t } = useTranslation();
  return <SafeAreaView style={[styles.safe, { backgroundColor: '#FFF6F6' }]} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: 32 }]}>
      <View style={styles.urgentIcon}><MaternalIcon name="warning" size={40} color={m.danger} strokeWidth={2} /></View>
      <Text accessibilityRole="header" style={styles.urgentTitle}>{t('urgent.title')}</Text>
      <Text style={[styles.body, { textAlign: 'center' }]}>{t('urgent.body')}</Text>
      <MButton title={t('al.call', { number: EMERGENCY_NUMBER })} icon="phone" style={{ backgroundColor: m.danger }} onPress={() => { void Linking.openURL(`tel:${EMERGENCY_NUMBER}`); }} />
      <WhenToGetHelp onCareTeam={() => navigation.navigate('CareTeam')} />
      <MButton title={t('urgent.ok')} variant="outline" onPress={() => navigation.replace('Alerts')} />
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 12 },
  reviewCard: { borderColor: '#F2DDB0', backgroundColor: '#FFFBF2' },
  urgentCard: { borderColor: '#F3C4C4', backgroundColor: m.dangerBg },
  alertTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  body: { fontSize: 15, lineHeight: 22, color: m.textSoft },
  detail: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: m.text },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: m.text },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text, marginTop: 6 },
  link: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: m.primary },
  callText: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: m.danger },
  note: { fontSize: 13, lineHeight: 18, color: m.textMuted, textAlign: 'center' },
  urgentIcon: { alignSelf: 'center', width: 80, height: 80, borderRadius: 40, backgroundColor: m.dangerBg, alignItems: 'center', justifyContent: 'center' },
  urgentTitle: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: m.danger, textAlign: 'center' },
});
