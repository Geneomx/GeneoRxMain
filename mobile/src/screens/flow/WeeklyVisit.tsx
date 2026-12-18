// Weekly visit: Confirm medications, Symptom check-in, Quick wellbeing check, Updated insights, Symptom trend, Doctor-ready report.
// The answers are saved as one check-in when the wellbeing step is finished.

import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import * as Crypto from 'expo-crypto';
import { useNavigation } from '@react-navigation/native';
import { AppText as Text } from '@/components/AppText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { SnapshotPreview } from '@/components/SnapshotPreview';
import { SummaryPreviewContent } from '@/components/SummaryPreviewContent';
import { useToast } from '@/components/Toast';
import { track } from '@/api/analytics';
import type { CheckIn } from '@/types/api';
import { useWizard } from '@/store/WizardContext';
import { useMedCatalog } from '@/store/MedCatalogContext';
import { useFlow, type MedChange, type WellbeingKey } from '@/store/FlowContext';
import { useTranslation } from '@/hooks/useTranslation';
import { isoFromCalendarDate, todayISO } from '@/wizard/calendarDate';
import { buildCheckinRecord, createCheckinForm } from '@/wizard/checkinEditor';
import { claimsForSelectedMeds, computeNutrientScores, latestCheckin } from '@/wizard/engine';
import { lastSeverity, symptomSeries, symptomTrend, weeklyHighlights } from '@/wizard/flowInsights';
import { downloadDoctorReport, downloadSummaryReport } from '@/wizard/reports';
import { upsertCheckin } from '@/wizard/sync';
import { trackingSummaryForRange } from '@/wizard/trackingReport';
import type { SymptomChange } from '@/wizard/types';
import { colors } from '@/theme';
import { FlowButton, FlowCard, FlowPage, IconBadge, RadioCard, RatingLine, Slider10, flowColors, ui } from './FlowUI';
import { MedsEditor, SymptomsEditor } from './FirstVisit';

/* ------------------------------------------------------------------ 2. confirm medicines */

const MED_CHANGES: MedChange[] = ['none', 'dose', 'added', 'stopped'];

export const ConfirmMedsPage: React.FC = () => {
  const flow = useFlow();
  const { t } = useTranslation();
  const choice = flow.weekly.medChange;
  return <FlowPage title={t('flow.confirm_title')} sub={t('flow.confirm_sub')} primary={{ title: t('flow.continue'), disabled: !choice, onPress: () => { flow.next(); } }}>
    <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
      {MED_CHANGES.map(id => <RadioCard key={id} title={t('flow.confirm_' + id)} detail={t(`flow.confirm_${id}_sub`)} selected={choice === id} onPress={() => flow.setWeekly(draft => ({ ...draft, medChange: id }))} />)}
    </View>
    {choice && choice !== 'none' ? <View style={{ gap: 12 }}><Text style={ui.label}>{t('flow.confirm_update')}</Text><MedsEditor /></View> : null}
  </FlowPage>;
};

/* ------------------------------------------------------------------ 3. symptom check-in */

const CHOICES: Array<{ value: SymptomChange; label: string; icon: AppIconName; tone: 'good' | 'flat' | 'bad' }> = [
  { value: 'Slightly better', label: 'flow.check_better', icon: 'up', tone: 'good' },
  { value: 'No change', label: 'flow.check_same', icon: 'equal', tone: 'flat' },
  { value: 'Worse', label: 'flow.check_worse', icon: 'downArrow', tone: 'bad' },
];

export const SymptomCheckPage: React.FC = () => {
  const flow = useFlow();
  const { state } = useWizard();
  const { t } = useTranslation();
  const names = state.symptoms.selected;
  const { changes, severities } = flow.weekly;
  const setChange = (symptom: string, value: SymptomChange) => flow.setWeekly(draft => {
    const before = lastSeverity(state.checkins, symptom);
    // "Same" with no new rating keeps last time's severity, because that is what the answer says.
    const keep = value === 'No change' && draft.severities[symptom] === undefined && before !== null;
    return { ...draft, changes: { ...draft.changes, [symptom]: value }, severities: keep ? { ...draft.severities, [symptom]: before } : draft.severities };
  });
  const setSeverity = (symptom: string, value: number) => flow.setWeekly(draft => ({ ...draft, severities: { ...draft.severities, [symptom]: value } }));
  return <FlowPage title={t('flow.check_title')} sub={t('flow.check_sub')} primary={{ title: t('flow.continue'), onPress: () => { flow.next(); } }}>
    {names.length ? names.map(symptom => {
      const severity = severities[symptom] ?? null;
      return <View key={symptom} style={{ gap: 8 }}>
        <Text style={styles.symptom}>{symptom}</Text>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {CHOICES.map(choice => {
            const on = changes[symptom] === choice.value;
            const tint = on ? colors.onPrimary : choice.tone === 'bad' ? flowColors.coral : choice.tone === 'good' ? flowColors.teal : flowColors.ink;
            return <Pressable key={choice.value} accessibilityRole="radio" accessibilityLabel={`${symptom}: ${t(choice.label)}`} accessibilityState={{ selected: on }} onPress={() => setChange(symptom, choice.value)}
              style={({ pressed }) => [styles.choice, choice.tone === 'good' && styles.choiceGood, choice.tone === 'bad' && styles.choiceBad, on && (choice.tone === 'bad' ? styles.choiceBadOn : styles.choiceOn), pressed && { opacity: 0.7 }]}>
              <AppIcon name={choice.icon} size={18} color={tint} />
              <Text style={[styles.choiceText, { color: tint }]}>{t(choice.label)}</Text>
            </Pressable>;
          })}
        </View>
        <View style={ui.ratingHead}>
          <Text style={[ui.rowDetail, { flex: 1 }]}>{t('flow.check_severity')}</Text>
          <Text style={ui.ratingValue}>{severity === null ? '—' : severity}<Text style={ui.ratingOutOf}> / 10</Text></Text>
        </View>
        <Slider10 label={`${symptom}. ${t('flow.check_severity')}`} value={severity} onChange={value => setSeverity(symptom, value)} />
      </View>;
    }) : <><Text style={ui.rowDetail}>{t('flow.check_none')}</Text><SymptomsEditor /></>}
  </FlowPage>;
};

/* ------------------------------------------------------------------ 4. quick wellbeing check */

const QUICK: Array<{ key: WellbeingKey; icon: AppIconName; label: string }> = [
  { key: 'energy', icon: 'bolt', label: 'flow.wellbeing_energy' },
  { key: 'mood', icon: 'smile', label: 'flow.wellbeing_mood' },
  { key: 'sleep', icon: 'bed', label: 'flow.wellbeing_sleep' },
  { key: 'focus', icon: 'focus', label: 'flow.wellbeing_focus' },
];
const MOOD_SYMPTOM = /mood|anxi|depress|irritab|stress|low spirits/i;

export const QuickWellbeingPage: React.FC = () => {
  const flow = useFlow();
  const { state, savePayload } = useWizard();
  const { t } = useTranslation();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // "Targeted": mood is asked only when a mood-related symptom is being tracked.
  const asked = QUICK.filter(item => item.key !== 'mood' || state.symptoms.selected.some(name => MOOD_SYMPTOM.test(name)));
  const previous = latestCheckin(state)?.wellbeing;
  const start = (key: WellbeingKey): number | null => {
    const value = previous?.[key] ?? state.wellbeingBaseline[key];
    return typeof value === 'number' ? value : null;
  };
  const valueOf = (key: WellbeingKey) => flow.weekly.wellbeing[key] ?? start(key);

  const save = async () => {
    if (saving) return;
    const dateISO = isoFromCalendarDate(todayISO());
    if (!dateISO) return;
    const clientId = flow.weekly.clientId || Crypto.randomUUID();
    flow.setWeekly(draft => ({ ...draft, clientId }));
    const names = state.symptoms.selected;
    const wellbeing = { energy: null, mood: null, sleep: null, focus: null, ...Object.fromEntries(asked.map(item => [item.key, valueOf(item.key)])) };
    const record = buildCheckinRecord({ ...createCheckinForm(null), changes: flow.weekly.changes, severities: flow.weekly.severities, wb: wellbeing }, {
      clientId, dateISO, names, supplements: state.plan.recommendedSupplements, monthlyDue: false,
    });
    setSaving(true); setFailed(false);
    try {
      const outcome = await savePayload({ checkins: upsertCheckin(state.checkins, record) as unknown as CheckIn[] });
      if (outcome === 'pending') toast.show(t('flow.save_synced_later'));
      track('checkin_saved', { index: state.checkins.length + 1, adherencePct: null, symptoms: record.symptoms.items.length });
      flow.next();
    } catch { setFailed(true); }
    finally { setSaving(false); }
  };

  return <FlowPage title={t('flow.quick_title')} sub={t('flow.quick_sub')} busy={saving} notice={failed ? t('flow.save_failed') : null}
    primary={{ title: t('flow.continue'), loading: saving, onPress: () => { void save(); } }}>
    <View style={{ gap: 18 }}>
      {asked.map(item => <RatingLine key={item.key} icon={item.icon} label={t(item.label)} value={valueOf(item.key)}
        onChange={value => flow.setWeekly(draft => ({ ...draft, wellbeing: { ...draft.wellbeing, [item.key]: value } }))} />)}
    </View>
  </FlowPage>;
};

/* ------------------------------------------------------------------ 5. updated insights */

export const UpdatedInsightsPage: React.FC = () => {
  const flow = useFlow();
  const { state } = useWizard();
  const { catalog } = useMedCatalog();
  const { t } = useTranslation();
  const highlights = useMemo(() => weeklyHighlights(state.checkins), [state.checkins]);
  const ongoing = useMemo(() => {
    const claims = claimsForSelectedMeds(state, catalog);
    return computeNutrientScores(state, catalog).slice(0, 3).map(([nutrient]) => ({
      nutrient, medications: [...new Set(claims.filter(claim => claim.nutrient === nutrient).map(claim => claim.medName))],
    }));
  }, [state.meds, catalog]);
  return <FlowPage title={t('flow.updated_title')} sub={t('flow.updated_sub')} primary={{ title: t('flow.continue'), onPress: () => { flow.next(); } }}>
    {highlights.map((row, index) => {
      const good = row.kind === 'better' || row.kind === 'first';
      const title = t(row.kind === 'better' ? 'flow.updated_better' : row.kind === 'worse' ? 'flow.updated_worse' : row.kind === 'first' ? 'flow.updated_first' : 'flow.updated_same');
      const body = row.kind === 'better' || row.kind === 'worse'
        ? t(`flow.updated_${row.kind}_${row.percent === null ? 'plain' : 'body'}`, { symptom: row.symptom.toLowerCase(), percent: row.percent ?? 0 })
        : t(row.kind === 'first' ? 'flow.updated_first_body' : 'flow.updated_same_body');
      return <FlowCard key={index} tone={row.kind === 'worse' ? 'coral' : good ? 'mint' : 'plain'} style={[ui.row, { alignItems: 'flex-start' }]}>
        <IconBadge name={row.kind === 'worse' ? 'info' : good ? 'check' : 'equal'} tone={row.kind === 'worse' ? 'coral' : 'white'} size={32} />
        <View style={{ flex: 1, gap: 2 }}><Text style={ui.rowTitle}>{title}</Text><Text style={ui.rowDetail}>{body}</Text></View>
      </FlowCard>;
    })}
    {ongoing.length ? <>
      <Text style={[ui.label, { color: flowColors.coral }]}>{t('flow.updated_ongoing')}</Text>
      {ongoing.map(row => <FlowCard key={row.nutrient} tone="coral" style={[ui.row, { alignItems: 'flex-start' }]}>
        <IconBadge name="leaf" tone="coral" size={36} />
        <View style={{ flex: 1, gap: 2 }}><Text style={ui.rowTitle}>{row.nutrient}</Text><Text style={ui.rowDetail}>{t('flow.updated_ongoing_body', { medications: row.medications.join(', ') })}</Text></View>
      </FlowCard>)}
    </> : null}
    <Text style={ui.rowDetail}>{t('flow.disclaimer')}</Text>
  </FlowPage>;
};

/* ------------------------------------------------------------------ 6. symptom trend */

const CHART_HEIGHT = 190;
const PAD = { left: 30, right: 14, top: 12, bottom: 26 };

/** A severity line with a soft fill under it, 0 to 10, one dot per rated check-in. */
export const SeverityChart: React.FC<{ points: Array<{ time: number; value: number }>; language: string }> = ({ points, language }) => {
  const [width, setWidth] = useState(0);
  const inner = Math.max(1, width - PAD.left - PAD.right), tall = CHART_HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (points.length === 1 ? inner / 2 : (index / (points.length - 1)) * inner);
  const y = (value: number) => PAD.top + (1 - value / 10) * tall;
  const line = points.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ');
  const area = points.length > 1 ? `${line} L${x(points.length - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z` : '';
  const date = (time: number) => { try { return new Date(time).toLocaleDateString(language, { month: 'short', day: 'numeric' }); } catch { return ''; } };
  // At most five date labels, always including the first and the last.
  const every = Math.max(1, Math.ceil(points.length / 5));
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{ height: CHART_HEIGHT }} accessible accessibilityRole="image"
    accessibilityLabel={points.map(point => `${date(point.time)}: ${point.value}`).join(', ')}>
    {width ? <Svg width={width} height={CHART_HEIGHT}>
      {[0, 2, 4, 6, 8, 10].map(tick => <React.Fragment key={tick}>
        <Line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke={flowColors.line} strokeWidth={1} />
        <SvgText x={PAD.left - 8} y={y(tick) + 4} fontSize={12} fill={flowColors.muted} textAnchor="end">{tick}</SvgText>
      </React.Fragment>)}
      {area ? <Path d={area} fill={flowColors.teal} opacity={0.14} /> : null}
      {points.length > 1 ? <Path d={line} stroke={flowColors.teal} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
      {points.map((point, index) => <Circle key={index} cx={x(index)} cy={y(point.value)} r={4.5} fill="#FFFFFF" stroke={flowColors.teal} strokeWidth={2.5} />)}
      {points.map((point, index) => index % every === 0 || index === points.length - 1 ? <SvgText key={`d${index}`} x={x(index)} y={CHART_HEIGHT - 6} fontSize={12} fill={flowColors.muted} textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}>{date(point.time)}</SvgText> : null)}
    </Svg> : null}
  </View>;
};

/** Symptom chips, the chart of the picked symptom, and its change as one big number. */
export const SymptomTrendPanel: React.FC = () => {
  const { state } = useWizard();
  const { t, language } = useTranslation();
  const names = useMemo(() => [...new Set([...state.symptoms.selected, ...state.checkins.flatMap(record => record.symptoms.items.map(item => item.symptom))])], [state.symptoms.selected, state.checkins]);
  const [picked, setPicked] = useState('');
  const active = names.includes(picked) ? picked : names.find(name => symptomSeries(state.checkins, name).length > 1) || names[0];
  if (!active) return <FlowCard><Text style={ui.rowDetail}>{t('flow.trend_none')}</Text></FlowCard>;
  const points = symptomSeries(state.checkins, active);
  const trend = symptomTrend(state.checkins, active);
  const down = !!trend && trend.to < trend.from, up = !!trend && trend.to > trend.from;
  return <View style={{ gap: 14 }}>
    <View style={styles.chips} accessibilityRole="tablist">
      {names.map(name => <Pressable key={name} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: name === active }} onPress={() => setPicked(name)} style={[styles.chip, name === active && styles.chipOn]}>
        <Text style={[styles.chipText, name === active && { color: colors.onPrimary }]}>{name}</Text>
      </Pressable>)}
    </View>
    {points.length ? <SeverityChart points={points} language={language} /> : null}
    {trend ? <FlowCard tone={up ? 'coral' : 'mint'} style={{ alignItems: 'center', gap: 2 }}>
      <Text style={[styles.big, { color: up ? flowColors.coral : flowColors.teal }]}>{trend.percent === null || (!down && !up) ? t('flow.trend_same') : t(down ? 'flow.trend_down' : 'flow.trend_up', { percent: Math.abs(trend.percent) })}</Text>
      <Text style={ui.rowTitle}>{t('flow.trend_caption', { symptom: active })}</Text>
      <Text style={ui.rowDetail}>{t('flow.trend_span', { count: trend.count })}</Text>
    </FlowCard> : <FlowCard><Text style={ui.rowDetail}>{t('flow.trend_empty')}</Text></FlowCard>}
  </View>;
};

export const SymptomTrendPage: React.FC = () => {
  const flow = useFlow();
  const { t } = useTranslation();
  return <FlowPage title={t('flow.trend_title')} primary={{ title: t('flow.continue'), onPress: () => { flow.next(); } }}><SymptomTrendPanel /></FlowPage>;
};

/* ------------------------------------------------------------------ 7. doctor-ready report */

/** The checklist and the two report buttons. Also the top of the Report tab. */
export const ReportPanel: React.FC = () => {
  const { state } = useWizard();
  const { catalog } = useMedCatalog();
  const { t, language } = useTranslation();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [preview, setPreview] = useState(false);
  const summary = useMemo(() => trackingSummaryForRange(state, 'all', t, catalog), [state, t, catalog]);
  // Same as the website's "Save as PDF": the doctor report for the latest check-in.
  // Before any check-in there is nothing to report on there, so the app saves the baseline record instead.
  const pdf = () => {
    if (exporting) return;
    setExporting(true);
    const job = state.checkins.length
      ? downloadDoctorReport(state, t, state.checkins.length - 1, catalog, language)
      : downloadSummaryReport(summary.text, summary.period.label, t, language);
    void job.then(ok => { if (!ok) toast.show(t('toast.report_failed'), 'error'); }).finally(() => setExporting(false));
  };
  // The popup's Print keeps the text on screen and the PDF the same, like the website's Print.
  const printRecord = () => {
    if (exporting) return;
    setExporting(true);
    void downloadSummaryReport(summary.text, summary.period.label, t, language).then(ok => { if (!ok) toast.show(t('toast.report_failed'), 'error'); }).finally(() => setExporting(false));
  };
  const share = () => { void Share.share({ title: t('parity.record_title'), message: summary.text }).catch(() => undefined); };
  return <View style={{ gap: 16 }}>
    <View style={{ gap: 12 }}>
      {[1, 2, 3, 4, 5].map(index => <View key={index} style={[ui.row, { gap: 10 }]}><AppIcon name="check" size={20} color={flowColors.teal} /><Text style={[ui.body, { flex: 1 }]}>{t('flow.report_item_' + index)}</Text></View>)}
    </View>
    <FlowButton title={t('flow.report_pdf')} icon="download" loading={exporting} onPress={pdf} />
    {/* Like the website's "Share for review": the record opens first, with Copy, Print and Share. */}
    <FlowButton title={t('flow.report_share')} icon="share" variant="outline" onPress={() => setPreview(true)} />
    <SnapshotPreview visible={preview} text={summary.text} title={t('app.snapshot_title')} subtitle={summary.period.label} onClose={() => setPreview(false)} onShare={share}
      quickActions={{ copy: true, print: { title: t('app.snapshot_print'), loading: exporting, onPress: printRecord } }} actions={[]}>
      <SummaryPreviewContent key={String(preview)} fullText={summary.text} checkins={summary.filtered.checkins} hideStory />
    </SnapshotPreview>
  </View>;
};

export const ReportPage: React.FC = () => {
  const flow = useFlow();
  const navigation = useNavigation();
  const { t } = useTranslation();
  useEffect(() => { track('wizard_completed'); }, []);
  return <FlowPage title={t('flow.report_title')} sub={t('flow.report_sub')}
    secondary={{ title: t('flow.report_finish'), onPress: () => { flow.close(); navigation.navigate('Home' as never); } }}>
    <ReportPanel />
  </FlowPage>;
};

const styles = StyleSheet.create({
  symptom: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: flowColors.ink },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: flowColors.line, backgroundColor: '#F4F7F7', alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6 },
  choiceGood: { backgroundColor: flowColors.mint, borderColor: flowColors.mintBorder },
  choiceBad: { backgroundColor: flowColors.coralBg, borderColor: flowColors.coralBorder },
  choiceOn: { backgroundColor: flowColors.teal, borderColor: flowColors.teal },
  choiceBadOn: { backgroundColor: flowColors.coral, borderColor: flowColors.coral },
  choiceText: { fontSize: 14, lineHeight: 18, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: '#EEF2F3', alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: flowColors.teal },
  chipText: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: flowColors.ink },
  big: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
