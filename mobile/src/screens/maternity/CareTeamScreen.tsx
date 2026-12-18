import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MField, MHeader, MIconTile, MRow } from '@/components/maternity/MaternalUI';
import { MSheet } from '@/components/maternity/MaternalHealthUI';
import { QrScannerSheet } from '@/components/maternity/QrScannerSheet';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { claimDoctorCode, fetchCareLinks, normalizeDoctorCode, unlinkDoctor, type CareLink } from '@/api/careLinks';
import { fetchDoctorMessages, setDoctorShare } from '@/api/doctors';
import { threadForDoctor } from '@/maternity/messages';
import { useMaternalCare } from '@/maternity/useMaternalCare';
import { dialable, type Pharmacy } from '@/maternity/care';
import { Avatar } from '@/screens/maternity/MaternalMessagesScreen';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

const ROLE_KEYS: Record<string, string> = { doctor: 'team.role.doctor', nurse: 'team.role.nurse', coordinator: 'team.role.coordinator', pharmacy: 'team.role.pharmacy' };

/** My Care Team: linked doctors with Message, sharing on/off, and adding one by code or QR. */
export const CareTeamScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'CareTeam'>> = ({ navigation }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [links, setLinks] = useState<CareLink[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetchCareLinks();
      setLinks(res.links.filter(l => l.active !== false && l.doctor));
      setError(false);
    } catch { setError(true); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const message = async (link: CareLink) => {
    const doctor = link.doctor!;
    setBusy(link.id);
    try {
      const existing = threadForDoctor(await fetchDoctorMessages(), doctor.id);
      navigation.navigate('MaternalThread', existing ? { id: existing.id } : { doctorId: doctor.id, doctorName: doctor.name });
    } catch {
      navigation.navigate('MaternalThread', { doctorId: doctor.id, doctorName: doctor.name });
    } finally { setBusy(null); }
  };

  const toggleShare = async (link: CareLink, shared: boolean) => {
    setLinks(prev => prev?.map(l => l.id === link.id ? { ...l, shared } : l) ?? prev);
    try { await setDoctorShare(link.doctor!.id, shared); }
    catch (e) {
      setLinks(prev => prev?.map(l => l.id === link.id ? { ...l, shared: !shared } : l) ?? prev);
      toast.show(e instanceof Error ? e.message : t('mobile.alert.try_again'), 'error');
    }
  };

  const remove = (link: CareLink) => Alert.alert(t('team.remove_title', { doctor: link.doctor?.name ?? '' }), t('team.remove_body'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('team.remove'), style: 'destructive', onPress: async () => {
      try {
        if (link.shared) await setDoctorShare(link.doctor!.id, false).catch(() => undefined);
        await unlinkDoctor(link.id);
        void load();
      } catch (e) { toast.show(e instanceof Error ? e.message : t('mobile.alert.try_again'), 'error'); }
    } },
  ]);

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <MHeader title={t('maternal.more.care_team')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} right={
        <Pressable accessibilityRole="button" accessibilityLabel={t('team.add')} onPress={() => setAdding(true)} hitSlop={8} style={styles.headerBtn}>
          <MaternalIcon name="plus" size={24} color={m.primary} strokeWidth={2.2} />
        </Pressable>} />
      {links === null && !error ? <ActivityIndicator color={m.primary} style={{ marginTop: 40 }} /> : null}
      {error ? <MCard><Text style={styles.body}>{t('msg.load_failed')}</Text><MButton title={t('msg.retry')} variant="outline" onPress={refresh} /></MCard> : null}
      {links && links.length === 0 ? <MCard style={{ alignItems: 'center', gap: 12 }}>
        <MaternalIcon name="team" size={36} color={m.primary} strokeWidth={1.4} />
        <Text style={styles.cardTitle}>{t('team.empty_title')}</Text>
        <Text style={[styles.body, { textAlign: 'center' }]}>{t('team.empty_body')}</Text>
      </MCard> : null}
      {links?.map(link => {
        const d = link.doctor!;
        const role = d.specialty || (d.type ? t(ROLE_KEYS[d.type] ?? 'team.role.doctor') : '');
        return <MCard key={link.id} style={{ gap: 12 }}>
          <View style={styles.person}>
            <Avatar name={d.name} size={52} photoUrl={d.photo_url} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.cardTitle}>{d.name}</Text>
              {role ? <Text style={styles.body}>{role}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('team.message_who', { doctor: d.name })} onPress={() => message(link)} style={styles.msgBtn} disabled={busy === link.id}>
              {busy === link.id ? <ActivityIndicator color={m.primary} /> : <>
                <MaternalIcon name="message" size={18} color={m.primary} strokeWidth={2} />
                <Text style={styles.msgText}>{t('team.message')}</Text>
              </>}
            </Pressable>
          </View>
          <View style={styles.shareRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{t('team.share')}</Text>
              <Text style={styles.small}>{t(link.shared ? 'team.share_on' : 'team.share_off')}</Text>
            </View>
            <Switch value={!!link.shared} onValueChange={v => toggleShare(link, v)} accessibilityLabel={t('team.share')}
              trackColor={{ true: m.primary, false: m.borderStrong }} thumbColor="#FFFFFF" />
          </View>
          <Pressable accessibilityRole="button" onPress={() => remove(link)} hitSlop={6} style={{ alignSelf: 'flex-start' }}>
            <Text style={styles.removeText}>{t('team.remove')}</Text>
          </Pressable>
        </MCard>;
      })}
      <MButton title={t('team.add')} icon="plus" variant="outline" onPress={() => setAdding(true)} />
      <PharmacySection />
      <Text style={styles.note}>{t('msg.not_emergency')}</Text>
    </ScrollView>
    <AddDoctorSheet visible={adding} onClose={() => setAdding(false)} onLinked={() => { setAdding(false); void load(); }} />
  </SafeAreaView>;
};

/** The patient's pharmacy, kept as a contact on their record (pharmacies are not GeneoRx accounts, so it is Call, not Message). */
const PharmacySection: React.FC = () => {
  const { t } = useTranslation();
  const toast = useToast();
  const { pharmacy, savePharmacy } = useMaternalCare();
  const [editing, setEditing] = useState(false);
  const phone = dialable(pharmacy?.phone);
  const call = () => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => toast.show(t('ph.cannot_call'), 'error'));
  };
  // A pharmacy is a phone contact, so "Message" opens the phone's own text-message app.
  const message = () => {
    if (!phone) return;
    Linking.openURL(`sms:${phone}`).catch(() => toast.show(t('ph.cannot_message'), 'error'));
  };
  return <>
    <Text accessibilityRole="header" style={styles.section}>{t('team.role.pharmacy')}</Text>
    {pharmacy ? <MCard style={{ gap: 12 }}>
      <View style={styles.person}>
        <MIconTile name="pill" bg={m.successBg} color={m.successFill} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle}>{pharmacy.name}</Text>
          {pharmacy.phone ? <Text style={styles.body}>{pharmacy.phone}</Text> : null}
          {pharmacy.address ? <Text style={styles.small}>{pharmacy.address}</Text> : null}
        </View>
        {phone ? <Pressable accessibilityRole="button" accessibilityLabel={t('ph.message_who', { name: pharmacy.name })} onPress={message} style={styles.msgBtn}>
          <MaternalIcon name="message" size={18} color={m.primary} strokeWidth={2} />
          <Text style={styles.msgText}>{t('team.message')}</Text>
        </Pressable> : null}
      </View>
      {phone ? <Pressable accessibilityRole="button" accessibilityLabel={t('ph.call_who', { name: pharmacy.name })} onPress={call} style={[styles.msgBtn, { alignSelf: 'flex-start' }]}>
        <MaternalIcon name="phone" size={18} color={m.primary} strokeWidth={2} />
        <Text style={styles.msgText}>{t('ph.call')}</Text>
      </Pressable> : null}
      <Pressable accessibilityRole="button" onPress={() => setEditing(true)} hitSlop={6} style={{ alignSelf: 'flex-start' }}>
        <Text style={styles.editText}>{t('ph.edit')}</Text>
      </Pressable>
    </MCard> : <MRow icon="pill" iconBg={m.successBg} iconColor={m.successFill} title={t('ph.add')} subtitle={t('ph.add_sub')} onPress={() => setEditing(true)} />}
    <PharmacySheet visible={editing} pharmacy={pharmacy} onClose={() => setEditing(false)} onSave={async p => { await savePharmacy(p); setEditing(false); }} />
  </>;
};

const PharmacySheet: React.FC<{ visible: boolean; pharmacy: Pharmacy | null; onClose: () => void; onSave: (p: Pharmacy | null) => Promise<void> }> = ({ visible, pharmacy, onClose, onSave }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  React.useEffect(() => {
    if (!visible) return;
    setName(pharmacy?.name ?? ''); setPhone(pharmacy?.phone ?? ''); setAddress(pharmacy?.address ?? ''); setError(null);
  }, [visible, pharmacy]);
  const phoneOk = !phone.trim() || dialable(phone) !== null;

  const save = async (p: Pharmacy | null) => {
    setSaving(true); setError(null);
    try { await onSave(p); }
    catch (e) { setError(e instanceof Error ? e.message : t('mobile.alert.try_again')); }
    finally { setSaving(false); }
  };
  const remove = () => Alert.alert(t('ph.remove_title'), undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('ph.remove'), style: 'destructive', onPress: () => { void save(null); } },
  ]);

  return <MSheet visible={visible} title={t(pharmacy ? 'ph.edit' : 'ph.add')} onClose={onClose}>
    <MField label={t('ph.name')} value={name} onChangeText={setName} maxLength={80} autoCapitalize="words" />
    <MField label={t('ph.phone')} value={phone} onChangeText={setPhone} maxLength={30} keyboardType="phone-pad" />
    {phoneOk ? null : <Text style={styles.error} accessibilityLiveRegion="polite">{t('ph.phone_invalid')}</Text>}
    <MField label={t('ph.address')} value={address} onChangeText={setAddress} maxLength={160} />
    {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    <MButton title={t('ph.save')} loading={saving} disabled={!name.trim() || !phoneOk}
      onPress={() => { void save({ name: name.trim(), phone: phone.trim() || null, address: address.trim() || null }); }} />
    {pharmacy ? <MButton title={t('ph.remove')} variant="outline" onPress={remove} disabled={saving} /> : null}
  </MSheet>;
};

/** Type or scan a doctor's code. Sharing is a separate, explicit choice and starts off. */
const AddDoctorSheet: React.FC<{ visible: boolean; onClose: () => void; onLinked: () => void }> = ({ visible, onClose, onLinked }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [share, setShare] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = normalizeDoctorCode(code).length >= 6;

  const link = async () => {
    setSaving(true); setError(null);
    try {
      const res = await claimDoctorCode(code, share);
      toast.show(t('maternal.linked', { doctor: res.doctor?.name ?? '' }));
      setCode(''); setShare(false);
      onLinked();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('mobile.alert.try_again'));
    } finally { setSaving(false); }
  };

  return <>
    <MSheet visible={visible && !scanning} title={t('team.add')} onClose={onClose}>
      <Text style={styles.body}>{t('team.add_help')}</Text>
      <MField label={t('team.code')} value={code} onChangeText={v => { setCode(v.toUpperCase()); setError(null); }}
        autoCapitalize="characters" autoCorrect={false} maxLength={14} placeholder="ABCD2345" />
      <MButton title={t('maternal.scan_qr')} icon="qr" variant="outline" onPress={() => setScanning(true)} />
      <View style={styles.shareRow}>
        <Text style={[styles.rowTitle, { flex: 1 }]}>{t('maternal.share_with_doctor')}</Text>
        <Switch value={share} onValueChange={setShare} accessibilityLabel={t('maternal.share_with_doctor')} trackColor={{ true: m.primary, false: m.borderStrong }} thumbColor="#FFFFFF" />
      </View>
      <Text style={styles.small}>{t('team.share_explain')}</Text>
      {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
      <MButton title={t('team.link')} onPress={link} disabled={!valid} loading={saving} />
    </MSheet>
    <QrScannerSheet visible={scanning} onClose={() => setScanning(false)} onCode={c => { setCode(c); setScanning(false); }} />
  </>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingBottom: 32, gap: 12 },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  rowTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  body: { fontSize: 14, lineHeight: 20, color: m.textMuted },
  small: { fontSize: 12, lineHeight: 17, color: m.textMuted },
  note: { fontSize: 12, lineHeight: 17, color: m.textMuted, textAlign: 'center' },
  msgBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 22, backgroundColor: m.lavender },
  msgText: { fontSize: 14, fontWeight: '700', color: m.primary },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text, marginTop: 8 },
  editText: { fontSize: 13, fontWeight: '700', color: m.primary, paddingVertical: 6 },
  removeText: { fontSize: 13, fontWeight: '600', color: m.danger, paddingVertical: 6 },
  error: { fontSize: 13, lineHeight: 18, color: m.danger },
});
