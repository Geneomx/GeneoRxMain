import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon, type MaternalIconName } from '@/components/maternity/MaternalIcon';
import { MButton, MCard, MHeader, MIconTile, MSegment } from '@/components/maternity/MaternalUI';
import { AddLabSheet, AddReadingSheet, Sparkline, unitLabel } from '@/components/maternity/MaternalHealthUI';
import { useTranslation } from '@/hooks/useTranslation';
import { useMaternalHealth } from '@/maternity/useMaternalHealth';
import { CHECKIN_SYMPTOMS, glucoseFromMg, weightFromKg, withinRange, type MaternityUnits, type Range, type Vital, type VitalType } from '@/maternity/health';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

type Tab = 'vitals' | 'symptoms' | 'weight' | 'labs';

const META: Record<VitalType, { icon: MaternalIconName; label: string; bg: string; color: string }> = {
  bp: { icon: 'pulse', label: 'mh.bp', bg: m.lavender, color: m.primary },
  hr: { icon: 'heart', label: 'mh.hr', bg: m.pinkBg, color: m.pink },
  weight: { icon: 'scale', label: 'mh.weight', bg: m.blueBg, color: m.blue },
  glucose: { icon: 'drop', label: 'mh.glucose', bg: m.successBg, color: m.successFill },
};

export function formatVital(v: Vital, units: MaternityUnits) {
  if (v.type === 'bp') return `${v.systolic}/${v.diastolic}`;
  if (v.type === 'weight') return String(weightFromKg(v.value ?? 0, units.weight));
  if (v.type === 'glucose') return String(glucoseFromMg(v.value ?? 0, units.glucose));
  return String(v.value);
}

export const formatWhen = (iso: string, locale?: string) =>
  new Date(iso).toLocaleString(locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Screen 3 of the mockup: vitals with trends, symptoms history, weight and labs. */
export const MyHealthScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'MyHealth'>> = ({ navigation }) => {
  const { t, language } = useTranslation();
  const { health, deleteVital, deleteLab } = useMaternalHealth();
  const [tab, setTab] = useState<Tab>('vitals');
  const [range, setRange] = useState<Range>('7d');
  const [adding, setAdding] = useState<VitalType | null>(null);
  const [addingLab, setAddingLab] = useState(false);
  const [open, setOpen] = useState<VitalType | null>(null);
  const vitals = useMemo(() => withinRange(health.vitals, v => v.measuredAt, range), [health.vitals, range]);
  const byType = (type: VitalType) => vitals.filter(v => v.type === type);
  const confirmDelete = (onYes: () => void) => Alert.alert(t('mh.delete_q'), undefined, [
    { text: t('common.cancel'), style: 'cancel' }, { text: t('mh.delete'), style: 'destructive', onPress: onYes },
  ]);

  const vitalCard = (type: VitalType) => {
    const list = byType(type);
    const latest = health.vitals.find(v => v.type === type);
    const meta = META[type];
    const series = [...list].reverse();
    const points = type === 'bp' ? series.map(v => v.systolic ?? 0) : series.map(v => v.value ?? 0);
    const expanded = open === type;
    return <MCard key={type}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : type)}
        accessibilityLabel={`${t(meta.label)}. ${latest ? `${formatVital(latest, health.units)} ${unitLabel(type, health.units)}` : t('mh.no_reading')}`}
        style={styles.vitalTop}>
        <MIconTile name={meta.icon} bg={meta.bg} color={meta.color} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.vitalLabel}>{t(meta.label)}{type === 'glucose' ? ` ${t('mh.glucose_if')}` : ''}</Text>
          {latest ? <>
            <Text style={styles.vitalValue}>{formatVital(latest, health.units)} <Text style={styles.unit}>{unitLabel(type, health.units)}</Text></Text>
            <Text style={styles.small}>{formatWhen(latest.measuredAt, language)}</Text>
          </> : <Text style={styles.small}>{t('mh.no_reading')}</Text>}
        </View>
        <Sparkline points={points} second={type === 'bp' ? series.map(v => v.diastolic ?? 0) : undefined} width={96} height={40} color={meta.color} />
      </Pressable>
      {expanded ? <View style={styles.history}>
        <Text style={styles.sectionSmall}>{t('mh.history')}</Text>
        {list.length ? list.map(v => <View key={v.id} style={styles.histRow}>
          <Text style={[styles.body, { flex: 1 }]}>{formatVital(v, health.units)} {unitLabel(type, health.units)}</Text>
          <Text style={styles.small}>{formatWhen(v.measuredAt, language)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('mh.delete')} ${formatVital(v, health.units)}`} onPress={() => confirmDelete(() => { void deleteVital(v.id); })} style={styles.del}>
            <MaternalIcon name="close" size={16} color={m.textDim} strokeWidth={2} />
          </Pressable>
        </View>) : <Text style={styles.small}>{t('mh.none_in_range')}</Text>}
        <MButton title={t('mh.add_reading')} variant="outline" icon="plus" onPress={() => setAdding(type)} />
      </View> : null}
    </MCard>;
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t('mh.title')} onBack={() => navigation.goBack()} backLabel={t('nav.back')}
        right={<Pressable accessibilityRole="button" accessibilityLabel={t('mh.add_reading')} onPress={() => tab === 'labs' ? setAddingLab(true) : setAdding(tab === 'weight' ? 'weight' : 'bp')} style={styles.plus}>
          <MaternalIcon name="plus" size={22} color={m.primary} strokeWidth={2.2} /></Pressable>} />
      <MSegment label={t('mh.title')} value={tab} onChange={setTab} options={[
        { value: 'vitals', label: t('mh.tab.vitals') }, { value: 'symptoms', label: t('mh.tab.symptoms') },
        { value: 'weight', label: t('mh.tab.weight') }, { value: 'labs', label: t('mh.tab.labs') },
      ]} />
      {tab !== 'labs' ? <View style={styles.rangeRow}>
        {(['7d', '30d', 'all'] as Range[]).map(r => <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: range === r }} onPress={() => setRange(r)}
          style={[styles.rangeChip, range === r && styles.rangeOn]}>
          <Text style={[styles.rangeText, range === r && { color: m.primary, fontWeight: '700' }]}>{t(`mh.range.${r}`)}</Text>
        </Pressable>)}
      </View> : null}

      {tab === 'vitals' ? <>
        {(['bp', 'hr', 'weight', 'glucose'] as VitalType[]).map(vitalCard)}
        <View style={styles.sectionRow}>
          <Text accessibilityRole="header" style={[styles.section, { flex: 1 }]}>{t('mh.devices')}</Text>
          {/* The mockup's Edit link. Device sync comes later, so it explains that for now. */}
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('mh.devices_edit')}, ${t('mh.devices')}`} hitSlop={8} onPress={() => Alert.alert(t('mh.devices'), t('mh.device_soon'))} style={styles.sectionLink}>
            <Text style={styles.sectionLinkText}>{t('mh.devices_edit')}</Text>
          </Pressable>
        </View>
        <MCard style={styles.device}>
          <MIconTile name="pulse" bg={m.segment} color={m.textMuted} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.vitalLabel}>{t('mh.device_bp')}</Text>
            <Text style={styles.small}>{t('mh.device_soon')}</Text>
          </View>
        </MCard>
      </> : tab === 'weight' ? vitalCard('weight') : tab === 'symptoms' ? <SymptomHistory range={range} /> : <>
        {health.labs.length ? health.labs.map(l => <MCard key={l.id} style={styles.labRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.vitalLabel}>{l.name}</Text>
            <Text style={styles.body}>{l.value}{l.unit ? ` ${l.unit}` : ''}</Text>
            <Text style={styles.small}>{l.date}{l.note ? ` · ${l.note}` : ''}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t('mh.delete')} ${l.name}`} onPress={() => confirmDelete(() => { void deleteLab(l.id); })} style={styles.del}>
            <MaternalIcon name="close" size={16} color={m.textDim} strokeWidth={2} />
          </Pressable>
        </MCard>) : <Text style={styles.empty}>{t('mh.labs_empty')}</Text>}
        <MButton title={t('mh.add_lab')} icon="plus" onPress={() => setAddingLab(true)} />
      </>}
    </ScrollView>
    <AddReadingSheet visible={adding !== null} type={adding ?? 'bp'} onClose={() => setAdding(null)}
      onAlert={severity => navigation.navigate(severity === 'urgent' ? 'UrgentHelp' : 'Alerts')} />
    <AddLabSheet visible={addingLab} onClose={() => setAddingLab(false)} />
  </SafeAreaView>;
};

const SymptomHistory: React.FC<{ range: Range }> = ({ range }) => {
  const { t } = useTranslation();
  const { health } = useMaternalHealth();
  const list = withinRange(health.checkins, c => `${c.date}T12:00:00Z`, range);
  if (!list.length) return <Text style={styles.empty}>{t('mh.no_checkins')}</Text>;
  return <>{list.map(c => {
    const symptoms = CHECKIN_SYMPTOMS.filter(k => c.symptoms[k]).map(k => t(`ci.sym.${k}`));
    return <MCard key={c.date}>
      <Text style={styles.vitalLabel}>{c.date}</Text>
      <Text style={styles.body}>{symptoms.length ? symptoms.join(', ') : t('ci.sym.none')}</Text>
      {c.feeling ? <Text style={styles.small}>{t('mh.feeling')}: {t(`ci.feel.${c.feeling}`)}</Text> : null}
      {c.notes ? <Text style={styles.small}>{c.notes}</Text> : null}
    </MCard>;
  })}</>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 12 },
  plus: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  rangeRow: { flexDirection: 'row', gap: 8 },
  rangeChip: { minHeight: 36, minWidth: 56, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: m.border, backgroundColor: m.surface, alignItems: 'center', justifyContent: 'center' },
  rangeOn: { borderColor: m.primary, backgroundColor: m.lavenderSoft },
  rangeText: { fontSize: 14, lineHeight: 19, color: m.textSoft },
  vitalTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vitalLabel: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  vitalValue: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: m.text },
  unit: { fontSize: 13, fontWeight: '500', color: m.textMuted },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  body: { fontSize: 15, lineHeight: 21, color: m.textSoft },
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text, marginTop: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  sectionLinkText: { fontSize: 15, fontWeight: '700', color: m.primary },
  sectionSmall: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: m.text },
  history: { borderTopWidth: 1, borderTopColor: m.border, paddingTop: 10, gap: 6 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40 },
  del: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  device: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  labRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  empty: { fontSize: 15, lineHeight: 22, color: m.textMuted, textAlign: 'center', paddingVertical: 16 },
});
