import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MHeader } from '@/components/maternity/MaternalUI';
import { useToast } from '@/components/Toast';
import { useTranslation } from '@/hooks/useTranslation';
import { askDoctor, fetchDoctorMessages, replyToThread, type DoctorMessage } from '@/api/doctors';
import { ApiError } from '@/api/client';
import { initials, latestTurn, sortThreads } from '@/maternity/messages';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

type Nav = NativeStackNavigationProp<MaternityRootParamList>;

/** Short "Dec 9" or "14:05" for today. */
export function shortWhen(iso: string | null | undefined, language: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(language, { month: 'short', day: 'numeric' });
}

/** The provider's photo when the clinic has uploaded one, else their initials. */
export const Avatar: React.FC<{ name: string | null | undefined; size?: number; photoUrl?: string | null }> = ({ name, size = 44, photoUrl }) => {
  const [failed, setFailed] = useState(false);
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (photoUrl && !failed) {
    return <Image source={{ uri: photoUrl }} style={[styles.avatar, round]} onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors />;
  }
  return <View style={[styles.avatar, round]}>
    <Text style={[styles.avatarText, { fontSize: size * 0.36 }]}>{initials(name)}</Text>
  </View>;
};

/** Loads the patient's conversations whenever the screen comes into view. */
export function useDoctorThreads() {
  const [threads, setThreads] = useState<DoctorMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try {
      setThreads(sortThreads(await fetchDoctorMessages()));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const refresh = useCallback(async () => { setRefreshing(true); await load(); setRefreshing(false); }, [load]);
  return { threads, error, refreshing, refresh, load };
}

/** The Messages tab: conversations with the care team, newest first. */
export const MaternalMessagesScreen: React.FC = () => {
  const { t, language } = useTranslation();
  const navigation = useNavigation<Nav>();
  const { threads, error, refreshing, refresh } = useDoctorThreads();

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <MHeader title={t('maternal.tab.messages')} right={
        <Pressable accessibilityRole="button" accessibilityLabel={t('msg.care_team')} onPress={() => navigation.navigate('CareTeam')} hitSlop={8} style={styles.headerBtn}>
          <MaternalIcon name="team" size={22} color={m.primary} />
        </Pressable>} />
      {threads === null && !error ? <ActivityIndicator color={m.primary} style={{ marginTop: 40 }} /> : null}
      {error ? <MCard><Text style={styles.body}>{t('msg.load_failed')}</Text><MButton title={t('msg.retry')} variant="outline" onPress={refresh} /></MCard> : null}
      {threads && threads.length === 0 ? <MCard style={{ alignItems: 'center', gap: 12 }}>
        <MaternalIcon name="message" size={36} color={m.primary} strokeWidth={1.4} />
        <Text style={styles.cardTitle}>{t('msg.empty_title')}</Text>
        <Text style={[styles.body, { textAlign: 'center' }]}>{t('msg.empty_body')}</Text>
        <MButton title={t('msg.open_care_team')} onPress={() => navigation.navigate('CareTeam')} style={{ alignSelf: 'stretch' }} />
      </MCard> : null}
      {threads?.map(th => {
        const last = latestTurn(th);
        const waiting = th.status !== 'closed' && last.from === 'doctor';
        return <Pressable key={th.id} accessibilityRole="button"
          accessibilityLabel={`${th.doctor ?? t('msg.any_doctor')}. ${last.body}`}
          onPress={() => navigation.navigate('MaternalThread', { id: th.id })}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
          <Avatar name={th.doctor} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={styles.rowTop}>
              <Text style={[styles.rowTitle, waiting && { fontWeight: '800' }]} numberOfLines={1}>{th.doctor ?? t('msg.any_doctor')}</Text>
              <Text style={styles.small}>{shortWhen(last.at, language)}</Text>
            </View>
            <Text style={[styles.body, waiting && { color: m.text }]} numberOfLines={2}>{last.from === 'patient' ? `${t('msg.you')}: ` : ''}{last.body}</Text>
            {th.status === 'closed' ? <Text style={styles.small}>{t('msg.closed')}</Text> : null}
          </View>
          {waiting ? <View style={styles.dot} accessibilityLabel={t('msg.new_reply')} /> : null}
        </Pressable>;
      })}
      <Text style={styles.note}>{t('msg.not_emergency')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

/** One conversation. With only a doctorId it is a new conversation, created on the first send. */
export const MaternalThreadScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'MaternalThread'>> = ({ route, navigation }) => {
  const { t, language } = useTranslation();
  const toast = useToast();
  const [id, setId] = useState<number | undefined>(route.params.id);
  const [thread, setThread] = useState<DoctorMessage | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    if (id === undefined) return;
    try {
      const all = await fetchDoctorMessages();
      setThread(all.find(x => x.id === id) ?? null);
    } catch { /* keep what is shown */ }
  }, [id]);
  useFocusEffect(useCallback(() => {
    void load();
    // No live connection: check for a reply every 30 seconds while the conversation is open.
    const timer = setInterval(() => { void load(); }, 30000);
    return () => clearInterval(timer);
  }, [load]));
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [thread?.thread?.length]);

  const name = thread?.doctor ?? route.params.doctorName ?? t('msg.any_doctor');
  const closed = thread?.status === 'closed';
  const turns = thread?.thread?.length ? thread.thread : thread ? [{ id: 0, from: latestTurn(thread).from, body: thread.body, at: thread.created_at }] : [];

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      if (id === undefined) {
        const res = await askDoctor({ doctorId: route.params.doctorId ?? null, body });
        setId(res.id);
      } else {
        await replyToThread(id, body);
        await load();
      }
      setDraft('');
    } catch (e) {
      const isClosed = e instanceof ApiError && e.status === 409;
      toast.show(isClosed ? t('msg.closed_send') : e instanceof Error ? e.message : t('mobile.alert.try_again'), 'error');
      if (isClosed) void load();
    } finally {
      setSending(false);
    }
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <View style={{ paddingHorizontal: 18 }}>
        <MHeader title={name} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
      </View>
      <ScrollView ref={scroll} contentContainerStyle={styles.chat}>
        {turns.length === 0 ? <Text style={[styles.body, { textAlign: 'center', marginTop: 24 }]}>{t('msg.start_hint', { doctor: name })}</Text> : null}
        {turns.map(turn => {
          const mine = turn.from === 'patient';
          return <View key={`${turn.id}-${turn.at}`} style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
            <Text style={[styles.bubbleText, mine && { color: m.onPrimary }]}>{turn.body}</Text>
            <Text style={[styles.bubbleTime, mine && { color: '#EADCF5' }]}>{shortWhen(turn.at, language)}</Text>
          </View>;
        })}
        {closed ? <Text style={[styles.small, { textAlign: 'center' }]}>{t('msg.closed_note')}</Text> : null}
      </ScrollView>
      {closed ? <View style={styles.composer}>
        <MButton title={t('msg.new_conversation')} style={{ flex: 1 }}
          onPress={() => navigation.replace('MaternalThread', { doctorId: thread?.doctor_id ?? undefined, doctorName: thread?.doctor ?? undefined })} />
      </View> : <View style={styles.composer}>
        <TextInput value={draft} onChangeText={setDraft} placeholder={t('msg.type')} placeholderTextColor={m.textDim}
          accessibilityLabel={t('msg.type')} multiline maxLength={4000} style={styles.input} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('msg.send')} disabled={!draft.trim() || sending} onPress={send}
          style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.5 }]}>
          {sending ? <ActivityIndicator color={m.onPrimary} /> : <MaternalIcon name="chevron" size={20} color={m.onPrimary} strokeWidth={2.6} />}
        </Pressable>
      </View>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingBottom: 32, gap: 10 },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: m.border },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowTitle: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  avatar: { backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700', color: m.primary },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: m.primary },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  body: { fontSize: 14, lineHeight: 20, color: m.textMuted },
  small: { fontSize: 12, lineHeight: 16, color: m.textMuted },
  note: { fontSize: 12, lineHeight: 17, color: m.textMuted, textAlign: 'center', marginTop: 8 },
  chat: { paddingHorizontal: 18, paddingVertical: 12, gap: 8 },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, gap: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: m.primary, borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: m.border, borderBottomLeftRadius: 6 },
  bubbleText: { fontSize: 15, lineHeight: 21, color: m.text },
  bubbleTime: { fontSize: 11, lineHeight: 14, color: m.textMuted, alignSelf: 'flex-end' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: m.border, backgroundColor: '#FFFFFF' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22, backgroundColor: m.backgroundSoft, fontSize: 15, color: m.text },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: m.primary, alignItems: 'center', justifyContent: 'center' },
});
