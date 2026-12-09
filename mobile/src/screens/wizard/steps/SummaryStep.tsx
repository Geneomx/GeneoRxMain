import React, { useMemo, useState } from 'react';
import { Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText as Text } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ScoreRow } from '@/components/ScoreRow';
import { ReportDownloadRow } from '@/components/ReportDownloadRow';
import { Input } from '@/components/Input';
import { EditorSheet } from '@/components/RefinedUI';
import { SnapshotPreview } from '@/components/SnapshotPreview';
import { SummaryPreviewContent } from '@/components/SummaryPreviewContent';
import { TrackingExplanation } from '@/components/TrackingExplanation';
import { SummaryReadingHelp } from '@/components/SummaryReadingHelp';
import { useReportSpeech } from '@/hooks/useReportSpeech';
import { useToast } from '@/components/Toast';
import { useWizard } from '@/store/WizardContext';
import { useMedCatalog } from '@/store/MedCatalogContext';
import { useTranslation } from '@/hooks/useTranslation';
import { summaryBasis, type ReviewRange } from '@/wizard/reviewData';
import { generateDynamicHealthStory, trackingSummaryForRange } from '@/wizard/trackingReport';
import { computeBodySystemsView, computeContraindications, computeDrugInteractions, computeInsightEngine, computeMedicationCompletion, computeMedicationSuccessPrediction, computeWeeklyHealthScore, detectHealthPatterns, fmtDate, latestCheckin, safetyFlags } from '@/wizard/engine';
import { adherenceLabel, medicationAdherence } from '@/wizard/medicationTracking';
import { localHasMeaningfulData } from '@/wizard/sync';
import { useAuth } from '@/auth/AuthContext';
import { downloadSummaryReport } from '@/wizard/reports';
import { FinePrint } from '@/screens/wizard/ui';
import { colors } from '@/theme';
import { useSetup } from '@/store/SetupContext';
import { adjacentSetupStep, type SetupStep } from '@/wizard/setupFlow';

export const SummaryStep: React.FC = () => {
  const { state, setStep, savePayload } = useWizard();
  const setup = useSetup();
  const go = (step: SetupStep) => { if (setup.active) void setup.begin(step); else setStep(step); };
  const { catalog } = useMedCatalog();
  const { t, language } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const toast = useToast();
  const { isGuest, signOut, user } = useAuth();
  const prevStep = adjacentSetupStep(8, isGuest, -1);
  /* The website's snapshot has no range picker; it always covers every check-in. */
  const range: ReviewRange = 'all';
  const [previewOpen, setPreviewOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [readingHelp, setReadingHelp] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const summary = useMemo(() => trackingSummaryForRange(state, range, t, catalog), [state, range, t, catalog]);
  const speech = useReportSpeech(summary.text, language, previewOpen, () => toast.show(t('assist.speech_error'), 'error'));
  const story = useMemo(() => generateDynamicHealthStory(state, t, catalog), [state, t, catalog]);
  const insight = useMemo(() => computeInsightEngine(state, t, catalog), [state, t, catalog]);
  const success = computeMedicationSuccessPrediction(state, t);
  const medNames = state.meds.map(med => catalog.find(entry => entry.id === med.medId)?.name || med.medId);
  const weekly = useMemo(() => computeWeeklyHealthScore(state), [state]);
  const completion = useMemo(() => computeMedicationCompletion(state), [state]);
  const systems = useMemo(() => computeBodySystemsView(state), [state]);
  const flags = safetyFlags(state, t);
  const patterns = detectHealthPatterns(state, t);
  const interactions = computeDrugInteractions(state, t);
  const cautions = computeContraindications(state, t);
  const newest = latestCheckin(state);
  const openEditor = () => { setDraft(summary.edited || summary.overview); setEditing(true); };
  let periodLabel = summary.period.label;
  try {
    const from = new Date(summary.period.from), to = new Date(summary.period.to);
    const currentYear = new Date().getFullYear();
    const formatter = new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', ...(from.getFullYear() !== currentYear || to.getFullYear() !== currentYear ? { year: 'numeric' as const } : {}) });
    periodLabel = typeof formatter.formatRange === 'function' ? formatter.formatRange(from, to) : `${formatter.format(from)} – ${formatter.format(to)}`;
  } catch { /* Retain the full recorded period if localized formatting is unavailable. */ }
  const saveOverview = async (reset = false) => {
    if (!reset && !draft.trim()) return;
    setSaving(true);
    try {
      const outcome = await savePayload({ portal_state: {
        summaryOverview: { ...state.summaryOverview, [range]: reset ? '' : draft.trim() },
        summaryOverviewBasis: { ...state.summaryOverviewBasis, [range]: summaryBasis(state, range) },
      } });
      setEditing(false); toast.show(t('tracking.saved.' + outcome));
    } catch (error) { toast.show(error instanceof Error ? error.message : t('mobile.alert.try_again'), 'error'); }
    finally { setSaving(false); }
  };
  /* Same order and rows as the website's Summary step (renderSummaryTab): story, the three scores, then one dashboard list. */
  const dashboard = [
    { key: 'account', label: t('summary.account_label'), value: `${state.account.email || user?.email || t('common.guest')} • Consent: ${t(state.account.consent ? 'sidebar.consent_yes' : 'sidebar.consent_no')}` },
    { key: 'meds', label: t('summary.medications'), value: medNames.length ? medNames.join(', ') : t('summary.no_meds_added') },
    { key: 'symptoms', label: t('summary.symptoms_field'), value: state.symptoms.selected.length ? state.symptoms.selected.join(', ') : t('summary.no_symptoms_selected') },
    { key: 'flags', label: t('sidebar.safety_flags'), value: flags.length ? flags.join(', ') : t('summary.none') },
    { key: 'success', label: t('summary.success_prediction_full'), strong: `${success.score}% • ${success.level}`, value: success.reason },
    { key: 'pattern', label: t('summary.detected_pattern'), strong: patterns[0]?.title, value: patterns.length ? patterns[0].note : t('summary.no_pattern_detected') },
    { key: 'interactions', label: t('summary.drug_interactions'), value: interactions.length ? interactions.map(item => item.title).join(', ') : t('summary.no_interactions') },
    { key: 'cautions', label: t('summary.contraindications'), value: cautions.length ? cautions.map(item => item.title).join(', ') : t('summary.no_contraindications') },
    { key: 'insight', label: t('summary.insight_summary'), strong: insight.summary, value: insight.meaning },
    { key: 'latest', label: t('summary.latest_checkin'), value: newest ? `${fmtDate(newest.dateISO)} • ${t('sidebar.adherence')} ${adherenceLabel(medicationAdherence(newest), t('checkin.not_answered'))}` : t('sidebar.no_checkins') },
  ];
  return <View style={{ gap: 16 }}>
    <View style={[styles.panel, styles.story]}>
      <Text accessibilityRole="header" style={styles.panelTitle}>{t('summary.health_story_title')}</Text>
      <Text style={styles.storySub}>{t('summary.health_story_sub')}</Text>
      <FinePrint>{t('summary.health_story_lead')}</FinePrint>
      <Text style={styles.storyText}>{story}</Text>
      <Button title={t('progress.snapshot_btn')} onPress={() => setPreviewOpen(true)} />
      <Button title={t('results.insight_btn')} onPress={() => setAiOpen(true)} />
    </View>
    <View style={styles.panel}>
      {/* The three scores come from the person's own answers; an empty one shows a dash and why, never a zero. */}
      <ScoreRow title={t('home.score.week')} description={t('home.score.week_desc')} value={weekly.score} unit={t('home.score.out_of_100')} tint={colors.primary} emptyReason={t('home.score.week_empty')} delta={typeof weekly.delta === 'number' && weekly.delta > 0 ? `▲ ${weekly.delta}` : null} onPress={() => go(6)} />
      <ScoreRow title={t('home.score.completion')} description={t('home.score.completion_desc')} value={completion.score} unit={t('home.score.out_of_100')} tint={colors.violet} answered={t('home.score.answered', { n: completion.answered, total: completion.total })} emptyReason={t('home.score.completion_empty')} onPress={() => go(6)} />
      <ScoreRow title={t('home.score.systems')} description={t('home.score.systems_desc')} value={systems.average} unit={t('home.score.out_of_10')} tint={colors.amber} answered={t('home.score.answered', { n: systems.answered, total: systems.total })} emptyReason={t('home.score.systems_empty')} onPress={() => go(6)} />
      <FinePrint>{t('home.score.self_reported')}</FinePrint>
      {/* The website's report row under the scores (renderHomeScores): latest check-in as a PDF, shown only once a check-in exists. */}
      <ReportDownloadRow />
    </View>
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.panelTitle}>{t('summary.dashboard_title')}</Text>
      <FinePrint>{t('summary.dashboard_sub')}</FinePrint>
      {dashboard.map(row => <View key={row.key} style={styles.dashRow}><Text style={styles.dashLabel}>{row.label}</Text>{row.strong ? <Text style={[styles.dashValue, { fontWeight: '600' }]}>{row.strong}</Text> : null}<Text style={styles.dashValue}>{row.value}</Text></View>)}
      {isGuest && localHasMeaningfulData(state) ? <View style={[styles.panel, styles.soft]}>
        <Text accessibilityRole="header" style={styles.panelTitle}>{t('save_account.summary_title')}</Text>
        <FinePrint>{t('save_account.summary_sub')}</FinePrint>
        {/* For a guest, signOut() clears the placeholder token and returns to the sign-in / create-account screen. */}
        <Button title={t('save_account.summary_btn')} onPress={() => { void signOut(); }} />
      </View> : null}
    </View>
    {/* Same exit row as the website's summaryExitButtons(): Back to the previous step, and Logout for a signed-in (non-guest) account. */}
    <View style={styles.exitRow}>
      {prevStep !== null ? <Button title={t('nav.back')} variant="ghost" style={{ flex: 1 }} onPress={() => go(prevStep)} /> : null}
      {!isGuest ? <Button title={t('portal.logout')} style={{ flex: 1 }} onPress={() => { void signOut(); }} /> : null}
    </View>
    <EditorSheet visible={aiOpen} title={t('review.ai_explanation')} onClose={() => setAiOpen(false)}><TrackingExplanation range={range} /></EditorSheet>
    <EditorSheet visible={readingHelp} title={t('assist.explain_terms')} onClose={() => setReadingHelp(false)}><SummaryReadingHelp /></EditorSheet>
    <EditorSheet visible={editing} title={t('polish.edit_text')} onClose={() => { if (!saving) setEditing(false); }} footer={<Button title={t('tracking.save_details')} loading={saving} disabled={!draft.trim()} onPress={() => { void saveOverview(); }} />}>
      <FinePrint>{t('polish.edit_help')}</FinePrint>
      {summary.stale ? <FinePrint>{t('polish.edited_stale')}</FinePrint> : null}
      <Input label={t('polish.summary_text')} value={draft} onChangeText={setDraft} multiline scrollEnabled style={{ height: 180, textAlignVertical: 'top' }} maxLength={2000} />
      <Button title={t('parity.use_generated')} disabled={saving} variant="ghost" onPress={() => { void saveOverview(true); }} />
    </EditorSheet>
    <SnapshotPreview visible={previewOpen} text={summary.text} title={t('app.snapshot_title')} quickActions={{ copy: true, print: { title: t('app.snapshot_print'), loading: exporting, onPress: () => { if (exporting) return; setExporting(true); void downloadSummaryReport(summary.text, summary.period.label, t, language).then(ok => { if (!ok) toast.show(t('toast.report_failed'), 'error'); }).finally(() => setExporting(false)); } } }} subtitle={`${periodLabel} · ${t(summary.filtered.checkins.length === 1 ? 'light.checkin_one' : 'light.checkin_many', { count: summary.filtered.checkins.length })}`} onClose={() => setPreviewOpen(false)} onShare={() => { void Share.share({ title: t('parity.record_title'), message: summary.text }).catch(() => toast.show(t('mobile.alert.try_again'), 'error')); }} actions={[
      { key: 'speech', title: t(speech.active ? 'assist.stop_reading' : 'assist.read_aloud'), icon: speech.active ? 'stop' : 'speaker', onPress: () => { void speech.start(); } },
      { key: 'terms', title: t('assist.explain_terms'), icon: 'file', onPress: () => { setPreviewOpen(false); setTimeout(() => setReadingHelp(true), 350); } },
      { key: 'edit', title: t('polish.edit_text'), icon: 'edit', onPress: () => { setPreviewOpen(false); setTimeout(openEditor, 350); } },
      { key: 'pdf', title: t('ai.pdf_create'), icon: 'download', loading: exporting, onPress: () => { if (exporting) return; setExporting(true); void downloadSummaryReport(summary.text, summary.period.label, t, language).then(ok => { if (!ok) toast.show(t('toast.report_failed'), 'error'); }).finally(() => setExporting(false)); } },
    ]} reading={speech.active ? { label: t(speech.preparing ? 'assist.preparing_voice' : 'assist.reading_summary'), stopLabel: t('assist.stop_reading'), onStop: speech.stop } : undefined}><SummaryPreviewContent key={`${range}:${previewOpen}`} fullText={summary.text} checkins={summary.filtered.checkins} hideStory /></SnapshotPreview>
  </View>;
};
const styles = StyleSheet.create({
  tileGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { minHeight: 150, padding: 18, borderRadius: 24, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, gap: 10 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 7 },
  tileValue: { fontSize: 20, lineHeight: 27, fontWeight: '500', letterSpacing: -.5, color: colors.text },
  tileDetail: { fontSize: 15, lineHeight: 22, color: colors.textMuted },
  better: { color: colors.success, backgroundColor: colors.successBg, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  panel: { backgroundColor: '#F5F5F7', borderRadius: 24, padding: 18, gap: 10 },
  soft: { backgroundColor: colors.primary50 },
  panelTitle: { color: colors.text, fontSize: 18, lineHeight: 25, fontWeight: '600', letterSpacing: -0.2 },
  dashRow: { gap: 2, paddingVertical: 6 },
  dashLabel: { color: colors.textMuted, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  dashValue: { color: colors.text, fontSize: 17, lineHeight: 24 },
  exitRow: { flexDirection: 'row', gap: 12 },
  story: { backgroundColor: '#EAF3FF' },
  storySub: { color: colors.text, fontSize: 15, lineHeight: 22 },
  storyText: { color: colors.text, fontSize: 16, lineHeight: 24 },
});
