import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from './MaternalIcon';
import { MButton, MDateField, MField, MSegment } from './MaternalUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { dayNumber, padIso, todayDay, todayIso } from '@/maternity/pregnancy';
import { glucoseToMg, inRange, INPUT_LIMITS, weightToKg, type MaternityUnits, type VitalType } from '@/maternity/health';
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { maternity as m } from '@/theme/maternity';

/** Small trend line. Points are oldest → newest. */
export const Sparkline: React.FC<{ points: number[]; second?: number[]; width?: number; height?: number; color?: string; label?: string }> = ({ points, second, width = 120, height = 40, color = m.primary, label }) => {
  if (points.length < 2) return <View style={{ width, height }} />;
  const all = [...points, ...(second ?? [])];
  const min = Math.min(...all), max = Math.max(...all);
  const span = max - min || 1;
  const xy = (series: number[]) => series.map((v, i) => `${(i / (series.length - 1)) * (width - 6) + 3},${height - 3 - ((v - min) / span) * (height - 6)}`).join(' ');
  const last = xy(points).split(' ').pop()!.split(',').map(Number);
  return <View accessible accessibilityLabel={label} style={{ width, height }}>
    <Svg width={width} height={height}>
      {second && second.length > 1 ? <Polyline points={xy(second)} fill="none" stroke={m.borderStrong} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /> : null}
      <Polyline points={xy(points)} fill="none" stroke={color} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={last[0]} cy={last[1]} r={3.5} fill={color} />
    </Svg>
  </View>;
};

/** Bottom sheet used for adding readings and lab results. */
export const MSheet: React.FC<{ visible: boolean; title: string; onClose: () => void; children: React.ReactNode }> = ({ visible, title, onClose, children }) => {
  const { t } = useTranslation();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={t('common.close')} onPress={onClose} />
      <SafeAreaView edges={['bottom']} style={styles.sheet}>
        <View style={styles.sheetHead}>
          <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close}><MaternalIcon name="close" size={20} color={m.textSoft} strokeWidth={2.2} /></Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 12 }}>{children}</ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
};

const unitLabel = (type: VitalType, units: MaternityUnits) =>
  type === 'bp' ? 'mmHg' : type === 'hr' ? 'bpm' : type === 'weight' ? units.weight : units.glucose === 'mg' ? 'mg/dL' : 'mmol/L';

/** Type a reading by hand. Values are converted to the stored units (kg, mg/dL) before saving. */
export const AddReadingSheet: React.FC<{ visible: boolean; type: VitalType; onClose: () => void; onAlert?: (severity: 'needs_review' | 'urgent') => void }> = ({ visible, type: initial, onClose, onAlert }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const { health, addVital, setUnits } = useMaternalHealth();
  const [type, setType] = useState<VitalType>(initial);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setType(initial); setA(''); setB(''); setDate(todayIso()); setError(null); } }, [visible, initial]);
  const units = health.units;

  const submit = async () => {
    const day = padIso(date);
    const dn = dayNumber(day);
    if (dn === null || dn > todayDay()) { setError(t('maternal.date.invalid')); return; }
    const x = Number(a.replace(',', '.')), y = Number(b.replace(',', '.'));
    let reading: { type: VitalType; systolic?: number; diastolic?: number; value?: number } | null = null;
    if (type === 'bp' && inRange(x, INPUT_LIMITS.systolic) && inRange(y, INPUT_LIMITS.diastolic) && x > y) reading = { type, systolic: Math.round(x), diastolic: Math.round(y) };
    if (type === 'hr' && inRange(x, INPUT_LIMITS.hr)) reading = { type, value: Math.round(x) };
    if (type === 'weight' && inRange(weightToKg(x, units.weight), INPUT_LIMITS.weightKg)) reading = { type, value: Math.round(weightToKg(x, units.weight) * 100) / 100 };
    if (type === 'glucose' && inRange(glucoseToMg(x, units.glucose), INPUT_LIMITS.glucoseMg)) reading = { type, value: Math.round(glucoseToMg(x, units.glucose)) };
    if (!reading) { setError(t('mh.bad_value')); return; }
    setError(null);
    setBusy(true);
    try {
      // Today's readings keep the current time; earlier days are filed at midday.
      const measuredAt = day === todayIso() ? new Date().toISOString() : `${day}T12:00:00.000Z`;
      const alert = await addVital({ ...reading, measuredAt });
      // An urgent reading opens the urgent-help screen instead; a toast on top of it would only distract.
      if (alert?.severity !== 'urgent') toast.show(alert ? t('mh.alert_raised') : t('mh.saved'), alert ? 'error' : undefined);
      onClose();
      if (alert) onAlert?.(alert.severity);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error');
    } finally { setBusy(false); }
  };

  return <MSheet visible={visible} title={t('mh.add_reading')} onClose={onClose}>
    <MSegment label={t('mh.add_reading')} value={type} onChange={v => { setType(v); setA(''); setB(''); setError(null); }}
      options={[{ value: 'bp', label: 'BP' }, { value: 'hr', label: 'HR' }, { value: 'weight', label: t('mh.weight') }, { value: 'glucose', label: t('mh.glucose') }]} />
    {type === 'bp' ? <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}><MField label={t('mh.systolic')} value={a} onChangeText={setA} keyboardType="number-pad" maxLength={3} placeholder="120" /></View>
      <View style={{ flex: 1 }}><MField label={t('mh.diastolic')} value={b} onChangeText={setB} keyboardType="number-pad" maxLength={3} placeholder="80" /></View>
    </View> : <MField label={`${t('mh.value')} (${unitLabel(type, units)})`} value={a} onChangeText={setA} keyboardType="decimal-pad" maxLength={6}
      placeholder={type === 'hr' ? '80' : type === 'weight' ? (units.weight === 'lb' ? '150' : '68') : units.glucose === 'mg' ? '95' : '5.3'} />}
    {type === 'weight' || type === 'glucose' ? <View style={{ gap: 6 }}>
      <Text style={styles.label}>{t('mh.units')}</Text>
      {type === 'weight'
        ? <MSegment label={t('mh.units')} value={units.weight} onChange={v => { void setUnits({ weight: v }); }} options={[{ value: 'lb', label: 'lb' }, { value: 'kg', label: 'kg' }]} />
        : <MSegment label={t('mh.units')} value={units.glucose} onChange={v => { void setUnits({ glucose: v }); }} options={[{ value: 'mg', label: 'mg/dL' }, { value: 'mmol', label: 'mmol/L' }]} />}
    </View> : null}
    <MDateField label={t('mh.when')} value={date} onChange={setDate} placeholders={[t('maternal.setup.month'), t('maternal.setup.day'), t('maternal.setup.year')]} />
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    <MButton title={t('mh.save')} loading={busy} onPress={() => { void submit(); }} />
  </MSheet>;
};

export const AddLabSheet: React.FC<{ visible: boolean; onClose: () => void }> = ({ visible, onClose }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const { addLab } = useMaternalHealth();
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setName(''); setValue(''); setUnit(''); setDate(todayIso()); setNote(''); setError(null); } }, [visible]);
  const submit = async () => {
    const day = padIso(date);
    if (!name.trim() || !value.trim()) { setError(t('mobile.alert.fill_all')); return; }
    if (dayNumber(day) === null) { setError(t('maternal.date.invalid')); return; }
    setBusy(true);
    try {
      await addLab({ name: name.trim(), value: value.trim(), unit: unit.trim() || null, date: day, note: note.trim() || null });
      toast.show(t('mh.saved'));
      onClose();
    } catch (err) { toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error'); }
    finally { setBusy(false); }
  };
  return <MSheet visible={visible} title={t('mh.add_lab')} onClose={onClose}>
    <MField label={t('mh.lab_name')} value={name} onChangeText={setName} placeholder={t('mh.lab_name_ph')} maxLength={80} />
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <View style={{ flex: 1 }}><MField label={t('mh.lab_value')} value={value} onChangeText={setValue} maxLength={30} placeholder="11.8" /></View>
      <View style={{ flex: 1 }}><MField label={t('mh.lab_unit')} value={unit} onChangeText={setUnit} maxLength={20} placeholder="g/dL" /></View>
    </View>
    <MDateField label={t('mh.lab_date')} value={date} onChange={setDate} placeholders={[t('maternal.setup.month'), t('maternal.setup.day'), t('maternal.setup.year')]} />
    <MField label={t('mh.lab_note')} value={note} onChangeText={setNote} maxLength={300} />
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    <MButton title={t('mh.lab_save')} loading={busy} onPress={() => { void submit(); }} />
  </MSheet>;
};

export { unitLabel };

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,11,24,0.45)' },
  sheet: { maxHeight: '90%', backgroundColor: m.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginBottom: 4 },
  sheetTitle: { flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '700', color: m.text },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.textSoft },
  error: { fontSize: 14, lineHeight: 20, color: m.danger },
});
