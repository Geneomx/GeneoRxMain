import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { AppText as Text } from '@/components/AppText';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppMode, type AppMode } from '@/store/AppModeContext';
import { maternity as m } from '@/theme/maternity';

const NAVY = '#0F1B3D';
const TEAL = '#0E8C7F';
const TEAL_DEEP = '#0B7268';

/** A medicine bottle with a tick on its label, as on the mockup's Medication Management card. */
const BottleIcon: React.FC<{ color: string }> = ({ color }) => {
  const p = { fill: 'none', stroke: color, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return <Svg width={62} height={62} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Rect {...p} x={17} y={6} width={30} height={11} rx={3} />
    <Path {...p} d="M23 6v11M29 6v11M35 6v11M41 6v11" />
    <Path {...p} d="M20 17v5c-3 1.5-5 4-5 7.5V52a6 6 0 0 0 6 6h22a6 6 0 0 0 6-6V29.5c0-3.5-2-6-5-7.5v-5" />
    <Rect {...p} x={22} y={32} width={20} height={18} rx={2.5} />
    <Path {...p} d="m27 41 3.5 3.5 7-7.5" />
  </Svg>;
};

/** A mother holding her baby inside a heart, as on the mockup's Maternal Care card. */
const MotherBabyIcon: React.FC<{ color: string }> = ({ color }) => {
  const p = { fill: 'none', stroke: color, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return <Svg width={62} height={62} viewBox="0 0 64 64" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path {...p} d="M32 57C19 48 6 38 6 23.5A13.5 13.5 0 0 1 32 16a13.5 13.5 0 0 1 26 7.5C58 38 45 48 32 57z" />
    <Circle {...p} cx={27} cy={24} r={5.5} />
    <Path {...p} d="M22.5 21c-4 3-5.5 8-3 13" />
    <Path {...p} d="M21 34c1 5 5 9.5 11 11.5 6-1 10-4.5 11-9.5" />
    <Circle {...p} cx={38.5} cy={33} r={4.2} />
    <Path {...p} d="M27 31c2.5 4 6.5 6.5 12 6.5" />
  </Svg>;
};

/** First screen when the app opens signed out: pick Medication Management or Maternal Care. */
export const ModeChooserScreen: React.FC = () => {
  const { t } = useTranslation();
  const { setMode } = useAppMode();
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.brand}>GeneoRx</Text>
      <View style={{ gap: 6 }}>
        <Text accessibilityRole="header" style={styles.title}>{t('mode.title')}</Text>
        <Text style={styles.sub}>{t('mode.sub')}</Text>
      </View>
      <SpaceCard
        mode="medication" onPick={setMode} icon={<BottleIcon color={TEAL} />} accent={TEAL} accentDeep={TEAL_DEEP} wash="#DDF3EF"
        title={t('mode.medication')} body={t('mode.medication_body')} cta={t('mode.medication_cta')}
      />
      <SpaceCard
        mode="maternity" onPick={setMode} icon={<MotherBabyIcon color={m.primary} />} accent="#7B2D8E" accentDeep={m.primary} wash="#F3E1F4"
        title={t('mode.maternal')} body={t('mode.maternal_body')} cta={t('mode.maternal_cta')}
      />
      <Text style={styles.note}>{t('mode.switch_note')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

const SpaceCard: React.FC<{
  mode: AppMode; onPick: (mode: AppMode) => void; icon: React.ReactNode; accent: string; accentDeep: string; wash: string;
  title: string; body: string; cta: string;
}> = ({ mode, onPick, icon, accent, accentDeep, wash, title, body, cta }) => (
  <View style={styles.card}>
    {/* The soft colour wave in the card's lower right corner. */}
    <View pointerEvents="none" style={styles.wash}>
      <Svg width="100%" height="100%" viewBox="0 0 320 120" preserveAspectRatio="none">
        <Path d="M0 120C90 112 150 96 205 62C248 36 286 22 320 20V120z" fill={wash} opacity={0.75} />
      </Svg>
    </View>
    <View style={styles.cardTop}>
      <View style={styles.cardIcon}>{icon}</View>
      <View style={styles.rule} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardBody}>{body}</Text>
      </View>
    </View>
    <Pressable
      accessibilityRole="button" accessibilityLabel={cta} accessibilityHint={body}
      onPress={() => onPick(mode)}
      style={({ pressed }) => [styles.cta, { backgroundColor: accent, borderBottomColor: accentDeep, shadowColor: accentDeep }, pressed && { opacity: 0.88 }]}
    >
      <Text style={styles.ctaText}>{cta}</Text>
    </Pressable>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 24, paddingBottom: 24, gap: 22 },
  brand: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: TEAL, letterSpacing: -0.6 },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: NAVY, letterSpacing: -0.6 },
  sub: { fontSize: 16.5, lineHeight: 23, color: NAVY },
  card: {
    padding: 18, borderRadius: 24, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#ECEEF3', gap: 20, overflow: 'hidden',
    shadowColor: '#0F1B3D', shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 4,
  },
  wash: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 120 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: { width: 60, alignItems: 'center', justifyContent: 'center' },
  rule: { width: 1, alignSelf: 'stretch', backgroundColor: '#DCDFE7' },
  cardTitle: { fontSize: 18.5, lineHeight: 24, fontWeight: '700', color: NAVY, letterSpacing: -0.4 },
  cardBody: { fontSize: 14.5, lineHeight: 21, color: NAVY },
  cta: {
    minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderBottomWidth: 3,
    shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3,
  },
  ctaText: { fontSize: 18, lineHeight: 23, fontWeight: '700', color: '#FFFFFF' },
  note: { marginTop: 'auto', paddingTop: 4, fontSize: 14.5, lineHeight: 21, color: NAVY, textAlign: 'center' },
});
