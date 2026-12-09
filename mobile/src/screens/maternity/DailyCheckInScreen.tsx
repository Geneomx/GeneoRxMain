import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MField, MHeader, MProgress } from '@/components/maternity/MaternalUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { usePregnancy } from '@/maternity/usePregnancy';
import { pregnancyProgress } from '@/maternity/pregnancy';
import { ALERT_RULES, CHECKIN_SYMPTOMS, inRange, INPUT_LIMITS, type CheckinSymptom, type Feeling, type Level, type Movement } from '@/maternity/health';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

const TOTAL = 5;

/** Screen 4 of the mockup: a five-step check-in. Step 1 is symptoms; the rest are mood, movement, BP and notes. */
export const DailyCheckInScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'DailyCheckIn'>> = ({ navigation }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const { saveCheckin } = useMaternalHealth();
  const { pregnancy } = usePregnancy();
  const week = pregnancy?.status === 'pregnant' ? pregnancyProgress(pregnancy.dueDate)?.week ?? null : null;
  const movementApplies = week !== null && week >= ALERT_RULES.movementFromWeek;

  const [step, setStep] = useState(1);
  const [symptoms, setSymptoms] = useState<Record<CheckinSymptom, boolean>>(() => Object.fromEntries(CHECKIN_SYMPTOMS.map(k => [k, false])) as Record<CheckinSymptom, boolean>);
  const [noneChosen, setNoneChosen] = useState(false);
  const [feeling, setFeeling] = useState<Feeling | null>(null);
  const [energy, setEnergy] = useState<Level | null>(null);
  const [sleep, setSleep] = useState<Level | null>(null);
  const [movement, setMovement] = useState<Movement | null>(null);
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const [notes, setNotes] = useState('');
  const [bpError, setBpError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (k: CheckinSymptom) => { setNoneChosen(false); setSymptoms(s => ({ ...s, [k]: !s[k] })); };
  const chooseNone = () => { setNoneChosen(true); setSymptoms(s => Object.fromEntries(Object.keys(s).map(k => [k, false])) as Record<CheckinSymptom, boolean>); };
  const stepOneDone = noneChosen || CHECKIN_SYMPTOMS.some(k => symptoms[k]);

  const bp = (): { systolic: number; diastolic: number } | null | 'bad' => {
    if (!sys.trim() && !dia.trim()) return null;
    const x = Number(sys), y = Number(dia);
    return inRange(x, INPUT_LIMITS.systolic) && inRange(y, INPUT_LIMITS.diastolic) && x > y ? { systolic: Math.round(x), diastolic: Math.round(y) } : 'bad';
  };

  const next = () => {
    if (step === 4 && bp() === 'bad') { setBpError(t('mh.bad_value')); return; }
    setBpError(null);
    setStep(s => Math.min(TOTAL, s + 1));
  };

  const submit = async () => {
    const reading = bp();
    if (reading === 'bad') { setStep(4); setBpError(t('mh.bad_value')); return; }
    setBusy(true);
    try {
      const alerts = await saveCheckin({ symptoms, feeling, energy, sleep, movement: movementApplies ? movement : null, notes: notes.trim() || null }, week, reading);
      if (alerts[0]?.severity === 'urgent') { navigation.replace('UrgentHelp'); return; }
      if (alerts.length) { toast.show(t('ci.review_raised'), 'error'); navigation.replace('Alerts'); return; }
      toast.show(t('ci.done'));
      navigation.goBack();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error');
    } finally { setBusy(false); }
  };

  const option = (label: string, on: boolean, onPress: () => void, role: 'checkbox' | 'radio' = 'radio') =>
    <Pressable key={label} accessibilityRole={role} accessibilityState={{ checked: on }} onPress={onPress} style={[styles.option, on && styles.optionOn]}>
      <View style={[styles.mark, role === 'radio' && { borderRadius: 12 }, on && styles.markOn]}>{on ? <MaternalIcon name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : null}</View>
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>;
  const chips = <T extends string>(label: string, values: T[], value: T | null, set: (v: T) => void, prefix: string) => <View style={{ gap: 8 }}>
    <Text style={styles.label}>{label}</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {values.map(v => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: value === v }} onPress={() => set(v)} style={[styles.chip, value === v && styles.chipOn]}>
        <Text style={[styles.chipText, value === v && { color: m.onPrimary, fontWeight: '700' }]}>{t(`${prefix}.${v}`)}</Text>
      </Pressable>)}
    </View>
  </View>;

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MHeader title={t('ci.title')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
        <View style={styles.intro}>
          <View style={styles.introIcon}><MaternalIcon name="clipboard" size={28} color={m.primary} /></View>
          <Text accessibilityRole="header" style={styles.heading}>{t('ci.heading')}</Text>
          <Text style={styles.sub}>{t('ci.sub')}</Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text style={styles.stepText}>{t('ci.step', { n: step, total: TOTAL })}</Text>
          <MProgress value={step / TOTAL} label={t('ci.step', { n: step, total: TOTAL })} />
        </View>
        {step === 1 ? <View style={{ gap: 10 }}>
          <Text style={styles.q}>{t('ci.q_symptoms')}</Text>
          {CHECKIN_SYMPTOMS.map(k => option(t(`ci.sym.${k}`), symptoms[k], () => toggle(k), 'checkbox'))}
          {option(t('ci.sym.none'), noneChosen, chooseNone, 'checkbox')}
        </View> : step === 2 ? <View style={{ gap: 16 }}>
          <Text style={styles.q}>{t('ci.q_mood')}</Text>
          {chips(t('ci.mood'), ['great', 'good', 'okay', 'low', 'bad'] as Feeling[], feeling, setFeeling, 'ci.feel')}
          {chips(t('ci.energy'), ['low', 'ok', 'high'] as Level[], energy, setEnergy, 'ci.level')}
          {chips(t('ci.sleep'), ['low', 'ok', 'high'] as Level[], sleep, setSleep, 'ci.level')}
        </View> : step === 3 ? <View style={{ gap: 10 }}>
          <Text style={styles.q}>{t('ci.q_movement')}</Text>
          {movementApplies ? <>
            {(['normal', 'less', 'not_sure'] as Movement[]).map(v => option(t(`ci.move.${v}`), movement === v, () => setMovement(v)))}
            <Text style={styles.sub}>{t('ci.move_help')}</Text>
          </> : <Text style={styles.sub}>{t('ci.move_early')}</Text>}
        </View> : step === 4 ? <View style={{ gap: 12 }}>
          <Text style={styles.q}>{t('ci.q_bp')}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><MField label={t('mh.systolic')} value={sys} onChangeText={setSys} keyboardType="number-pad" maxLength={3} placeholder="120" /></View>
            <View style={{ flex: 1 }}><MField label={t('mh.diastolic')} value={dia} onChangeText={setDia} keyboardType="number-pad" maxLength={3} placeholder="80" /></View>
          </View>
          {bpError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{bpError}</Text> : <Text style={styles.sub}>{t('ci.bp_skip')}</Text>}
        </View> : <View style={{ gap: 12 }}>
          <Text style={styles.q}>{t('ci.q_notes')}</Text>
          <MField label={t('ci.q_notes')} value={notes} onChangeText={setNotes} placeholder={t('ci.notes_ph')} multiline maxLength={1000} />
        </View>}
      </ScrollView>
      <View style={styles.footer}>
        <MButton title={t('ci.back')} variant="outline" style={{ flex: 1 }} disabled={step === 1} onPress={() => setStep(s => Math.max(1, s - 1))} />
        {step < TOTAL
          ? <MButton title={t('ci.next')} style={{ flex: 1 }} disabled={step === 1 && !stepOneDone} onPress={next} />
          : <MButton title={t('ci.submit')} style={{ flex: 1 }} loading={busy} onPress={() => { void submit(); }} />}
      </View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 24, gap: 18 },
  intro: { alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  introIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: m.text, textAlign: 'center' },
  sub: { fontSize: 14, lineHeight: 20, color: m.textMuted, textAlign: 'center' },
  stepText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: m.textMuted },
  q: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.textSoft },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, borderColor: m.border, backgroundColor: m.surface },
  optionOn: { borderColor: m.primary, backgroundColor: m.lavenderSoft },
  mark: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: '#A89DB0', alignItems: 'center', justifyContent: 'center' },
  markOn: { backgroundColor: m.primary, borderColor: m.primary },
  optionText: { flex: 1, fontSize: 15, lineHeight: 21, color: m.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: m.borderStrong, backgroundColor: m.surface, alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: m.primary, borderColor: m.primary },
  chipText: { fontSize: 14, lineHeight: 19, color: m.textSoft },
  error: { fontSize: 14, lineHeight: 20, color: m.danger, textAlign: 'center' },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderTopColor: m.border, backgroundColor: m.surface },
});
