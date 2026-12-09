import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { FormScrollView } from '@/components/FormScrollView';
import { MButton, MDateField, MField, MHeader, MSegment } from '@/components/maternity/MaternalUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { usePregnancy } from '@/maternity/usePregnancy';
import { checkPregnancyDates, dayNumber, dueFromLmp, padIso, type PregnancyStatus } from '@/maternity/pregnancy';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

type Props = NativeStackScreenProps<MaternityRootParamList, 'PregnancySetup'>;

/** Due date (or last period, or birth date), number of babies, and optional medical history. */
export const PregnancySetupScreen: React.FC<Props> = ({ navigation, route }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const { pregnancy, save } = usePregnancy();
  const [status, setStatus] = useState<PregnancyStatus>(route.params?.status ?? pregnancy?.status ?? 'pregnant');
  const [know, setKnow] = useState<'due' | 'lmp'>(pregnancy?.lmpDate ? 'lmp' : 'due');
  const [dueDate, setDueDate] = useState(pregnancy?.dueDate ?? '');
  const [lmpDate, setLmpDate] = useState(pregnancy?.lmpDate ?? '');
  const [deliveryDate, setDeliveryDate] = useState(pregnancy?.deliveryDate ?? '');
  const [babies, setBabies] = useState<'1' | '2' | '3'>(String(Math.min(3, pregnancy?.babyCount ?? 1)) as '1' | '2' | '3');
  const [conditions, setConditions] = useState(pregnancy?.history?.conditions ?? '');
  const [past, setPast] = useState(pregnancy?.history?.pastPregnancies ?? '');
  const [allergies, setAllergies] = useState(pregnancy?.history?.allergies ?? '');
  const [medicines, setMedicines] = useState(pregnancy?.history?.medicines ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ph: [string, string, string] = [t('maternal.setup.month'), t('maternal.setup.day'), t('maternal.setup.year')];

  const submit = async () => {
    const due = padIso(dueDate), lmp = padIso(lmpDate), born = padIso(deliveryDate);
    const problem = checkPregnancyDates(status === 'postpartum'
      ? { status, deliveryDate: born }
      : know === 'lmp' ? { status, lmpDate: lmp } : { status, dueDate: due });
    if (problem) { setError(t(`maternal.date.${problem}`)); return; }
    setError(null);
    // After the birth the due date still anchors the record; if it was never given, the birth date stands in for it.
    const resolvedDue = status === 'postpartum'
      ? (dayNumber(due) !== null ? due : born)
      : know === 'lmp' ? (dueFromLmp(lmp) as string) : due;
    setBusy(true);
    try {
      await save({
        status,
        dueDate: resolvedDue,
        lmpDate: status === 'pregnant' && know === 'lmp' ? lmp : (dayNumber(lmp) !== null ? lmp : null),
        deliveryDate: status === 'postpartum' ? born : null,
        babyCount: Number(babies),
        history: { conditions: conditions.trim(), pastPregnancies: past.trim(), allergies: allergies.trim(), medicines: medicines.trim() },
      });
      toast.show(t('maternal.setup.saved'));
      navigation.goBack();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error');
    } finally { setBusy(false); }
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FormScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MHeader title={t('maternal.setup.heading')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{t('maternal.setup.status')}</Text>
          <MSegment label={t('maternal.setup.status')} value={status} onChange={v => { setStatus(v); setError(null); }}
            options={[{ value: 'pregnant', label: t('maternal.setup.pregnant') }, { value: 'postpartum', label: t('maternal.setup.postpartum') }]} />
        </View>
        {status === 'pregnant' ? <>
          <View style={{ gap: 8 }}>
            <Text style={styles.label}>{t('maternal.setup.know')}</Text>
            <MSegment label={t('maternal.setup.know')} value={know} onChange={v => { setKnow(v); setError(null); }}
              options={[{ value: 'due', label: t('maternal.setup.know_due') }, { value: 'lmp', label: t('maternal.setup.know_lmp') }]} />
          </View>
          {know === 'due'
            ? <MDateField label={t('maternal.setup.due')} value={dueDate} onChange={setDueDate} error={error} placeholders={ph} />
            : <MDateField label={t('maternal.setup.lmp')} value={lmpDate} onChange={setLmpDate} error={error} hint={t('maternal.setup.lmp_hint')} placeholders={ph} />}
        </> : <MDateField label={t('maternal.setup.birth')} value={deliveryDate} onChange={setDeliveryDate} error={error} placeholders={ph} />}
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>{t('maternal.setup.babies')}</Text>
          <MSegment label={t('maternal.setup.babies')} value={babies} onChange={setBabies} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3+' }]} />
        </View>
        <View style={styles.history}>
          <Text accessibilityRole="header" style={styles.section}>{t('maternal.setup.history')}</Text>
          <Text style={styles.muted}>{t('maternal.setup.history_sub')}</Text>
          <MField label={t('maternal.setup.conditions')} value={conditions} onChangeText={setConditions} placeholder={t('maternal.setup.conditions_ph')} multiline maxLength={1000} />
          <MField label={t('maternal.setup.past')} value={past} onChangeText={setPast} placeholder={t('maternal.setup.past_ph')} multiline maxLength={1000} />
          <MField label={t('maternal.setup.allergies')} value={allergies} onChangeText={setAllergies} placeholder={t('maternal.setup.allergies_ph')} maxLength={500} />
          <MField label={t('maternal.setup.medicines')} value={medicines} onChangeText={setMedicines} placeholder={t('maternal.setup.medicines_ph')} multiline maxLength={1000} />
        </View>
        <MButton title={t('maternal.setup.save')} loading={busy} onPress={() => { void submit(); }} />
      </FormScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 40, gap: 18 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.textSoft },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  muted: { fontSize: 13, lineHeight: 18, color: m.textMuted, marginTop: -6 },
  history: { padding: 16, borderRadius: 20, backgroundColor: m.surface, borderWidth: 1, borderColor: m.border, gap: 14 },
});
