import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon, type MaternalIconName } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MHeader, MIconTile, MProgress, MSegment } from '@/components/maternity/MaternalUI';
import { useTranslation } from '@/hooks/useTranslation';
import { usePregnancy } from '@/maternity/usePregnancy';
import { formatWeekRange, postpartumWeeks, pregnancyProgress, type PregnancyRecord } from '@/maternity/pregnancy';
import { postpartumStage, stageForWeek, TRIMESTER_NAMES, TRIMESTER_SHORT } from '@/maternity/weekContent';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList, PregnancyTopic } from '@/navigation/MaternityTabs';

type Nav = NativeStackNavigationProp<MaternityRootParamList>;

/** Screens 2 and 9 of the mockup: the pregnancy timeline, and postpartum care behind the same toggle. */
export const MyPregnancyScreen: React.FC = () => {
  const { t } = useTranslation();
  const navigation = useNavigation<Nav>();
  const { pregnancy } = usePregnancy();
  const [view, setView] = useState<'pregnant' | 'postpartum'>(pregnancy?.status ?? 'pregnant');
  useEffect(() => { if (pregnancy) setView(pregnancy.status); }, [pregnancy?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t(view === 'postpartum' ? 'maternal.postpartum_title' : 'maternal.pregnancy_title')} />
      <MSegment label={t('maternal.pregnancy_title')} value={view} onChange={setView}
        options={[{ value: 'pregnant', label: t('maternal.seg_pregnancy') }, { value: 'postpartum', label: t('maternal.seg_postpartum') }]} />
      {!pregnancy ? <MCard style={{ backgroundColor: m.lavenderSoft, borderColor: '#E2D3EA' }}>
        <Text style={styles.cardTitle}>{t('maternal.setup_title')}</Text>
        <Text style={styles.body}>{t('maternal.setup_body')}</Text>
        <MButton title={t('maternal.setup_title')} onPress={() => navigation.navigate('PregnancySetup')} style={{ marginTop: 4 }} />
      </MCard> : view === 'pregnant'
        ? <PregnancyView pregnancy={pregnancy} navigation={navigation} />
        : <PostpartumView pregnancy={pregnancy} navigation={navigation} />}
    </ScrollView>
  </SafeAreaView>;
};

const PregnancyView: React.FC<{ pregnancy: PregnancyRecord; navigation: Nav }> = ({ pregnancy, navigation }) => {
  const { t, language } = useTranslation();
  const p = pregnancyProgress(pregnancy.dueDate);
  if (!p) return null;
  const stage = stageForWeek(p.week);
  const open = (topic: PregnancyTopic) => navigation.navigate('PregnancyTopic', { topic, week: p.week });
  const tiles: { topic: PregnancyTopic; icon: MaternalIconName; label: string; bg: string; color: string }[] = [
    { topic: 'baby', icon: 'mother', label: t('maternal.tile_baby'), bg: m.lavender, color: m.primary },
    { topic: 'symptoms', icon: 'clipboard', label: t('maternal.tile_symptoms'), bg: m.pinkBg, color: m.pink },
    { topic: 'care', icon: 'calendar', label: t('maternal.tile_care'), bg: m.successBg, color: m.successFill },
    { topic: 'education', icon: 'book', label: t('maternal.tile_education'), bg: m.blueBg, color: m.blue },
  ];
  return <>
    <MCard style={styles.weekCard}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text accessibilityRole="header" style={styles.weekBig}>{t('maternal.week_n', { n: p.week })}</Text>
        <Text style={styles.trimester}>{TRIMESTER_NAMES[p.trimester]}</Text>
        <Text style={styles.small}>{formatWeekRange(p.weekStart, p.weekEnd, language)}</Text>
        <Text style={styles.small}>{t('maternal.size', { size: stage.size })}</Text>
      </View>
      <View style={styles.babyArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <MaternalIcon name="mother" size={44} color={m.primary} strokeWidth={1.4} />
      </View>
    </MCard>
    <View style={{ gap: 8 }}>
      <MProgress value={p.progress} label={t('maternal.week_day', { n: p.week, d: p.day })} />
      <Text style={styles.toGo}>{p.weeksToGo > 0 ? t('maternal.weeks_to_go', { n: p.weeksToGo }) : t('maternal.days_to_go')}</Text>
      <Text style={styles.small}>{t('maternal.in_trimester', { trimester: TRIMESTER_SHORT[p.trimester] })}</Text>
    </View>
    {p.overdue ? <MCard style={{ backgroundColor: m.warningBg, borderColor: '#F2DDB0' }}>
      <Text style={styles.body}>{t('maternal.overdue')}</Text>
      <MButton title={t('maternal.given_birth')} variant="outline" onPress={() => navigation.navigate('PregnancySetup', { status: 'postpartum' })} />
    </MCard> : null}
    <View style={styles.tiles}>
      {tiles.map(tile => <Pressable key={tile.topic} accessibilityRole="button" accessibilityLabel={tile.label} onPress={() => open(tile.topic)}
        style={({ pressed }) => [styles.tile, pressed && { opacity: 0.7 }]}>
        <MIconTile name={tile.icon} bg={tile.bg} color={tile.color} />
        <Text style={styles.tileText}>{tile.label}</Text>
      </Pressable>)}
    </View>
    <FocusList storageKey={`week-${p.week}`} items={stage.focus} />
    <Text accessibilityRole="header" style={styles.section}>{t('maternal.learn')}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={`${stage.learnTitle}. ${t('maternal.learn_sub')}`} onPress={() => open('education')}
      style={({ pressed }) => [styles.learn, pressed && { opacity: 0.7 }]}>
      <View style={styles.learnThumb}><MaternalIcon name="book" size={26} color={m.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.cardTitle}>{stage.learnTitle}</Text>
        <Text style={styles.small}>{t('maternal.learn_sub')}</Text>
      </View>
      <MaternalIcon name="chevron" size={16} color={m.textDim} strokeWidth={2} />
    </Pressable>
  </>;
};

const PostpartumView: React.FC<{ pregnancy: PregnancyRecord; navigation: Nav }> = ({ pregnancy, navigation }) => {
  const { t } = useTranslation();
  const weeks = pregnancy.status === 'postpartum' ? postpartumWeeks(pregnancy.deliveryDate) : null;
  if (weeks === null) {
    return <MCard>
      <Text style={styles.body}>{t('maternal.postpartum_hint')}</Text>
      <MButton title={t('maternal.given_birth')} onPress={() => navigation.navigate('PregnancySetup', { status: 'postpartum' })} />
    </MCard>;
  }
  const tiles: { key: string; icon: MaternalIconName; bg: string; color: string; open: () => void }[] = [
    { key: 'maternal.pp_physical', icon: 'pulse', bg: m.pinkBg, color: m.pink, open: () => navigation.navigate('PostpartumTopic', { topic: 'physical' }) },
    { key: 'maternal.pp_mental', icon: 'heart', bg: m.lavender, color: m.primary, open: () => navigation.navigate('WellnessCheckIn') },
    { key: 'maternal.pp_feeding', icon: 'drop', bg: m.blueBg, color: m.blue, open: () => navigation.navigate('PostpartumTopic', { topic: 'feeding' }) },
    { key: 'maternal.pp_appointments', icon: 'calendar', bg: m.successBg, color: m.successFill, open: () => navigation.navigate('Appointments') },
  ];
  return <>
    <MCard style={styles.weekCard}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text accessibilityRole="header" style={styles.ppTitle}>{t('maternal.weeks_postpartum', { n: weeks })}</Text>
        <Text style={styles.small}>{t('maternal.recovery_matters')}</Text>
      </View>
      <View style={styles.babyArt} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <MaternalIcon name="heart" size={40} color={m.primary} strokeWidth={1.6} />
      </View>
    </MCard>
    <View style={styles.tiles}>
      {tiles.map(tile => <Pressable key={tile.key} accessibilityRole="button" accessibilityLabel={t(tile.key)} onPress={tile.open}
        style={({ pressed }) => [styles.tile, pressed && { opacity: 0.7 }]}>
        <MIconTile name={tile.icon} bg={tile.bg} color={tile.color} />
        <Text style={styles.tileText}>{t(tile.key)}</Text>
      </Pressable>)}
    </View>
    <FocusList storageKey={`pp-${weeks}`} items={postpartumStage(weeks).focus} />
    <Pressable accessibilityRole="button" onPress={() => navigation.navigate('PregnancySetup', { status: 'pregnant' })} style={styles.linkHit}>
      <Text style={styles.link}>{t('maternal.back_to_pregnancy')}</Text>
    </Pressable>
  </>;
};

/** "This Week's Focus" with ticks kept on the phone for that week. */
const FocusList: React.FC<{ storageKey: string; items: string[] }> = ({ storageKey, items }) => {
  const { t } = useTranslation();
  const key = `geneorx.maternal.focus.${storageKey}`;
  const [done, setDone] = useState<number[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(key).then(v => setDone(v ? JSON.parse(v) as number[] : [])).catch(() => setDone([]));
  }, [key]);
  const toggle = (i: number) => {
    const next = done.includes(i) ? done.filter(x => x !== i) : [...done, i];
    setDone(next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
  };
  return <MCard>
    <Text accessibilityRole="header" style={styles.section}>{t('maternal.focus')}</Text>
    {items.map((item, i) => {
      const on = done.includes(i);
      return <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={item} onPress={() => toggle(i)} style={styles.focusRow}>
        <View style={[styles.tick, on && styles.tickOn]}>{on ? <MaternalIcon name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : null}</View>
        <Text style={[styles.focusText, on && { color: m.textMuted }]}>{item}</Text>
      </Pressable>;
    })}
  </MCard>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 14 },
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  body: { fontSize: 14, lineHeight: 20, color: m.textMuted },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  weekCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: m.lavenderSoft, borderColor: '#E2D3EA' },
  weekBig: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: m.primary },
  ppTitle: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: m.primary },
  trimester: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  babyArt: { width: 88, height: 88, borderRadius: 44, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  toGo: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: m.text },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexGrow: 1, minHeight: 92, padding: 12, borderRadius: 18, backgroundColor: m.surface, borderWidth: 1, borderColor: m.border, gap: 8 },
  tileText: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: m.text },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#A89DB0', alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: m.successFill, borderColor: m.successFill },
  focusText: { flex: 1, fontSize: 15, lineHeight: 21, color: m.text },
  learn: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, backgroundColor: m.surface, borderWidth: 1, borderColor: m.border },
  learnThumb: { width: 56, height: 56, borderRadius: 14, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  linkHit: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  link: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: m.primary },
});
