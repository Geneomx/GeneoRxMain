// First visit: Add medications, Select symptoms, Wellbeing baseline, Insights, Action plan, Baseline saved.
// The editors (medicines, symptoms, wellbeing) are also used on their own from Home and in the weekly visit.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, type TextInputInstance, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText as Text, AppTextInput as TextInput } from '@/components/AppText';
import { AppIcon } from '@/components/AppIcon';
import { DropdownSelect } from '@/components/DropdownSelect';
import { EditorSheet } from '@/components/RefinedUI';
import { MedicationLabelSheet } from '@/components/MedicationLabelSheet';
import { CiteChip } from '@/screens/wizard/ui';
import { track } from '@/api/analytics';
import { fetchSymptomSuggestions, type SymptomSuggestionResult } from '@/api/symptomSuggestions';
import { useWizard } from '@/store/WizardContext';
import { findMedName, useMedCatalog } from '@/store/MedCatalogContext';
import { useFlow } from '@/store/FlowContext';
import { useTranslation } from '@/hooks/useTranslation';
import { searchMeds } from '@/wizard/medSearch';
import { medicationDurationMonths } from '@/wizard/medicationTracking';
import { normalizeDoseForApi } from '@/wizard/sync';
import { medicationSymptomSuggestions, prioritizeSymptomSuggestions } from '@/wizard/symptomSuggestions';
import { aggregateEvidenceByNutrient, claimsForSelectedMeds, computeNutrientScores, evidencePanel, getSymptomUniverse, type NutrientClaim } from '@/wizard/engine';
import type { BodySystemKey, Rating, WizardMed } from '@/wizard/types';
import { colors } from '@/theme';
import { CheckRow, FlowButton, FlowCard, FlowPage, IconBadge, RatingLine, flowColors, ui, useLeaveFlow, type FlowAction } from './FlowUI';

/** Same suggestions the website gives a custom medicine, so it gets symptom ideas too. */
const CUSTOM_SYMPTOM_CHIPS = ['Fatigue', 'Dizziness', 'Brain fog', 'GI discomfort', 'Mood changes', 'Sleep changes'];
const FREQUENCIES = ['once', 'twice', 'three', 'weekly', 'needed'] as const;
const DURATIONS = [3, 9, 12, 24, 36, 60] as const;
const STRENGTHS = ['5 mg', '10 mg', '20 mg', '25 mg', '40 mg', '50 mg', '100 mg', '250 mg', '500 mg', '850 mg', '1000 mg'];
const OTHER = '__other__';
const DEFAULT_MONTHS = 12;

/* ------------------------------------------------------------------ medicines */

const MedCard: React.FC<{ med: WizardMed; name: string }> = ({ med, name }) => {
  const { update } = useWizard();
  const { t } = useTranslation();
  const patch = (change: Partial<WizardMed>) => update(draft => { const row = draft.meds.find(item => item.medId === med.medId); if (row) Object.assign(row, change, { modelInputsConfirmed: true }); });
  const [typing, setTyping] = useState(false);
  const frequencies = FREQUENCIES.map(id => t('flow.freq.' + id));
  const months = medicationDurationMonths(med) ?? med.durationMonths ?? DEFAULT_MONTHS;
  const durationOptions = [...new Set<number>([...DURATIONS, months])].sort((a, b) => a - b)
    .map(value => ({ value: String(value), label: (DURATIONS as readonly number[]).includes(value) ? t('flow.dur.' + value) : t('flow.dur.months', { count: value }) }));
  return <FlowCard>
    <View style={ui.row}>
      <IconBadge name="pill" tone="coral" size={36} />
      <Text style={[ui.rowTitle, { flex: 1 }]}>{name}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t('flow.meds_remove', { name })} hitSlop={8} onPress={() => update(draft => { draft.meds = draft.meds.filter(item => item.medId !== med.medId); })} style={styles.remove}>
        <AppIcon name="close" size={18} color={flowColors.muted} />
      </Pressable>
    </View>
    {/* A list of common strengths, as in the picture. Strengths differ by medicine, so "Other" lets the person type theirs. */}
    <DropdownSelect inline accessibilityLabel={t('flow.meds_strength')} placeholder={t('flow.meds_strength')} value={typing ? OTHER : med.strength || ''}
      options={[...[...new Set([...STRENGTHS, ...(med.strength && !typing ? [med.strength] : [])])].map(label => ({ value: label, label })), { value: OTHER, label: t('flow.meds_strength_other') }]}
      onChange={value => { if (value === OTHER) { setTyping(true); patch({ strength: '' }); } else { setTyping(false); patch({ strength: value }); } }} />
    {typing ? <TextInput autoFocus accessibilityLabel={t('flow.meds_strength')} placeholder={t('flow.meds_strength')} placeholderTextColor={flowColors.muted} value={med.strength || ''} maxLength={100}
      onChangeText={text => patch({ strength: text })} style={styles.field} /> : null}
    <DropdownSelect inline accessibilityLabel={t('flow.meds_frequency')} placeholder={t('flow.meds_frequency')} value={med.frequency || ''}
      options={[...new Set([...frequencies, ...(med.frequency ? [med.frequency] : [])])].map(label => ({ value: label, label }))} onChange={value => patch({ frequency: value })} />
    <View style={{ gap: 4 }}>
      <Text style={ui.rowDetail}>{t('flow.meds_duration')}</Text>
      <View><DropdownSelect inline accessibilityLabel={t('flow.meds_duration')} value={String(months)} options={durationOptions}
        // A picked duration replaces an older start date, which would otherwise keep recalculating it.
        onChange={value => patch({ durationMonths: Number(value), startDate: '' })} /></View>
    </View>
  </FlowCard>;
};

export const MedsEditor: React.FC = () => {
  const { state, update } = useWizard();
  const { catalog, mergeCustomMeds } = useMedCatalog();
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [labelOpen, setLabelOpen] = useState(false);
  const search = useRef<TextInputInstance>(null);
  const available = useMemo(() => catalog.filter(med => !state.meds.some(entry => entry.medId === med.id)), [catalog, state.meds]);
  const typed = query.trim();
  const matches = useMemo(() => typed.length >= 2 ? searchMeds(available, typed).slice(0, 6) : [], [available, typed]);
  const exact = matches.some(({ med }) => med.name.toLowerCase() === typed.toLowerCase());

  const add = (medId: string, details: Partial<WizardMed> = {}) => {
    if (!state.meds.some(med => med.medId === medId)) track('medication_added', { medId, dose: normalizeDoseForApi('med'), durationMonths: DEFAULT_MONTHS, total: state.meds.length + 1 });
    update(draft => {
      const existing = draft.meds.find(med => med.medId === medId);
      if (existing) Object.assign(existing, details);
      else draft.meds.push({ medId, dose: 'med', durationMonths: DEFAULT_MONTHS, modelInputsConfirmed: true, strength: '', frequency: '', startDate: '', ...details });
      draft.symptomOnlyMode = false;
    });
    setQuery('');
  };
  const addOwn = () => {
    // Same id and name rules as the website: custom_<slug>, shown as "X (custom)".
    const slug = `custom_${typed.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'medication'}`;
    const existing = catalog.find(med => med.id === slug || med.name.toLowerCase() === typed.toLowerCase() || med.name.toLowerCase() === `${typed.toLowerCase()} (custom)`);
    if (!existing) mergeCustomMeds([{ id: slug, name: `${typed} (custom)`, symptomChips: [...CUSTOM_SYMPTOM_CHIPS], claims: [] }]);
    add(existing?.id || slug);
  };

  return <View style={{ gap: 14 }}>
    <View style={styles.search}>
      <AppIcon name="search" size={20} color={flowColors.muted} />
      <TextInput ref={search} accessibilityLabel={t('flow.meds_search')} placeholder={t('flow.meds_search')} placeholderTextColor={flowColors.muted} value={query} onChangeText={setQuery}
        autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={styles.searchInput} />
    </View>
    {typed.length >= 2 ? <FlowCard style={{ paddingVertical: 4, gap: 0 }}>
      {matches.map(({ med, matchedAlias }) => <Pressable key={med.id} accessibilityRole="button" accessibilityLabel={med.name} onPress={() => add(med.id)} style={({ pressed }) => [styles.match, pressed && { opacity: 0.6 }]}>
        <View style={{ flex: 1 }}><Text style={ui.rowTitle}>{med.name}</Text>{matchedAlias ? <Text style={ui.rowDetail}>{t('meds.also_known_as', { brand: matchedAlias })}</Text> : null}</View>
        <AppIcon name="plus" size={20} color={flowColors.teal} />
      </Pressable>)}
      {!exact ? <Pressable accessibilityRole="button" onPress={addOwn} style={({ pressed }) => [styles.match, { borderBottomWidth: 0 }, pressed && { opacity: 0.6 }]}>
        <Text style={[ui.link, { flex: 1 }]}>{t('flow.meds_add_own', { name: typed })}</Text><AppIcon name="plus" size={20} color={flowColors.teal} />
      </Pressable> : null}
    </FlowCard> : null}
    {state.meds.map(med => <MedCard key={med.medId} med={med} name={findMedName(catalog, med.medId)} />)}
    {!state.meds.length ? <Text style={ui.rowDetail}>{t('flow.meds_none')}</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={t('flow.meds_add_another')} onPress={() => search.current?.focus()} style={({ pressed }) => [styles.addAnother, pressed && { opacity: 0.6 }]}>
      <AppIcon name="plus" size={20} color={flowColors.teal} /><Text style={ui.link}>{t('flow.meds_add_another')}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={() => setLabelOpen(true)} style={styles.quietLink}><AppIcon name="camera" size={18} color={flowColors.teal} /><Text style={ui.link}>{t('flow.meds_scan')}</Text></Pressable>
    {!state.meds.length ? <CheckRow label={t('flow.meds_no_meds')} checked={state.symptomOnlyMode} onPress={() => update(draft => { draft.symptomOnlyMode = !draft.symptomOnlyMode; })} /> : null}
    <MedicationLabelSheet visible={labelOpen} onClose={() => setLabelOpen(false)} catalog={catalog} onApply={draft => add(draft.medId, { ...(draft.strength ? { strength: draft.strength } : {}), ...(draft.frequency ? { frequency: draft.frequency } : {}) })} />
  </View>;
};

/* ------------------------------------------------------------------ symptoms */

export const SymptomsEditor: React.FC = () => {
  const { state, update } = useWizard();
  const { catalog } = useMedCatalog();
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const local = useMemo(() => medicationSymptomSuggestions(state.meds, catalog), [state.meds, catalog]);
  const requestKey = JSON.stringify([state.meds.map(row => row.medId).sort(), local.map(row => row.symptom)]);
  const [remote, setRemote] = useState<(SymptomSuggestionResult & { key: string }) | null>(null);
  // The AI only orders the catalog's own suggestions, and only when the person agreed to personal answers.
  useEffect(() => {
    if (!local.length || !state.account.consent) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    void fetchSymptomSuggestions([...new Set(state.meds.map(row => row.medId))], controller.signal)
      .then(response => { if (!controller.signal.aborted) setRemote({ ...response, key: requestKey }); })
      .catch(() => { /* The catalog order is used offline. */ })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [requestKey, state.account.consent]);
  const suggested = prioritizeSymptomSuggestions(local, remote?.key === requestKey ? remote.suggestions : undefined).map(row => row.symptom);
  const universe = useMemo(() => getSymptomUniverse(state, catalog), [state, catalog]);
  const base = suggested.length ? suggested : universe;
  const shown = showAll ? base : base.slice(0, 6);
  const rows = [...new Set([...shown, ...state.symptoms.selected])];
  const selected = new Set(state.symptoms.selected);
  const toggle = (symptom: string) => update(draft => {
    draft.symptoms.selected = draft.symptoms.selected.includes(symptom) ? draft.symptoms.selected.filter(name => name !== symptom) : [...draft.symptoms.selected, symptom];
  });
  const typed = query.trim();
  const found = universe.filter(symptom => !rows.includes(symptom) && (!typed || symptom.toLowerCase().includes(typed.toLowerCase()))).slice(0, 12);
  const addOwn = () => {
    const value = [...universe, ...state.symptoms.custom].find(name => name.toLowerCase() === typed.toLowerCase()) || typed;
    if (!value) return;
    update(draft => {
      if (!universe.includes(value) && !draft.symptoms.custom.includes(value)) draft.symptoms.custom.push(value);
      if (!draft.symptoms.selected.includes(value)) draft.symptoms.selected.push(value);
    });
    setQuery(''); setAddOpen(false);
  };

  return <View style={{ gap: 14 }}>
    <FlowCard tone="coral" style={{ gap: 4 }}>
      <View style={[ui.row, { gap: 8 }]}><AppIcon name="spark" size={18} color={flowColors.coral} /><Text style={[ui.label, { color: flowColors.coral }]}>{t(suggested.length ? 'flow.symptoms_ai_title' : 'flow.symptoms_common')}</Text></View>
      {suggested.length ? <Text style={ui.rowDetail}>{t('flow.symptoms_ai_body')}</Text> : null}
    </FlowCard>
    <View>{rows.map(symptom => <CheckRow key={symptom} label={symptom} checked={selected.has(symptom)} onPress={() => toggle(symptom)} />)}</View>
    {!showAll && base.length > 6 ? <Pressable accessibilityRole="button" onPress={() => setShowAll(true)} style={styles.quietLink}><Text style={ui.link}>{t('flow.symptoms_show_all', { count: base.length })}</Text></Pressable> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={t('flow.symptoms_add')} onPress={() => { setQuery(''); setAddOpen(true); }} style={({ pressed }) => [styles.addAnother, pressed && { opacity: 0.6 }]}>
      <AppIcon name="plus" size={20} color={flowColors.teal} /><Text style={ui.link}>{t('flow.symptoms_add')}</Text>
    </Pressable>
    <EditorSheet visible={addOpen} title={t('flow.symptoms_add')} onClose={() => setAddOpen(false)}>
      <View style={styles.search}>
        <AppIcon name="search" size={20} color={flowColors.muted} />
        <TextInput accessibilityLabel={t('flow.symptoms_search')} placeholder={t('flow.symptoms_search')} placeholderTextColor={flowColors.muted} value={query} onChangeText={setQuery} maxLength={100} returnKeyType="done" onSubmitEditing={addOwn} style={styles.searchInput} />
      </View>
      {typed && !universe.some(name => name.toLowerCase() === typed.toLowerCase()) ? <FlowButton title={t('flow.symptoms_add_own', { name: typed })} icon="plus" variant="outline" onPress={addOwn} /> : null}
      <View>{found.map(symptom => <CheckRow key={symptom} label={symptom} checked={selected.has(symptom)} onPress={() => { toggle(symptom); setAddOpen(false); }} />)}</View>
    </EditorSheet>
  </View>;
};

/* ------------------------------------------------------------------ wellbeing */

const MAIN = [
  { key: 'energy', icon: 'bolt', label: 'flow.wellbeing_energy' },
  { key: 'mood', icon: 'smile', label: 'flow.wellbeing_mood' },
  { key: 'sleep', icon: 'bed', label: 'flow.wellbeing_sleep' },
  { key: 'focus', icon: 'focus', label: 'flow.wellbeing_focus' },
] as const;
const SYSTEMS = ['digestive', 'circulation', 'immunity'] as const;

export const WellbeingEditor: React.FC = () => {
  const { state, update } = useWizard();
  const { t } = useTranslation();
  const [values, setValues] = useState<Partial<Record<BodySystemKey, Rating>>>({ ...state.wellbeingBaseline });
  const [open, setOpen] = useState(SYSTEMS.some(key => state.wellbeingBaseline[key] != null));
  const line = (key: BodySystemKey, label: string, icon?: typeof MAIN[number]['icon']) => <RatingLine key={key} icon={icon} label={label} value={values[key] ?? null}
    onChange={value => setValues(current => ({ ...current, [key]: value }))}
    // Saved when the finger lifts, not on every point of the drag.
    onDone={value => update(draft => { draft.wellbeingBaseline[key] = value; })} />;
  return <View style={{ gap: 18 }}>
    {MAIN.map(item => line(item.key, t(item.label), item.icon))}
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={({ pressed }) => [ui.card, ui.row, { backgroundColor: '#F4F7F7', borderColor: '#F4F7F7' }, pressed && { opacity: 0.7 }]}>
      <Text style={[ui.rowTitle, { flex: 1 }]}>{t('flow.wellbeing_systems')}</Text>
      <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}><AppIcon name="chevron" size={18} color={flowColors.muted} /></View>
    </Pressable>
    {open ? SYSTEMS.map(key => line(key, t(`wellbeing.${key}`).replace(/\s*\([^)]*\)\s*$/, ''))) : null}
  </View>;
};

/* ------------------------------------------------------------------ insights */

/** The nutrients each medicine may lower, as cards. Used after the baseline and again from Home. */
export const InsightCards: React.FC = () => {
  const { state } = useWizard();
  const { catalog } = useMedCatalog();
  const { t } = useTranslation();
  const [sourcesFor, setSourcesFor] = useState<string | null>(null);
  const claims = useMemo(() => claimsForSelectedMeds(state, catalog), [state.meds, catalog]);
  const byMed = useMemo(() => {
    const map = new Map<string, { name: string; nutrients: string[]; claims: NutrientClaim[] }>();
    for (const claim of claims) {
      const row = map.get(claim.medId) || { name: claim.medName, nutrients: [], claims: [] };
      if (!row.nutrients.includes(claim.nutrient)) row.nutrients.push(claim.nutrient);
      row.claims.push(claim);
      map.set(claim.medId, row);
    }
    return [...map.entries()];
  }, [claims]);
  const open = byMed.find(([id]) => id === sourcesFor)?.[1];
  if (!byMed.length) return <FlowCard><Text style={ui.rowTitle}>{t('flow.insights_none_title')}</Text><Text style={ui.rowDetail}>{t('flow.insights_none_body')}</Text></FlowCard>;
  return <View style={{ gap: 12 }}>
    {byMed.map(([id, row]) => <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${row.name}. ${t('flow.insights_impact')} ${row.nutrients.join(', ')}`} onPress={() => setSourcesFor(id)} style={({ pressed }) => [ui.card, ui.cardCoral, ui.row, { alignItems: 'flex-start' }, pressed && { opacity: 0.75 }]}>
      <IconBadge name="leaf" tone="coral" />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.rowTitle}>{row.name}</Text>
        <Text style={ui.rowDetail}>{t('flow.insights_impact')}</Text>
        <Text style={styles.nutrients}>{row.nutrients.map(name => `${name} ↓`).join('   •   ')}</Text>
      </View>
      <AppIcon name="info" size={20} color={flowColors.coral} />
    </Pressable>)}
    <FlowCard tone="sand">
      <View style={[ui.row, { gap: 8 }]}><AppIcon name="spark" size={18} color="#9A6A12" /><Text style={ui.label}>{t('flow.insights_why_title')}</Text></View>
      <Text style={ui.rowDetail}>{t('flow.insights_why_body')}</Text>
    </FlowCard>
    <EditorSheet visible={!!open} title={open ? t('flow.insights_sources', { name: open.name }) : ''} onClose={() => setSourcesFor(null)}>
      {open ? Object.entries(aggregateEvidenceByNutrient(open.claims)).map(([nutrient, rows]) => {
        const panel = evidencePanel(nutrient, rows);
        return <View key={nutrient} style={{ gap: 6 }}>
          <Text style={ui.rowTitle}>{nutrient}</Text>
          <Text style={ui.body}>{panel.noteText}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{panel.citations.map(token => <CiteChip key={token} token={token} />)}</View>
        </View>;
      }) : null}
      <Text style={ui.rowDetail}>{t('flow.disclaimer')}</Text>
    </EditorSheet>
  </View>;
};

/* ------------------------------------------------------------------ pages */

function useContinue(): FlowAction {
  const flow = useFlow();
  const { t } = useTranslation();
  return { title: t('flow.continue'), onPress: () => { flow.next(); } };
}
/** On its own (opened from Home) a screen ends with Done; inside a flow it continues. */
function useStepAction(): FlowAction {
  const flow = useFlow();
  const leave = useLeaveFlow();
  const { t } = useTranslation();
  const next = useContinue();
  return flow.flow?.kind === 'edit' ? { title: t('flow.done'), onPress: leave } : next;
}

export const MedsPage: React.FC = () => {
  const { state } = useWizard();
  const { t } = useTranslation();
  const action = useStepAction();
  return <FlowPage title={t('flow.meds_title')} sub={t('flow.meds_sub')} primary={{ ...action, disabled: !state.meds.length && !state.symptomOnlyMode }}><MedsEditor /></FlowPage>;
};

export const SymptomsPage: React.FC = () => {
  const { t } = useTranslation();
  return <FlowPage title={t('flow.symptoms_title')} sub={t('flow.symptoms_sub')} primary={useStepAction()}><SymptomsEditor /></FlowPage>;
};

export const WellbeingPage: React.FC = () => {
  const { t } = useTranslation();
  return <FlowPage title={t('flow.wellbeing_title')} sub={t('flow.wellbeing_sub')} primary={useStepAction()}><WellbeingEditor /></FlowPage>;
};

export const InsightsPage: React.FC = () => {
  const flow = useFlow();
  const { t } = useTranslation();
  const action = useStepAction();
  useEffect(() => { track('results_viewed'); }, []);
  return <FlowPage title={t('flow.insights_title')} sub={t('flow.insights_sub')} primary={action}>
    <InsightCards />
    {flow.flow?.kind === 'edit' ? <Pressable accessibilityRole="button" onPress={() => flow.edit('results')} style={styles.quietLink}><Text style={ui.link}>{t('flow.insights_more')}</Text><AppIcon name="chevron" size={16} color={flowColors.teal} /></Pressable> : null}
    <Text style={ui.rowDetail}>{t('flow.disclaimer')}</Text>
  </FlowPage>;
};

export const PlanPage: React.FC = () => {
  const { state } = useWizard();
  const { catalog } = useMedCatalog();
  const { t } = useTranslation();
  // Names only: the app does not show a nutrient score.
  const nutrients = computeNutrientScores(state, catalog).slice(0, 3).map(([name]) => name.replace(/^Vitamin\s+/i, ''));
  const items = [
    { icon: 'flask', title: t('flow.plan_testing'), body: nutrients.length ? t('flow.plan_testing_body', { nutrients: nutrients.join(', ') }) : t('flow.plan_testing_body_none') },
    { icon: 'leaf', title: t('flow.plan_supplement'), body: t('flow.plan_supplement_body') },
    { icon: 'calendar', title: t('flow.plan_track'), body: t('flow.plan_track_body') },
  ] as const;
  return <FlowPage title={t('flow.plan_title')} sub={t('flow.plan_sub')} primary={useContinue()}>
    {items.map(item => <FlowCard key={item.title} style={[ui.row, { alignItems: 'flex-start' }]}>
      <IconBadge name={item.icon} />
      <View style={{ flex: 1, gap: 2 }}><Text style={ui.rowTitle}>{item.title}</Text><Text style={ui.rowDetail}>{item.body}</Text></View>
    </FlowCard>)}
    <Text style={ui.rowDetail}>{t('flow.disclaimer')}</Text>
  </FlowPage>;
};

export const SavedPage: React.FC = () => {
  const flow = useFlow();
  const navigation = useNavigation();
  const { t } = useTranslation();
  // Reaching this screen is what finishes the first visit, even if the app is closed here.
  useEffect(() => { flow.completeFirst(); track('wizard_completed'); }, []);
  const home = () => { flow.close(); navigation.navigate('Home' as never); };
  return <FlowPage bare title={t('flow.saved_title')} sub={t('flow.saved_sub')} onBack={home} primary={{ title: t('flow.saved_cta'), arrow: true, onPress: home }}>
    <View style={styles.savedArt}><AppIcon name="calendar" size={72} color={flowColors.teal} /></View>
    <FlowCard tone="mint" style={[ui.row, { alignItems: 'flex-start' }]}>
      <IconBadge name="leaf" tone="white" />
      <View style={{ flex: 1, gap: 2 }}><Text style={ui.rowTitle}>{t('flow.saved_next')}</Text><Text style={ui.rowDetail}>{t('flow.saved_next_body')}</Text></View>
    </FlowCard>
  </FlowPage>;
};

const styles = StyleSheet.create({
  search: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: flowColors.line, backgroundColor: colors.surface },
  searchInput: { flex: 1, minHeight: 50, fontSize: 16, color: flowColors.ink, paddingVertical: 0 },
  match: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: flowColors.line },
  field: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: flowColors.line, paddingHorizontal: 12, fontSize: 16, color: flowColors.ink, backgroundColor: colors.surface },
  remove: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  addAnother: { minHeight: 52, borderRadius: 14, borderWidth: 1.5, borderColor: flowColors.teal, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.surface },
  quietLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  nutrients: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: flowColors.coral },
  savedArt: { alignSelf: 'center', width: 132, height: 132, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: flowColors.mint, marginVertical: 12 },
});
