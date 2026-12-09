import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MField, MHeader, MIconTile, MSegment } from '@/components/maternity/MaternalUI';
import { MSheet } from '@/components/maternity/MaternalHealthUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalCare } from '@/maternity/useMaternalCare';
import { allowMedReminders } from '@/maternity/medReminders';
import { notifications } from '@/notifications/runtime';
import { parseTimes, type MaternalMed, type MedKind } from '@/maternity/care';
import { todayIso } from '@/maternity/pregnancy';
import { maternity as m } from '@/theme/maternity';

const TINTS = [
  { bg: m.successBg, color: m.successFill }, { bg: m.pinkBg, color: m.pink }, { bg: m.blueBg, color: m.blue }, { bg: m.lavender, color: m.primary },
];
const tint = (id: string) => TINTS[[...id].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];

/** "20:00" in the phone's 12/24-hour style. */
export function formatTime(time: string, locale?: string) {
  const [h, mi] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, mi).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
}

/** Screen 6 of the mockup: today's doses with a tick each, current medicines, and history. */
export const MaternalMedicationsScreen: React.FC = () => {
  const { t, language } = useTranslation();
  const { meds, todayDoses, setDoseTaken, stopMed, deleteMed } = useMaternalCare();
  const [tab, setTab] = useState<'current' | 'history'>('current');
  const [editing, setEditing] = useState<MaternalMed | 'new' | null>(null);
  const [busyDose, setBusyDose] = useState<string | null>(null);
  const current = meds.filter(x => x.active);
  const history = meds.filter(x => !x.active);

  const toggle = async (medId: string, time: string, taken: boolean) => {
    const key = `${medId}@${time}`;
    setBusyDose(key);
    try { await setDoseTaken(medId, time, taken); } finally { setBusyDose(null); }
  };

  const manage = (med: MaternalMed) => Alert.alert(med.name, med.dose || undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    ...(med.active ? [{ text: t('meds.edit'), onPress: () => setEditing(med) }, { text: t('meds.stop'), onPress: () => { void stopMed(med); } }] : []),
    { text: t('meds.delete'), style: 'destructive' as const, onPress: () => Alert.alert(t('meds.delete_q'), undefined, [
      { text: t('common.cancel'), style: 'cancel' }, { text: t('meds.delete'), style: 'destructive', onPress: () => { void deleteMed(med.id); } },
    ]) },
  ]);

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t('meds.title')} />
      <MSegment label={t('meds.title')} value={tab} onChange={setTab} options={[{ value: 'current', label: t('meds.tab.current') }, { value: 'history', label: t('meds.tab.history') }]} />
      {tab === 'current' ? <>
        {todayDoses.length ? <>
          <Text accessibilityRole="header" style={styles.section}>{t('meds.today')}</Text>
          {todayDoses.map(d => {
            const c = tint(d.med.id);
            const taken = Boolean(d.takenAt);
            const key = `${d.med.id}@${d.time}`;
            return <MCard key={key} style={styles.doseRow}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${d.med.name}. ${d.med.dose}`} onPress={() => manage(d.med)} style={styles.doseMain}>
                <MIconTile name="pill" bg={c.bg} color={c.color} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name}>{d.med.name}</Text>
                  {d.med.dose ? <Text style={styles.small}>{d.med.dose}</Text> : null}
                  <Text style={styles.time}>{formatTime(d.time, language)}</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: taken, busy: busyDose === key }}
                accessibilityLabel={t('meds.mark_taken', { name: d.med.name, time: formatTime(d.time, language) })}
                disabled={busyDose === key} onPress={() => { void toggle(d.med.id, d.time, !taken); }} style={styles.tickHit}>
                <View style={[styles.tick, taken && styles.tickOn]}>{taken ? <MaternalIcon name="check" size={18} color="#FFFFFF" strokeWidth={3} /> : null}</View>
              </Pressable>
            </MCard>;
          })}
        </> : <MCard><Text style={styles.body}>{t('meds.empty')}</Text></MCard>}
        {current.length ? current.filter(x => x.startDate > todayIso()).map(x => <MCard key={x.id}><Text style={styles.name}>{x.name}</Text><Text style={styles.small}>{t('meds.started_on', { date: x.startDate })}</Text></MCard>) : null}
        <MButton title={`+ ${t('meds.add')}`} onPress={() => setEditing('new')} />
        <Text style={styles.note}>{t('meds.ask_doctor')}</Text>
      </> : history.length ? history.map(x => <Pressable key={x.id} accessibilityRole="button" onPress={() => manage(x)}>
        <MCard style={styles.doseRow}>
          <MIconTile name="pill" bg={m.segment} color={m.textMuted} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name}>{x.name}</Text>
            {x.dose ? <Text style={styles.small}>{x.dose}</Text> : null}
            <Text style={styles.small}>{t('meds.started_on', { date: x.startDate })}{x.stoppedDate ? ` · ${t('meds.stopped_on', { date: x.stoppedDate })}` : ''}</Text>
          </View>
        </MCard>
      </Pressable>) : <MCard><Text style={styles.body}>{t('meds.history_empty')}</Text></MCard>}
    </ScrollView>
    <MedSheet med={editing === 'new' ? null : editing} visible={editing !== null} onClose={() => setEditing(null)} />
  </SafeAreaView>;
};

const MedSheet: React.FC<{ med: MaternalMed | null; visible: boolean; onClose: () => void }> = ({ med, visible, onClose }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const { saveMed } = useMaternalCare();
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [kind, setKind] = useState<MedKind>('medicine');
  const [times, setTimes] = useState('08:00');
  const [reminders, setReminders] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setName(med?.name ?? ''); setDose(med?.dose ?? ''); setKind(med?.kind ?? 'medicine'); setTimes(med?.times.join(', ') ?? '08:00');
    setReminders(med?.reminders ?? false); setNotes(med?.notes ?? ''); setError(null);
  }, [visible, med]);

  const turnReminders = async (on: boolean) => {
    if (!on) { setReminders(false); return; }
    if (!notifications) { setReminders(true); toast.show(t('meds.reminders_build')); return; }
    const ok = await allowMedReminders();
    setReminders(ok);
    if (!ok) toast.show(t('meds.reminders_off'), 'error');
  };

  const submit = async () => {
    const parsed = parseTimes(times);
    if (!name.trim()) { setError(t('mobile.alert.fill_all')); return; }
    if (!parsed) { setError(t('meds.times_bad')); return; }
    setBusy(true);
    try {
      await saveMed({ name: name.trim(), dose: dose.trim(), kind, times: parsed, reminders, active: true, startDate: med?.startDate ?? todayIso(), notes: notes.trim() || null }, med?.id);
      toast.show(t('meds.saved'));
      onClose();
    } catch (err) { toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error'); }
    finally { setBusy(false); }
  };

  return <MSheet visible={visible} title={med ? t('meds.edit') : t('meds.add')} onClose={onClose}>
    <MSegment label={t('meds.kind')} value={kind} onChange={setKind} options={[{ value: 'medicine', label: t('meds.kind.medicine') }, { value: 'supplement', label: t('meds.kind.supplement') }]} />
    <MField label={t('meds.name')} value={name} onChangeText={setName} placeholder={t('meds.name_ph')} maxLength={80} />
    <MField label={t('meds.dose')} value={dose} onChangeText={setDose} placeholder={t('meds.dose_ph')} maxLength={80} />
    <MField label={t('meds.times')} value={times} onChangeText={setTimes} placeholder={t('meds.times_ph')} maxLength={60} keyboardType="numbers-and-punctuation" />
    <View style={styles.switchRow}>
      <Text style={[styles.body, { flex: 1 }]}>{t('meds.reminders')}</Text>
      <Switch accessibilityLabel={t('meds.reminders')} value={reminders} onValueChange={v => { void turnReminders(v); }}
        trackColor={{ false: m.borderStrong, true: m.primary }} thumbColor="#FFFFFF" />
    </View>
    <MField label={t('meds.notes')} value={notes} onChangeText={setNotes} maxLength={300} />
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    <MButton title={t('meds.save')} loading={busy} onPress={() => { void submit(); }} />
  </MSheet>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 12 },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  doseMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  time: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: m.primary },
  body: { fontSize: 15, lineHeight: 22, color: m.textSoft },
  tickHit: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: '#A89DB0', alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: m.successFill, borderColor: m.successFill },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  error: { fontSize: 14, lineHeight: 20, color: m.danger },
  note: { fontSize: 13, lineHeight: 18, color: m.textMuted, textAlign: 'center' },
});
