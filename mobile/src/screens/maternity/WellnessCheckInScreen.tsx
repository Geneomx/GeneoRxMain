import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MHeader, MIconTile, MProgress, MRow } from '@/components/maternity/MaternalUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { EPDS_CITATION, EPDS_ITEMS, type EpdsResult } from '@/maternity/epds';
import { CRISIS_LINE, EMERGENCY_NUMBER } from '@/maternity/config';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

type Props = NativeStackScreenProps<MaternityRootParamList, 'WellnessCheckIn'>;

/** Screen 10 of the mockup: the postpartum mental health check-in (EPDS), one question at a time. */
export const WellnessCheckInScreen: React.FC<Props> = ({ navigation }) => {
  const { t, language } = useTranslation();
  const toast = useToast();
  const { epds, saveEpds } = useMaternalHealth();
  const [step, setStep] = useState(0); // 0 = intro, 1-10 = questions
  const [scores, setScores] = useState<(number | null)[]>(() => EPDS_ITEMS.map(() => null));
  const [result, setResult] = useState<EpdsResult | null>(null);
  const [busy, setBusy] = useState(false);
  const last = epds[0];
  const total = EPDS_ITEMS.length;

  const submit = async () => {
    if (scores.some(s => s === null)) return;
    setBusy(true);
    try {
      const { result: r } = await saveEpds(scores as number[]);
      if (r.selfHarm) { navigation.replace('SupportNow'); return; }
      setResult(r);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error');
    } finally { setBusy(false); }
  };

  if (result) {
    const key = result.band === 'likely' ? 'well.result_likely' : result.band === 'possible' ? 'well.result_possible' : 'well.result_low';
    return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <MHeader title={t('well.title')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
        <View style={styles.intro}>
          <View style={styles.introIcon}><MaternalIcon name="heart" size={28} color={m.primary} /></View>
          <Text accessibilityRole="header" style={styles.heading}>{t('well.thanks')}</Text>
          <Text style={styles.score}>{t('well.score', { n: result.score })}</Text>
        </View>
        <MCard style={result.band === 'low' ? undefined : styles.reviewCard}><Text style={styles.body}>{t(key)}</Text></MCard>
        {result.band === 'likely' ? <MButton title={t('well.see_alerts')} onPress={() => navigation.replace('Alerts')} /> : null}
        <NotAlone navigation={navigation} />
        <Text style={styles.note}>{t('well.not_diagnosis')}</Text>
        <MButton title={t('well.done')} variant="outline" onPress={() => navigation.goBack()} />
      </ScrollView>
    </SafeAreaView>;
  }

  if (step === 0) {
    return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <MHeader title={t('well.title')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
        <View style={styles.intro}>
          <View style={styles.introIcon}><MaternalIcon name="heart" size={28} color={m.primary} /></View>
          <Text accessibilityRole="header" style={styles.heading}>{t('well.heading')}</Text>
          <Text style={styles.sub}>{t('well.sub')}</Text>
        </View>
        <MCard style={styles.epdsCard}>
          <MIconTile name="clipboard" bg={m.lavender} color={m.primary} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.cardTitle}>{t('well.epds_name')}</Text>
            <Text style={styles.small}>{t('well.epds_time')}</Text>
          </View>
        </MCard>
        {last ? <Text style={styles.small}>{t('well.last', { date: new Date(last.takenAt).toLocaleDateString(language, { month: 'short', day: 'numeric' }), n: last.score })}</Text> : null}
        <MButton title={t('well.start')} onPress={() => setStep(1)} />
        <NotAlone navigation={navigation} />
        <Text style={styles.note}>{EPDS_CITATION}</Text>
      </ScrollView>
    </SafeAreaView>;
  }

  const item = EPDS_ITEMS[step - 1];
  const chosen = scores[step - 1];
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t('well.title')} onBack={() => setStep(s => s - 1)} backLabel={t('nav.back')} />
      <View style={{ gap: 6 }}>
        <Text style={styles.stepText}>{t('ci.step', { n: step, total })}</Text>
        <MProgress value={step / total} label={t('ci.step', { n: step, total })} />
      </View>
      <Text style={styles.small}>{t('well.past_week')}</Text>
      <Text accessibilityRole="header" style={styles.q}>{item.text}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={item.text} style={{ gap: 10 }}>
        {item.options.map(o => {
          const on = chosen === o.score;
          return <Pressable key={o.label} accessibilityRole="radio" accessibilityState={{ checked: on }}
            onPress={() => setScores(s => s.map((v, i) => (i === step - 1 ? o.score : v)))} style={[styles.option, on && styles.optionOn]}>
            <View style={[styles.mark, on && styles.markOn]}>{on ? <MaternalIcon name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : null}</View>
            <Text style={styles.optionText}>{o.label}</Text>
          </Pressable>;
        })}
      </View>
    </ScrollView>
    <View style={styles.footer}>
      <MButton title={t('ci.back')} variant="outline" style={{ flex: 1 }} onPress={() => setStep(s => s - 1)} />
      {step < total
        ? <MButton title={t('ci.next')} style={{ flex: 1 }} disabled={chosen === null} onPress={() => setStep(s => s + 1)} />
        : <MButton title={t('ci.submit')} style={{ flex: 1 }} disabled={chosen === null} loading={busy} onPress={() => { void submit(); }} />}
    </View>
  </SafeAreaView>;
};

/** "You're Not Alone": support, counseling and the care team. */
const NotAlone: React.FC<{ navigation: Props['navigation'] }> = ({ navigation }) => {
  const { t } = useTranslation();
  return <MCard style={{ gap: 10, backgroundColor: m.lavenderSoft, borderColor: '#E2D3EA' }}>
    <Text style={styles.cardTitle}>{t('well.not_alone')}</Text>
    <Text style={styles.body}>{t('well.not_alone_body')}</Text>
    <Pressable accessibilityRole="button" onPress={() => navigation.navigate('SupportNow')} style={styles.link}>
      <Text style={styles.linkText}>{t('well.support_link')}</Text>
    </Pressable>
  </MCard>;
};

/** Shown straight after a self-harm answer, and from the "You're Not Alone" card. */
export const SupportNowScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'SupportNow'>> = ({ navigation }) => {
  const { t } = useTranslation();
  const call = (n: string) => { void Linking.openURL(`tel:${n}`); };
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: 32 }]}>
      <View style={styles.bigIcon}><MaternalIcon name="heart" size={40} color={m.primary} strokeWidth={2} /></View>
      <Text accessibilityRole="header" style={styles.supportTitle}>{t('support.title')}</Text>
      <Text style={[styles.body, { textAlign: 'center' }]}>{t('support.body')}</Text>
      <MButton title={t('support.call_crisis', { number: CRISIS_LINE })} icon="phone" onPress={() => call(CRISIS_LINE)} />
      <MButton title={t('support.text_crisis', { number: CRISIS_LINE })} icon="message" variant="outline" onPress={() => { void Linking.openURL(`sms:${CRISIS_LINE}`); }} />
      <Text style={styles.note}>{t('support.crisis_note')}</Text>
      <MRow icon="phone" iconBg={m.danger} iconColor="#FFFFFF" title={t('support.danger')} subtitle={t('support.danger_sub', { number: EMERGENCY_NUMBER })}
        onPress={() => call(EMERGENCY_NUMBER)} right={<Text style={styles.callText}>{t('al.call', { number: EMERGENCY_NUMBER })}</Text>} />
      <MRow icon="team" iconBg={m.lavender} iconColor={m.primary} title={t('al.call_team')} subtitle={t('support.team_sub')}
        onPress={() => navigation.navigate('ComingSoon', { title: t('maternal.more.care_team') })} />
      <MButton title={t('urgent.ok')} variant="outline" onPress={() => navigation.goBack()} />
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 16 },
  intro: { alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  introIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: m.text, textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 20, color: m.textMuted, textAlign: 'center' },
  score: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: m.primary },
  epdsCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reviewCard: { borderColor: '#F2DDB0', backgroundColor: '#FFFBF2' },
  cardTitle: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: m.text },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  body: { fontSize: 15, lineHeight: 22, color: m.textSoft },
  note: { fontSize: 12, lineHeight: 17, color: m.textMuted, textAlign: 'center' },
  stepText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: m.textMuted },
  q: { fontSize: 18, lineHeight: 25, fontWeight: '700', color: m.text },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: m.border, backgroundColor: m.surface },
  optionOn: { borderColor: m.primary, backgroundColor: m.lavenderSoft },
  mark: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#A89DB0', alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: m.primary, borderColor: m.primary },
  optionText: { flex: 1, fontSize: 15, lineHeight: 21, color: m.text },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderTopColor: m.border, backgroundColor: m.surface },
  link: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: m.primary },
  callText: { fontSize: 13, lineHeight: 18, fontWeight: '700', color: m.danger },
  bigIcon: { alignSelf: 'center', width: 80, height: 80, borderRadius: 40, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  supportTitle: { fontSize: 24, lineHeight: 30, fontWeight: '700', color: m.primary, textAlign: 'center' },
});
