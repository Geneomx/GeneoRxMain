// Report tab: the doctor-ready report on top, then the full summary and scores.

import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/AppText';
import { AppIcon } from '@/components/AppIcon';
import { TopBar } from '@/components/TopBar';
import { SaveState } from '@/components/SaveState';
import { useWizard } from '@/store/WizardContext';
import { useFlowNav } from '@/navigation/useFlowNav';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SummaryStep } from '@/screens/wizard/steps/SummaryStep';
import { ReportPanel } from '@/screens/flow/WeeklyVisit';
import { flowColors, ui } from '@/screens/flow/FlowUI';
import { colors } from '@/theme';

export const ReportScreen: React.FC = () => {
  const { syncing, refresh, hydrated, saveStatus } = useWizard();
  const nav = useFlowNav();
  const { t } = useTranslation();
  const { page, scrollBottom } = useResponsiveLayout();
  const [open, setOpen] = useState(false);
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 12, paddingBottom: scrollBottom }} refreshControl={<RefreshControl refreshing={syncing} onRefresh={refresh} tintColor={colors.primary} />}>
      <View style={[page, { gap: 16 }]}>
        <TopBar onReviewSymptoms={() => nav.edit('symptoms')} />
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={styles.title}>{t('flow.report_title')}</Text>
          <Text style={ui.sub}>{t('flow.report_sub')}</Text>
        </View>
        <SaveState />
        {saveStatus === 'unavailable' ? <Text style={ui.sub}>{t('tracking.load_body')}</Text> : !hydrated ? <Text style={ui.sub}>{t('journey.loading')}</Text> : <>
          <ReportPanel />
          {/* The long summary stays one tap away, so the tab opens on the checklist and the two buttons. */}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}>
            <Text style={ui.link}>{t('flow.report_more')}</Text>
            <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><AppIcon name="chevron" size={16} color={flowColors.teal} /></View>
          </Pressable>
          {open ? <SummaryStep /> : null}
        </>}
      </View>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  more: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: flowColors.ink },
});
