import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MCard, MHeader } from '@/components/maternity/MaternalUI';
import { useTranslation } from '@/hooks/useTranslation';
import { stageForWeek } from '@/maternity/weekContent';
import { maternity as m } from '@/theme/maternity';
import type { MaternityRootParamList } from '@/navigation/MaternityTabs';

const TITLES = { baby: 'maternal.tile_baby', symptoms: 'maternal.tile_symptoms', care: 'maternal.tile_care', education: 'maternal.tile_education' } as const;

/** The four tiles of the pregnancy timeline: this week's baby, symptoms, care plan and reading. */
export const PregnancyTopicScreen: React.FC<NativeStackScreenProps<MaternityRootParamList, 'PregnancyTopic'>> = ({ route, navigation }) => {
  const { t } = useTranslation();
  const { topic, week } = route.params;
  const stage = stageForWeek(week);
  const bullets = (items: string[]) => items.map(item => <View key={item} style={styles.bullet}>
    <View style={styles.dot} /><Text style={styles.body}>{item}</Text>
  </View>);
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <ScrollView contentContainerStyle={styles.content}>
      <MHeader title={t(TITLES[topic])} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
      <Text style={styles.kicker}>{t('maternal.week_n', { n: week })}</Text>
      <MCard>
        {topic === 'baby' ? <>
          <Text style={styles.title}>{t('maternal.size', { size: stage.size })}</Text>
          <Text style={styles.body}>{stage.baby}</Text>
        </> : topic === 'symptoms' ? <>
          <Text style={styles.title}>{t('maternal.common_symptoms')}</Text>
          {bullets(stage.symptoms)}
        </> : topic === 'care' ? <>
          <Text style={styles.title}>{t('maternal.tile_care')}</Text>
          {bullets(stage.carePlan)}
        </> : <>
          <Text style={styles.title}>{stage.learnTitle}</Text>
          <Text style={styles.body}>{stage.learn}</Text>
        </>}
      </MCard>
      {topic === 'symptoms' || topic === 'education' ? <MCard style={{ backgroundColor: m.dangerBg, borderColor: '#F3D3D3', flexDirection: 'row', gap: 10 }}>
        <MaternalIcon name="warning" size={20} color={m.danger} />
        <Text style={[styles.body, { flex: 1, color: m.text }]}>{t('maternal.call_if')}</Text>
      </MCard> : null}
      <Text style={styles.note}>{t('maternal.education_note')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.backgroundSoft },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 14 },
  kicker: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: m.primary },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: m.text },
  body: { fontSize: 15, lineHeight: 22, color: m.textSoft },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: m.primary, marginTop: 8 },
  note: { fontSize: 13, lineHeight: 18, color: m.textMuted, textAlign: 'center' },
});
