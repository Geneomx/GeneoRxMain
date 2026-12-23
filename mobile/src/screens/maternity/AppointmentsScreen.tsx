import React, { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Calendar from 'expo-calendar/legacy';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MDateField, MField, MHeader, MSegment } from '@/components/maternity/MaternalUI';
import { MSheet } from '@/components/maternity/MaternalHealthUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalCare } from '@/maternity/useMaternalCare';
import { appointmentDate, parseTimes, splitAppointments, type Appointment } from '@/maternity/care';
import { padIso, todayIso } from '@/maternity/pregnancy';
import { maternity as m } from '@/theme/maternity';

/** Opens the phone's own "new event" screen, so no calendar permission is needed. */
async function addToCalendar(a: Appointment): Promise<boolean> {
  try {
    const start = appointmentDate(a.startsAt);
    await Calendar.createEventInCalendarAsync({
      title: a.title,
      startDate: start,
      endDate: new Date(start.getTime() + 60 * 60 * 1000),
      location: a.location ?? undefined,
      notes: [a.provider, a.notes].filter(Boolean).join('\n') || undefined,
    });
    return true;
  } catch { return false; }
}

/** Screen 7 of the mockup: Upcoming and Past visits, each with a date chip, and Add to Calendar. */
export const AppointmentsScreen: React.FC = () => {
  const { t, language } = useTranslation();
  const navigation = useNavigation();
  const toast = useToast();
  const { appointments, deleteAppointment } = useMaternalCare();
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [editing, setEditing] = useState<Appointment | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const { upcoming, past } = splitAppointments(appointments);
  const list = tab === 'upcoming' ? upcoming : past;

  const remove = (a: Appointment) => Alert.alert(t('appt.delete_q'), a.title, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('appt.delete'), style: 'destructive', onPress: () => { void deleteAppointment(a.id); } },
  ]);

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t('appt.title')} onBack={() => navigation.goBack()} backLabel={t('nav.back')}
        right={<Pressable accessibilityRole="button" accessibilityLabel={t('appt.add')} hitSlop={8} onPress={() => setEditing('new')}><MaternalIcon name="plus" size={24} color={m.primary} /></Pressable>} />
      <MSegment label={t('appt.title')} value={tab} onChange={setTab} options={[{ value: 'upcoming', label: t('appt.tab.upcoming') }, { value: 'past', label: t('appt.tab.past') }]} />
      {list.length ? list.map(a => {
        const d = appointmentDate(a.startsAt);
        const expanded = open === a.id;
        return <MCard key={a.id} style={{ gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : a.id)} style={styles.row}>
            <View style={styles.chip}>
              <Text style={styles.chipMonth}>{d.toLocaleDateString(language, { month: 'short' }).toUpperCase()}</Text>
              <Text style={styles.chipDay}>{d.getDate()}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name}>{a.title}</Text>
              {a.provider ? <Text style={styles.small}>{a.provider}</Text> : null}
              <Text style={styles.small}>{d.toLocaleDateString(language, { weekday: 'short', month: 'short', day: 'numeric' })} · {d.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })}</Text>
              {a.location ? <Text style={styles.small}>{a.location}</Text> : null}
            </View>
            <MaternalIcon name="chevron" size={18} color={m.textMuted} />
          </Pressable>
          {/* On the screen itself, as in the mockup, not only after opening the visit. */}
          {tab === 'upcoming' ? <MButton title={t('appt.calendar')} onPress={() => { void addToCalendar(a).then(ok => { if (!ok) toast.show(t('appt.calendar_failed'), 'error'); }); }} /> : null}
          {expanded ? <View style={{ gap: 10 }}>
            {a.notes ? <Text style={styles.body}>{a.notes}</Text> : null}
            <View style={styles.actions}>
              <MButton variant="outline" title={t('appt.edit_short')} onPress={() => setEditing(a)} style={{ flex: 1 }} />
              <MButton variant="outline" title={t('appt.delete')} onPress={() => remove(a)} style={{ flex: 1 }} />
            </View>
          </View> : null}
        </MCard>;
      }) : <MCard><Text style={styles.body}>{tab === 'upcoming' ? t('appt.empty_upcoming') : t('appt.empty_past')}</Text></MCard>}
      {tab === 'upcoming' ? <MButton title={`+ ${t('appt.add')}`} onPress={() => setEditing('new')} /> : null}
    </ScrollView>
    <AppointmentSheet appt={editing === 'new' ? null : editing} visible={editing !== null} onClose={() => setEditing(null)} />
  </SafeAreaView>;
};

const AppointmentSheet: React.FC<{ appt: Appointment | null; visible: boolean; onClose: () => void }> = ({ appt, visible, onClose }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const { saveAppointment } = useMaternalCare();
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const [d, tm] = appt ? appt.startsAt.split('T') : [todayIso(), '09:00'];
    setTitle(appt?.title ?? ''); setProvider(appt?.provider ?? ''); setDate(d); setTime(tm);
    setLocation(appt?.location ?? ''); setNotes(appt?.notes ?? ''); setError(null);
  }, [visible, appt]);

  const submit = async () => {
    const day = padIso(date);
    const times = parseTimes(time);
    // Rejects dates like 02/31 that Date would quietly roll over into the next month.
    const real = /^\d{4}-\d{2}-\d{2}$/.test(day) && appointmentDate(`${day}T00:00`).getDate() === Number(day.slice(8));
    if (!title.trim()) { setError(t('mobile.alert.fill_all')); return; }
    if (!real || !times || times.length !== 1) { setError(t('appt.bad_date')); return; }
    setBusy(true);
    try {
      await saveAppointment({ title: title.trim(), provider: provider.trim() || null, startsAt: `${day}T${times[0]}`, location: location.trim() || null, notes: notes.trim() || null }, appt?.id);
      toast.show(t('meds.saved'));
      onClose();
    } catch (err) { toast.show(err instanceof Error ? err.message : t('mobile.alert.try_again'), 'error'); }
    finally { setBusy(false); }
  };

  return <MSheet visible={visible} title={appt ? t('appt.edit') : t('appt.add')} onClose={onClose}>
    <MField label={t('appt.name')} value={title} onChangeText={setTitle} placeholder={t('appt.name_ph')} maxLength={80} />
    <MField label={t('appt.provider')} value={provider} onChangeText={setProvider} placeholder={t('appt.provider_ph')} maxLength={80} />
    <MDateField label={t('appt.date')} value={date} onChange={setDate} placeholders={['MM', 'DD', 'YYYY']} />
    <MField label={t('appt.time')} value={time} onChangeText={setTime} placeholder="09:30" maxLength={5} keyboardType="numbers-and-punctuation" />
    <MField label={t('appt.location')} value={location} onChangeText={setLocation} placeholder={t('appt.location_ph')} maxLength={120} />
    <MField label={t('appt.notes')} value={notes} onChangeText={setNotes} maxLength={300} />
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    <MButton title={t('appt.save')} loading={busy} onPress={() => { void submit(); }} />
  </MSheet>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  chip: { width: 56, paddingVertical: 8, borderRadius: 12, backgroundColor: m.lavender, alignItems: 'center' },
  chipMonth: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: m.primary },
  chipDay: { fontSize: 20, lineHeight: 26, fontWeight: '700', color: m.primary },
  name: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  body: { fontSize: 15, lineHeight: 22, color: m.textSoft },
  actions: { flexDirection: 'row', gap: 10 },
  error: { fontSize: 14, lineHeight: 20, color: m.danger },
});
