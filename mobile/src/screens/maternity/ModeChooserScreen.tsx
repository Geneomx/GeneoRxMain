import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon, type MaternalIconName } from '@/components/maternity/MaternalIcon';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppMode, type AppMode } from '@/store/AppModeContext';
import { maternity as m } from '@/theme/maternity';

/** First screen when the app opens signed out: pick GeneoRx Maternal or today's medication tracker. */
export const ModeChooserScreen: React.FC = () => {
  const { t } = useTranslation();
  const { setMode } = useAppMode();
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.brand}>GeneoRx</Text>
      <View style={{ gap: 8 }}>
        <Text accessibilityRole="header" style={styles.title}>{t('mode.title')}</Text>
        <Text style={styles.sub}>{t('mode.sub')}</Text>
      </View>
      <ModeCard
        mode="maternity" onPick={setMode} icon="mother" accent={m.primary} tagColor={m.primary} bg={m.lavenderSoft} border="#E2D3EA"
        title={t('mode.maternal')} tag={t('mode.maternal_tag')} body={t('mode.maternal_body')}
      />
      <ModeCard
        mode="medication" onPick={setMode} icon="pill" accent="#0071E3" tagColor="#0060C0" bg="#F2F7FD" border="#D6E6F8"
        title={t('mode.medication')} tag={t('mode.medication_tag')} body={t('mode.medication_body')}
      />
      <Text style={styles.note}>{t('mode.invite_note')}</Text>
    </ScrollView>
  </SafeAreaView>;
};

const ModeCard: React.FC<{
  mode: AppMode; onPick: (mode: AppMode) => void; icon: MaternalIconName; accent: string; tagColor: string; bg: string; border: string;
  title: string; tag: string; body: string;
}> = ({ mode, onPick, icon, accent, tagColor, bg, border, title, tag, body }) => (
  <Pressable
    accessibilityRole="button" accessibilityLabel={`${title}. ${tag}. ${body}`}
    onPress={() => onPick(mode)}
    style={({ pressed }) => [styles.card, { backgroundColor: bg, borderColor: border }, pressed && { opacity: 0.8 }]}
  >
    <View style={styles.cardTop}>
      <View style={[styles.cardIcon, { backgroundColor: accent }]}><MaternalIcon name={icon} size={26} color="#FFFFFF" /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={[styles.cardTag, { color: tagColor }]}>{tag}</Text>
      </View>
      <MaternalIcon name="chevron" size={20} color={tagColor} strokeWidth={2} />
    </View>
    <Text style={styles.cardBody}>{body}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.background },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24, gap: 22 },
  brand: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: m.teal, letterSpacing: -0.5 },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700', color: m.text },
  sub: { fontSize: 15, lineHeight: 22, color: m.textMuted },
  card: { padding: 20, borderRadius: 22, borderWidth: 1.5, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: m.text },
  cardTag: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  cardBody: { fontSize: 14, lineHeight: 21, color: '#4A4452' },
  note: { marginTop: 'auto', fontSize: 13, lineHeight: 19, color: m.textMuted, textAlign: 'center' },
});
