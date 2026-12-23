import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MCard, MHeader, MIconTile } from '@/components/maternity/MaternalUI';
import { useTranslation } from '@/hooks/useTranslation';
import { POSTPARTUM_TOPICS } from '@/maternity/postpartumContent';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

/** Physical Recovery and Feeding Support from the postpartum tiles. */
export const PostpartumTopicScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'PostpartumTopic'>> = ({ route, navigation }) => {
  const { t } = useTranslation();
  const topic = POSTPARTUM_TOPICS[route.params.topic];
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={topic.title} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
      <Text style={styles.intro}>{topic.intro}</Text>
      {topic.sections.map(s => {
        const urgent = s.tone === 'urgent', call = s.tone === 'call';
        return <MCard key={s.title} style={[{ gap: 8 }, urgent && styles.urgent, call && styles.call]}>
          <View style={styles.titleRow}>
            {s.tone ? <MIconTile name={urgent ? 'warning' : 'phone'} bg={urgent ? m.danger : m.warningBg} color={urgent ? '#FFFFFF' : m.warning} size={32} /> : null}
            <Text accessibilityRole="header" style={[styles.title, urgent && { color: m.danger }]}>{s.title}</Text>
          </View>
          {s.points.map(p => <View key={p} style={styles.point}>
            <Text style={styles.bullet}>•</Text>
            <Text style={styles.body}>{p}</Text>
          </View>)}
        </MCard>;
      })}
      <Text style={styles.note}>{t('pp.not_advice')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 12 },
  intro: { fontSize: 15, lineHeight: 22, color: m.textSoft },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '700', color: m.text },
  point: { flexDirection: 'row', gap: 8 },
  bullet: { fontSize: 15, lineHeight: 22, color: m.textMuted },
  body: { flex: 1, fontSize: 15, lineHeight: 22, color: m.textSoft },
  urgent: { borderColor: '#F3C4C4', backgroundColor: m.dangerBg },
  call: { borderColor: '#F2DDB0', backgroundColor: '#FFFBF2' },
  note: { fontSize: 12, lineHeight: 17, color: m.textMuted, textAlign: 'center' },
});
