import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { MaternalIcon, type MaternalIconName } from '@/components/maternity/MaternalIcon';
import { MButton } from '@/components/maternity/MaternalUI';
import { QrScannerSheet } from '@/components/maternity/QrScannerSheet';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppMode } from '@/store/AppModeContext';
import { maternity as m } from '@/theme/maternity';
import type { MaternityAuthParamList } from '@/navigation/MaternityAuthStack';

type Props = NativeStackScreenProps<MaternityAuthParamList, 'MaternalWelcome'>;

/** GeneoRx Maternal's own front door: the brand panel from the mockup, the optional doctor code, and sign-up / sign-in. */
export const MaternalWelcomeScreen: React.FC<Props> = ({ navigation }) => {
  const { t } = useTranslation();
  const { setMode, pendingDoctorCode, setPendingDoctorCode } = useAppMode();
  const [scanning, setScanning] = useState(false);
  // The phone's Back returns to the "How would you like us to support you" page.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      setMode(null);
      return true;
    });
    return () => sub.remove();
  }, [navigation, setMode]);
  const values: { icon: MaternalIconName; key: string }[] = [
    { icon: 'pulse', key: 'maternal.value_monitor' },
    { icon: 'team', key: 'maternal.value_connect' },
    { icon: 'shield', key: 'maternal.value_support' },
    { icon: 'heart', key: 'maternal.value_mental' },
  ];
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Pressable accessibilityRole="button" onPress={() => setMode('medication')} style={styles.switch} hitSlop={6}>
        <MaternalIcon name="swap" size={16} color={m.primary} strokeWidth={2} />
        <Text style={styles.switchText}>{t('mode.switch_to_medication')}</Text>
      </Pressable>
      <View>
        <Text style={styles.brand}>GeneoRx</Text>
        <Text style={styles.brandSub}>{t('maternal.brand')}</Text>
        <Text accessibilityRole="header" style={styles.tagline}>{t('maternal.tagline')}</Text>
      </View>
      <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.heroCircle}><MaternalIcon name="mother" size={56} color={m.primary} strokeWidth={1.4} /></View>
      </View>
      <View style={styles.values}>
        {values.map(v => <View key={v.key} style={styles.value}>
          <View style={styles.valueIcon}><MaternalIcon name={v.icon} size={18} color={m.primary} strokeWidth={2} /></View>
          <Text style={styles.valueText}>{t(v.key)}</Text>
        </View>)}
      </View>
      <View style={styles.codeBox}>
        <Text nativeID="doctorCodeLabel" style={styles.codeLabel}>{t('maternal.doctor_code')}</Text>
        <View style={styles.codeRow}>
          <TextInput
            accessibilityLabelledBy="doctorCodeLabel" accessibilityLabel={t('maternal.doctor_code')}
            value={pendingDoctorCode ?? ''} onChangeText={v => setPendingDoctorCode(v.trim() ? v.toUpperCase() : null)}
            placeholder="K7Q4M2XP" placeholderTextColor={m.textDim} autoCapitalize="characters" autoCorrect={false} maxLength={12}
            style={styles.codeInput}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={t('maternal.scan_qr')} onPress={() => setScanning(true)} style={({ pressed }) => [styles.scan, pressed && { opacity: 0.7 }]}>
            <MaternalIcon name="qr" size={18} color={m.primary} strokeWidth={2} />
            <Text style={styles.scanText}>{t('maternal.scan_qr')}</Text>
          </Pressable>
        </View>
        <Text style={styles.codeHint}>{t('maternal.doctor_code_hint')}</Text>
      </View>
      <View style={{ gap: 12 }}>
        <MButton title={t('maternal.create_account')} onPress={() => navigation.navigate('MaternalRegister')} />
        <MButton title={t('maternal.sign_in')} variant="outline" onPress={() => navigation.navigate('Login')} />
        <Text style={styles.small}>{t('maternal.same_account')}</Text>
      </View>
    </ScrollView>
    <QrScannerSheet visible={scanning} onClose={() => setScanning(false)} onCode={setPendingDoctorCode} />
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.background },
  content: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24, gap: 18 },
  switch: { alignSelf: 'flex-start', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  switchText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.primary },
  brand: { fontSize: 30, lineHeight: 36, fontWeight: '700', color: m.teal, letterSpacing: -0.5 },
  brandSub: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: m.primary, letterSpacing: 6 },
  tagline: { marginTop: 6, fontSize: 15, lineHeight: 21, fontWeight: '600', color: m.text },
  hero: { height: 120, borderRadius: 20, backgroundColor: '#F3ECEF', alignItems: 'center', justifyContent: 'center' },
  heroCircle: { width: 92, height: 92, borderRadius: 46, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  values: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  value: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 8 },
  valueIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: m.lavender, alignItems: 'center', justifyContent: 'center' },
  valueText: { flex: 1, fontSize: 14, lineHeight: 19, color: m.textSoft },
  codeBox: { padding: 14, borderRadius: 18, backgroundColor: m.lavenderSoft, gap: 8 },
  codeLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.textSoft },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeInput: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: m.borderStrong, borderRadius: 12, paddingHorizontal: 12, fontSize: 16, letterSpacing: 1, color: m.text, backgroundColor: m.surface },
  scan: { minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: m.primary, backgroundColor: m.surface, flexDirection: 'row', alignItems: 'center', gap: 6 },
  scanText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.primary },
  codeHint: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  small: { fontSize: 13, lineHeight: 18, color: m.textMuted, textAlign: 'center' },
});
