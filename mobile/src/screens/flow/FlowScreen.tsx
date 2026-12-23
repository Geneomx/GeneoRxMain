// Shows the step of the open flow. This is the "Guided" route: it has no tab of its own and hides the tab bar.

import React, { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText as Text } from '@/components/AppText';
import { SaveState } from '@/components/SaveState';
import { WizardDockContext, WizardHeaderContext, type WizardAction } from '@/components/WizardDock';
import { WizardRangeContext } from '@/components/ReviewRangeSelect';
import { track } from '@/api/analytics';
import { useWizard } from '@/store/WizardContext';
import { useCheckinDrafts } from '@/store/CheckinDraftContext';
import { useFlow, type FlowStep } from '@/store/FlowContext';
import { useTranslation } from '@/hooks/useTranslation';
import { AccountStep } from '@/screens/wizard/steps/AccountStep';
import { CheckinStep } from '@/screens/wizard/steps/CheckinStep';
import { ResultsStep } from '@/screens/wizard/steps/ResultsStep';
import { FlowPage, ui } from './FlowUI';
import { InsightsPage, MedsPage, PlanPage, SavedPage, SymptomsPage, WellbeingPage } from './FirstVisit';
import { ConfirmMedsPage, QuickWellbeingPage, ReportPage, SymptomCheckPage, SymptomTrendPage, UpdatedInsightsPage } from './WeeklyVisit';

/**
 * The older, longer screens that are kept (guest details, full results, changing a saved check-in).
 * They register their own bottom button and header button, which this frame draws.
 */
const LegacyPage: React.FC<React.PropsWithChildren<{ title: string; sub?: string }>> = ({ title, sub, children }) => {
  const [action, setAction] = useState<WizardAction | null>(null);
  const [headerAction, setHeaderAction] = useState<WizardAction | null>(null);
  const [, setRange] = useState<unknown>(null);
  return <WizardDockContext.Provider value={setAction}><WizardHeaderContext.Provider value={setHeaderAction}><WizardRangeContext.Provider value={setRange as never}>
    <FlowPage title={title} sub={sub} busy={!!action?.loading} primary={action ? { title: action.title, onPress: action.onPress, loading: action.loading } : undefined}
      headerRight={headerAction ? <Pressable accessibilityRole="button" accessibilityLabel={headerAction.title} onPress={headerAction.onPress} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={ui.link}>{headerAction.title}</Text></Pressable> : undefined}>
      <SaveState />
      {children}
    </FlowPage>
  </WizardRangeContext.Provider></WizardHeaderContext.Provider></WizardDockContext.Provider>;
};

export const FlowScreen: React.FC = () => {
  const flow = useFlow();
  const navigation = useNavigation();
  const { hydrated, saveStatus } = useWizard();
  const { original } = useCheckinDrafts();
  const { t } = useTranslation();
  const kind = flow.flow?.kind;
  const step = flow.step;

  // Nothing is open (for example after a reload on this route): go back to Home.
  useEffect(() => { if (flow.ready && !flow.flow) navigation.navigate('Home' as never); }, [flow.ready, flow.flow, navigation]);
  useEffect(() => { if (step) track('wizard_step_viewed', { step: `${kind}:${step}`, label: step }); }, [kind, step]);

  if (!step || !hydrated) return <FlowPage title={t('journey.loading')} />;
  if (saveStatus === 'unavailable') return <FlowPage title={t('tracking.load_title')} sub={t('tracking.load_body')} />;

  const weekly = kind === 'weekly';
  const pages: Record<FlowStep, React.ReactElement> = {
    account: <LegacyPage title={t('setup.about_you')}><AccountStep /></LegacyPage>,
    meds: <MedsPage />,
    symptoms: weekly ? <SymptomCheckPage /> : <SymptomsPage />,
    wellbeing: weekly ? <QuickWellbeingPage /> : <WellbeingPage />,
    insights: weekly ? <UpdatedInsightsPage /> : <InsightsPage />,
    plan: <PlanPage />,
    saved: <SavedPage />,
    confirm: <ConfirmMedsPage />,
    trend: <SymptomTrendPage />,
    report: <ReportPage />,
    results: <LegacyPage title={t('flow.insights_title')}><ResultsStep /></LegacyPage>,
    checkin: <LegacyPage title={t(original ? 'easy_use.edit_title' : 'design.step.5.title')}><CheckinStep /></LegacyPage>,
  };
  // A key per step gives each screen fresh local state and scroll position.
  return <React.Fragment key={`${kind}:${step}`}>{pages[step]}</React.Fragment>;
};
