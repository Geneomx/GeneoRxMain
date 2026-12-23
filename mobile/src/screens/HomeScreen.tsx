// Home dashboard: a greeting, the weekly check-in card, then medicines, symptom trend and nutrient watchlist.

import React, { useEffect, useRef } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/AppText';
import { AppIcon } from '@/components/AppIcon';
import { TopBar } from '@/components/TopBar';
import { SaveState } from '@/components/SaveState';
import { useAuth } from '@/auth/AuthContext';
import { useWizard } from '@/store/WizardContext';
import { findMedName, useMedCatalog } from '@/store/MedCatalogContext';
import { useFlow } from '@/store/FlowContext';
import { useFlowNav } from '@/navigation/useFlowNav';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useLocalDay } from '@/hooks/useLocalDay';
import { computeDrugInteractions, computeNutrientScores } from '@/wizard/engine';
import { overallSeverityTrend } from '@/wizard/flowInsights';
import { trackingJourney } from '@/wizard/trackingJourney';
import { colors } from '@/theme';
import { FlowCard, FlowRow, flowColors, ui } from '@/screens/flow/FlowUI';

/** Consecutive weeks (ending this week or last) with at least one check-in. */
export function weeklyCheckinStreak(dates: string[], now: Date = new Date()): number {
  if (!dates.length) return 0;
  const weekOf = (d: Date) => {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dow = (day.getDay() + 6) % 7; // Monday = 0
    day.setDate(day.getDate() - dow);
    return day.getTime();
  };
  const weeks = new Set(
    dates
      .map((iso) => new Date(iso))
      .filter((d) => !Number.isNaN(d.getTime()))
      .map((d) => weekOf(d)),
  );
  const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
  let cursor = weekOf(now);
  if (!weeks.has(cursor)) cursor -= WEEK_MS; // grace: streak alive if last week logged
  let streak = 0;
  while (weeks.has(cursor)) {
    streak += 1;
    cursor -= WEEK_MS;
  }
  return streak;
}

export const HomeScreen: React.FC = () => {
  useLocalDay();
  const { state, syncing, refresh, saveStatus, hydrated } = useWizard();
  const { catalog } = useMedCatalog();
  const { user, isGuest } = useAuth();
  const flow = useFlow();
  const nav = useFlowNav();
  const { t } = useTranslation();
  const { page, scrollBottom } = useResponsiveLayout();

  // A new account goes straight into its first visit, once. Leaving it comes back here, where it can be resumed.
  const offered = useRef(false);
  useEffect(() => {
    if (!flow.ready || offered.current || saveStatus === 'unavailable') return;
    offered.current = true;
    if (flow.firstPending) nav.first();
  }, [flow.ready, flow.firstPending, saveStatus]);

  // A guest has no name to greet.
  const firstName = isGuest ? '' : (user?.name || '').trim().split(/\s+/)[0];
  const journey = trackingJourney(state);
  const doneToday = journey.stage === 'today';
  const medNames = state.meds.map(med => findMedName(catalog, med.medId).replace(/\s*\(custom\)$/i, ''));
  const trend = overallSeverityTrend(state.checkins);
  const trendText = !trend ? t('flow.home_trend_none')
    : trend.percent === null || trend.percent === 0 ? t('flow.home_trend_same')
    : t(trend.percent < 0 ? 'flow.home_trend_down' : 'flow.home_trend_up', { percent: Math.abs(trend.percent) });
  // Names only: the app does not show a nutrient score.
  const watch = computeNutrientScores(state, catalog).slice(0, 3).map(([name]) => name.replace(/^Vitamin\s+(?=B\d)/i, ''));
  const interaction = computeDrugInteractions(state, t)[0];
  const primary = flow.firstPending
    ? { title: t('flow.home_setup_cta'), sub: t('flow.home_setup_sub'), onPress: nav.first }
    : { title: t(doneToday ? 'flow.home_checkin_again' : 'flow.home_checkin'), sub: t('flow.home_checkin_sub'), onPress: nav.weekly };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 12, paddingBottom: scrollBottom }} refreshControl={<RefreshControl refreshing={syncing} onRefresh={refresh} tintColor={colors.primary} />}>
      <View style={[page, { gap: 16 }]}>
        <TopBar onReviewSymptoms={() => nav.edit('symptoms')} />
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={styles.title}>{firstName ? t('flow.home_welcome', { name: firstName }) : t('flow.home_welcome_plain')}</Text>
          <Text style={ui.sub}>{t(flow.firstPending ? 'flow.home_setup' : doneToday ? 'flow.home_done_today' : 'flow.home_ready')}</Text>
        </View>
        <SaveState />
        {saveStatus === 'unavailable' ? <FlowCard><Text style={ui.rowTitle}>{t('tracking.load_title')}</Text><Text style={ui.rowDetail}>{t('tracking.load_body')}</Text></FlowCard>
          : !hydrated || !flow.ready ? <FlowCard><Text style={ui.rowDetail}>{t('journey.loading')}</Text></FlowCard> : <>
            <Pressable accessibilityRole="button" accessibilityLabel={`${primary.title}. ${primary.sub}`} onPress={primary.onPress} style={({ pressed }) => [styles.hero, pressed && { opacity: 0.85 }]}>
              <View style={styles.heroIcon}><AppIcon name="clock" size={24} color={colors.onPrimary} /></View>
              <View style={{ flex: 1, gap: 2 }}><Text style={styles.heroTitle}>{primary.title}</Text><Text style={styles.heroSub}>{primary.sub}</Text></View>
              <AppIcon name="chevron" size={20} color={colors.onPrimary} />
            </Pressable>
            <FlowRow icon="pill" tone="coral" title={t('flow.home_meds', { count: state.meds.length })} detail={medNames.length ? medNames.join(' • ') : t('flow.home_meds_none')} onPress={() => nav.edit('meds')} />
            <FlowRow icon="bars" title={t('flow.home_trend')} detail={trend ? `${trendText} ${t('flow.home_trend_span', { count: trend.count })}` : trendText}
              detailTint={trend && trend.percent ? (trend.percent < 0 ? flowColors.teal : flowColors.coral) : undefined} onPress={() => nav.step(6)} />
            <FlowRow icon="leaf" tone="coral" title={t('flow.home_watchlist')} detail={watch.length ? watch.join(' • ') : t('flow.home_watchlist_none')} onPress={() => nav.edit('insights')} />
            {interaction ? <FlowRow icon="info" tone="sand" title={interaction.title} detail={interaction.action} onPress={() => nav.edit('results')} /> : null}
          </>}
      </View>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: flowColors.ink },
  hero: { minHeight: 84, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: flowColors.teal },
  heroIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  heroTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.onPrimary },
  heroSub: { fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.9)' },
});
