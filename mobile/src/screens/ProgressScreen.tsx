// Progress tab: the symptom trend first, then the fuller charts and check-in history.

import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/AppText';
import { TopBar } from '@/components/TopBar';
import { SaveState } from '@/components/SaveState';
import { useWizard } from '@/store/WizardContext';
import { useFlowNav } from '@/navigation/useFlowNav';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { ProgressStep } from '@/screens/wizard/steps/ProgressStep';
import { SymptomTrendPanel } from '@/screens/flow/WeeklyVisit';
import { flowColors, ui } from '@/screens/flow/FlowUI';
import { colors } from '@/theme';

export const ProgressScreen: React.FC = () => {
  const { syncing, refresh, hydrated, saveStatus } = useWizard();
  const nav = useFlowNav();
  const { t } = useTranslation();
  const { page, scrollBottom } = useResponsiveLayout();
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 12, paddingBottom: scrollBottom }} refreshControl={<RefreshControl refreshing={syncing} onRefresh={refresh} tintColor={colors.primary} />}>
      <View style={[page, { gap: 16 }]}>
        <TopBar onReviewSymptoms={() => nav.edit('symptoms')} />
        <Text accessibilityRole="header" style={styles.title}>{t('flow.trend_title')}</Text>
        <SaveState />
        {saveStatus === 'unavailable' ? <Text style={ui.sub}>{t('tracking.load_body')}</Text> : !hydrated ? <Text style={ui.sub}>{t('journey.loading')}</Text> : <>
          <SymptomTrendPanel />
          <ProgressStep />
        </>}
      </View>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: flowColors.ink },
});
