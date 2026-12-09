import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from '@/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmbientBackground } from '@/components/AmbientBackground';
import { Button } from '@/components/Button';
import { QrCode } from '@/components/QrCode';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useTranslation } from '@/hooks/useTranslation';
import { colors, radius, spacing } from '@/theme';
import { ApiError } from '@/api/client';
import {
  createInvite, fetchInvites, fetchLinkedPatients, fetchPatientMaternity, messagePatient, reviewMaternalAlert, revokeInvite,
  type DoctorInviteCode, type LinkedPatient, type PatientMaternity,
} from '@/api/clinic';

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const when = (iso: unknown, language: string) => {
  const d = new Date(s(iso));
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(language, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

/** "ABCD 2345" — easier to read out to a patient. */
export const spacedCode = (code: string) => code.replace(/(.{4})(?=.)/g, '$1 ');

/**
 * GeneoRx Maternal for the doctor: invite codes with a QR, the patients who
 * linked, and one patient's record with their alerts to review.
 */
export const ClinicPatientsScreen: React.FC = () => {
  const { t } = useTranslation();
  const { page, scrollBottom } = useResponsiveLayout();
  const [invites, setInvites] = useState<DoctorInviteCode[]>([]);
  const [patients, setPatients] = useState<LinkedPatient[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [inv, pts] = await Promise.all([fetchInvites(), fetchLinkedPatients()]);
      setInvites(inv);
      setPatients(pts);
    } catch { setFailed(true); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const active = invites.find(i => i.status === 'active') ?? null;
  const open = patients.find(p => p.patient_id === openId) ?? null;

  const newCode = async () => {
    setCreating(true);
    try { const inv = await createInvite(); setInvites(prev => [inv, ...prev]); }
    catch { Alert.alert(t('clinic.failed_title'), t('clinic.failed_body')); }
    finally { setCreating(false); }
  };

  const turnOff = (inv: DoctorInviteCode) => Alert.alert(t('cp.turn_off_title', { code: inv.code }), t('cp.turn_off_body'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('cp.turn_off'), style: 'destructive', onPress: async () => {
      try { const updated = await revokeInvite(inv.id); setInvites(prev => prev.map(x => x.id === inv.id ? updated : x)); }
      catch { Alert.alert(t('clinic.failed_title'), t('clinic.failed_body')); }
    } },
  ]);

  if (open) return <PatientRecord patient={open} onBack={() => { setOpenId(null); void load(); }} />;

  return <SafeAreaView style={styles.safe} edges={[]}>
    <AmbientBackground />
    <ScrollView contentContainerStyle={[page, styles.body, { paddingBottom: scrollBottom }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}>
      <View style={styles.head}>
        <Text style={styles.h1}>{t('cp.title')}</Text>
        <Text style={styles.sub}>{t('cp.sub')}</Text>
      </View>
      {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} /> : null}
      {failed ? <View style={styles.card}><Text style={styles.text}>{t('clinic.load_failed')}</Text><Button title={t('msg.retry')} variant="secondary" onPress={load} /></View> : null}

      {!loading && !failed ? <>
        <View style={[styles.card, { alignItems: 'center' }]}>
          <Text style={styles.cardTitle}>{t('cp.invite_title')}</Text>
          {active ? <>
            <View style={styles.qr}><QrCode value={active.join_url} size={220} label={t('cp.qr_label', { code: active.code })} /></View>
            <Text style={styles.code} selectable accessibilityLabel={active.code.split('').join(' ')}>{spacedCode(active.code)}</Text>
            <Text style={[styles.fine, { textAlign: 'center' }]}>{t('cp.invite_help')}</Text>
            <Text style={styles.fine}>{t('cp.used', { n: active.uses })}{active.max_uses ? ` / ${active.max_uses}` : ''}</Text>
            <View style={styles.rowBtns}>
              <Button title={t('cp.share')} variant="secondary" compact onPress={() => Share.share({ message: t('cp.share_text', { code: spacedCode(active.code), url: active.join_url }) })} />
              <Button title={t('cp.turn_off')} variant="ghost" compact onPress={() => turnOff(active)} />
            </View>
          </> : <>
            <Text style={[styles.text, { textAlign: 'center' }]}>{t('cp.no_code')}</Text>
          </>}
          <Button title={active ? t('cp.new_code') : t('cp.create_code')} variant={active ? 'ghost' : 'primary'} loading={creating} onPress={newCode} />
        </View>

        <Text style={styles.section}>{t('cp.linked', { n: patients.length })}</Text>
        {patients.length === 0 ? <View style={styles.card}><Text style={styles.text}>{t('cp.none')}</Text></View> : null}
        {patients.map(p => {
          const mat = p.maternity;
          return <Pressable key={p.id} accessibilityRole="button" onPress={() => setOpenId(p.patient_id)} style={({ pressed }) => [styles.card, pressed && { opacity: 0.75 }]}>
            <View style={styles.rowTop}>
              <Text style={styles.who}>{p.patient ?? t('clinic.deleted_account')}</Text>
              {mat?.alerts.urgent ? <Pill tone="danger" text={t('cp.urgent', { n: mat.alerts.urgent })} />
                : mat?.alerts.open ? <Pill tone="warning" text={t('cp.to_review', { n: mat.alerts.open })} /> : null}
            </View>
            <Text style={styles.text}>{mat ? (mat.stage ?? t('cp.no_stage')) : t('cp.not_shared_short')}</Text>
          </Pressable>;
        })}
      </> : null}
    </ScrollView>
  </SafeAreaView>;
};

const Pill: React.FC<{ tone: 'danger' | 'warning' | 'success'; text: string }> = ({ tone, text }) => {
  const c = tone === 'danger' ? [colors.dangerBg, colors.danger] : tone === 'warning' ? [colors.warningBg, colors.warning] : [colors.successBg, colors.success];
  return <View style={[styles.pill, { backgroundColor: c[0] }]}><Text style={[styles.pillText, { color: c[1] }]}>{text}</Text></View>;
};

/** One linked patient: open alerts first, then readings, check-ins and EPDS. */
const PatientRecord: React.FC<{ patient: LinkedPatient; onBack: () => void }> = ({ patient, onBack }) => {
  const { t, language } = useTranslation();
  const { page, scrollBottom } = useResponsiveLayout();
  const [data, setData] = useState<PatientMaternity | null>(null);
  const [notShared, setNotShared] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try { setData((await fetchPatientMaternity(patient.patient_id)).maternity); setFailed(false); }
    catch (e) {
      if (e instanceof ApiError && e.status === 403) setNotShared(true); else setFailed(true);
    }
  }, [patient.patient_id]);
  useEffect(() => { void load(); }, [load]);

  const review = async (id: string) => {
    setBusy(id);
    try { await reviewMaternalAlert(patient.patient_id, id, notes[id]); await load(); }
    catch { Alert.alert(t('clinic.failed_title'), t('clinic.failed_body')); }
    finally { setBusy(null); }
  };

  const send = async () => {
    if (!draft.trim()) return;
    setSending(true);
    try { await messagePatient(patient.patient_id, draft.trim()); setDraft(''); Alert.alert(t('cp.sent_title'), t('cp.sent_body')); }
    catch { Alert.alert(t('clinic.failed_title'), t('clinic.reply_failed')); }
    finally { setSending(false); }
  };

  const alerts = Object.entries(data?.alerts ?? {}).map(([id, a]) => ({ id, ...a } as Row & { id: string }));
  const openAlerts = alerts.filter(a => (a.status ?? 'open') === 'open').sort((a, b) => (a.severity === 'urgent' ? -1 : 0) - (b.severity === 'urgent' ? -1 : 0));
  const vitals = Object.values(data?.vitals ?? {});
  const latest = (type: string) => vitals.find(v => v.type === type);
  const vitalText = (v?: Row) => !v ? '—' : v.type === 'bp' ? `${s(v.systolic)}/${s(v.diastolic)} mmHg`
    : v.type === 'hr' ? `${Math.round(Number(v.value))} bpm` : v.type === 'weight' ? `${Math.round(Number(v.value) * 10) / 10} kg` : `${Math.round(Number(v.value))} mg/dL`;
  const checkins = Object.entries(data?.checkins ?? {}).slice(0, 7);
  const epds = Object.values(data?.epds ?? {});

  return <SafeAreaView style={styles.safe} edges={[]}>
    <AmbientBackground />
    <ScrollView contentContainerStyle={[page, styles.body, { paddingBottom: scrollBottom }]} keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button"><Text style={styles.back}>‹ {t('cp.all_patients')}</Text></Pressable>
        <Text style={styles.h1}>{patient.patient ?? t('clinic.deleted_account')}</Text>
        {patient.maternity?.stage ? <Text style={styles.sub}>{patient.maternity.stage}</Text> : null}
      </View>

      {notShared ? <View style={styles.card}><Text style={styles.text}>{t('cp.not_shared')}</Text></View> : null}
      {failed ? <View style={styles.card}><Text style={styles.text}>{t('clinic.load_failed')}</Text></View> : null}
      {!data && !notShared && !failed ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}

      {data ? <>
        <Text style={styles.section}>{t('cp.open_alerts')}</Text>
        {openAlerts.length === 0 ? <View style={styles.card}><Text style={styles.text}>{t('cp.no_alerts')}</Text></View> : null}
        {openAlerts.map(a => {
          const urgent = a.severity === 'urgent';
          return <View key={a.id} style={[styles.card, { borderLeftWidth: 4, borderLeftColor: urgent ? colors.danger : colors.warning }]}>
            <View style={styles.rowTop}>
              <Pill tone={urgent ? 'danger' : 'warning'} text={t(urgent ? 'al.urgent' : 'al.needs_review')} />
              <Text style={styles.fine}>{when(a.createdAt, language)}</Text>
            </View>
            <Text style={styles.cardTitle}>{t(`cp.reason.${s(a.reason)}`)}</Text>
            {a.detail ? <Text style={styles.text}>{s(a.detail).replace(/_/g, ' ').replace(/,/g, ', ')}</Text> : null}
            <TextInput value={notes[a.id] ?? ''} onChangeText={v => setNotes(prev => ({ ...prev, [a.id]: v }))} placeholder={t('cp.note_placeholder')}
              placeholderTextColor={colors.textDim} style={styles.input} maxLength={1000} accessibilityLabel={t('cp.note_placeholder')} />
            <Button title={t('cp.mark_reviewed')} loading={busy === a.id} onPress={() => review(a.id)} />
          </View>;
        })}

        <Text style={styles.section}>{t('cp.latest_readings')}</Text>
        <View style={styles.grid}>
          {[['bp', 'mh.bp'], ['hr', 'mh.hr'], ['weight', 'mh.weight'], ['glucose', 'mh.glucose']].map(([type, key]) => {
            const v = latest(type);
            return <View key={type} style={[styles.card, styles.tile]}>
              <Text style={styles.fine}>{t(key)}</Text>
              <Text style={styles.cardTitle}>{vitalText(v)}</Text>
              <Text style={styles.fine}>{v ? when(v.measuredAt, language) : ''}</Text>
            </View>;
          })}
        </View>

        <Text style={styles.section}>{t('cp.checkins')}</Text>
        <View style={styles.card}>
          {checkins.length === 0 ? <Text style={styles.text}>{t('cp.none_yet')}</Text> : checkins.map(([day, c]) => {
            const sym = Object.entries((c.symptoms as Record<string, boolean>) ?? {}).filter(([, on]) => on === true).map(([k]) => t(`ci.sym.${k}`));
            return <View key={day} style={styles.line}>
              <Text style={styles.lineDay}>{new Date(`${day}T12:00:00`).toLocaleDateString(language, { month: 'short', day: 'numeric' })}</Text>
              <Text style={[styles.text, { flex: 1 }]}>{sym.length ? sym.join(', ') : t('cp.no_symptoms')}{c.notes ? ` · “${s(c.notes)}”` : ''}</Text>
            </View>;
          })}
        </View>

        {epds.length ? <>
          <Text style={styles.section}>{t('cp.epds')}</Text>
          <View style={styles.card}>
            {epds.map((e, i) => <View key={i} style={styles.line}>
              <Text style={styles.lineDay}>{when(e.takenAt, language)}</Text>
              <Text style={[styles.text, { flex: 1 }]}>{t('cp.epds_score', { n: s(e.score) })}{e.selfHarm ? ` · ${t('cp.item10')}` : ''}</Text>
            </View>)}
          </View>
        </> : null}
      </> : null}

      <Text style={styles.section}>{t('cp.message_title')}</Text>
      <View style={styles.card}>
        <TextInput value={draft} onChangeText={setDraft} multiline maxLength={4000} placeholder={t('cp.message_placeholder')}
          placeholderTextColor={colors.textDim} style={[styles.input, { minHeight: 96, textAlignVertical: 'top' }]} accessibilityLabel={t('cp.message_title')} />
        <Button title={t('msg.send')} loading={sending} disabled={!draft.trim()} onPress={send} />
        <Text style={styles.fine}>{t('cp.message_where')}</Text>
      </View>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  body: { gap: spacing.sm, paddingTop: spacing.sm },
  head: { gap: 4, paddingBottom: spacing.sm },
  h1: { fontSize: 24, fontWeight: '500', color: colors.text, letterSpacing: -0.5 },
  sub: { fontSize: 17, lineHeight: 25, color: colors.textMuted },
  back: { fontSize: 17, fontWeight: '500', color: colors.primary, marginBottom: 4 },
  section: { fontSize: 19, fontWeight: '600', color: colors.text, marginTop: spacing.sm },
  card: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  cardTitle: { fontSize: 17, fontWeight: '600', color: colors.text },
  text: { fontSize: 16, lineHeight: 23, color: colors.textSoft },
  fine: { fontSize: 14, lineHeight: 20, color: colors.textDim },
  qr: { padding: 8, backgroundColor: '#FFFFFF', borderRadius: radius.md },
  code: { fontSize: 30, fontWeight: '700', letterSpacing: 4, color: colors.text, fontVariant: ['tabular-nums'] },
  rowBtns: { flexDirection: 'row', gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  who: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.text },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  pillText: { fontSize: 13, fontWeight: '700' },
  input: { minHeight: 48, borderRadius: radius.md, backgroundColor: colors.inputBg, paddingHorizontal: spacing.md, paddingVertical: 10, fontSize: 16, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { flexBasis: '47%', flexGrow: 1, gap: 2 },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  lineDay: { width: 92, fontSize: 14, lineHeight: 23, color: colors.textMuted },
});
