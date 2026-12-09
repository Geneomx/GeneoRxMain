import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppText as Text } from '@/components/AppText';
import { FormScrollView } from '@/components/FormScrollView';
import { SocialAuthButtons } from '@/components/SocialAuthButtons';
import { MaternalIcon } from '@/components/maternity/MaternalIcon';
import { MButton, MHeader } from '@/components/maternity/MaternalUI';
import { QrScannerSheet } from '@/components/maternity/QrScannerSheet';
import { useAuth } from '@/auth/AuthContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppMode } from '@/store/AppModeContext';
import { normalizeDoctorCode } from '@/api/careLinks';
import { maternity as m } from '@/theme/maternity';
import type { MaternityAuthParamList } from '@/navigation/MaternityAuthStack';

const Field: React.FC<TextInputProps & { label: string }> = ({ label, ...rest }) => (
  <View style={{ gap: 6 }}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={m.textDim} style={styles.input} {...rest} />
  </View>
);

/** Sign in to GeneoRx Maternal: the same account and server as the medication app, in the Maternal look. */
export const MaternalLoginScreen: React.FC<NativeStackScreenProps<MaternityAuthParamList, 'Login'>> = ({ navigation }) => {
  const { signIn } = useAuth();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!email || !password) { Alert.alert(t('mobile.alert.missing_info'), t('mobile.alert.enter_email_pw')); return; }
    setBusy(true);
    // A doctor code typed on the welcome screen stays pending and is offered right after sign-in.
    try { await signIn({ email, password }); }
    catch (err) { Alert.alert(t('mobile.alert.signin_failed'), err instanceof Error ? err.message : t('mobile.alert.try_again')); }
    finally { setBusy(false); }
  };
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FormScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MHeader title={t('maternal.sign_in')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
        <Field label={t('mobile.auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        <Field label={t('mobile.auth.password')} value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" />
        <MButton title={t('maternal.sign_in')} loading={busy} onPress={() => { void submit(); }} />
        <Pressable accessibilityRole="link" onPress={() => navigation.navigate('ForgotPassword')} style={styles.link}><Text style={styles.linkText}>{t('mobile.auth.forgot')}</Text></Pressable>
        <SocialAuthButtons mode="signin" />
        <Pressable accessibilityRole="link" onPress={() => navigation.replace('MaternalRegister')} style={styles.link}>
          <Text style={styles.muted}>{t('mobile.auth.no_account')} <Text style={styles.linkText}>{t('maternal.create_account')}</Text></Text>
        </Pressable>
      </FormScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
};

/** Create a GeneoRx Maternal account, optionally joining a doctor with their code or QR in the same step. */
export const MaternalRegisterScreen: React.FC<NativeStackScreenProps<MaternityAuthParamList, 'MaternalRegister'>> = ({ navigation }) => {
  const { signUp } = useAuth();
  const { t } = useTranslation();
  const { pendingDoctorCode, setPendingDoctorCode, clearPendingDoctorCode } = useAppMode();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [share, setShare] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const code = pendingDoctorCode ? normalizeDoctorCode(pendingDoctorCode) : '';

  const submit = async () => {
    if (!name || !email || !password) { Alert.alert(t('mobile.alert.missing_info'), t('mobile.alert.fill_all')); return; }
    if (password.length < 6) { Alert.alert(t('mobile.alert.weak_password'), t('mobile.alert.min_6_chars')); return; }
    if (password !== confirm) { Alert.alert(t('mobile.alert.password_mismatch'), t('mobile.alert.reenter_password')); return; }
    setBusy(true);
    try {
      const outcome = await signUp({
        name, email, phone: phone.trim() || undefined, password, password_confirmation: confirm,
        ...(code ? { doctor_code: code, share_with_doctor: share } : {}),
      });
      // The code was used (or refused) by the server with the account, so it must not be offered again later.
      clearPendingDoctorCode();
      if (outcome.doctorCodeWarning) Alert.alert(t('maternal.doctor_code'), t('maternal.code_warning', { message: outcome.doctorCodeWarning }));
      else if (outcome.linkedDoctor) Alert.alert(t('maternal.doctor_code'), t('maternal.linked', { doctor: outcome.linkedDoctor }));
    } catch (err) {
      Alert.alert(t('mobile.alert.signup_failed'), err instanceof Error ? err.message : t('mobile.alert.try_again'));
    } finally { setBusy(false); }
  };

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FormScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <MHeader title={t('maternal.create_account')} onBack={() => navigation.goBack()} backLabel={t('nav.back')} />
        <Field label={t('mobile.auth.full_name')} value={name} onChangeText={setName} autoComplete="name" placeholder="Jane Doe" />
        <Field label={t('mobile.auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" />
        <Field label={t('mobile.profile.phone_optional')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="+1 555 000 0000" />
        <Field label={t('mobile.auth.password')} value={password} onChangeText={setPassword} secureTextEntry placeholder={t('mobile.alert.min_6_chars')} />
        <Field label={t('mobile.auth.confirm_password')} value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="••••••••" />
        <View style={styles.codeBox}>
          <Text style={styles.label}>{t('maternal.doctor_code')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              accessibilityLabel={t('maternal.doctor_code')} value={pendingDoctorCode ?? ''} onChangeText={v => setPendingDoctorCode(v.trim() ? v.toUpperCase() : null)}
              placeholder="K7Q4M2XP" placeholderTextColor={m.textDim} autoCapitalize="characters" autoCorrect={false} maxLength={12} style={[styles.input, { flex: 1 }]}
            />
            <Pressable accessibilityRole="button" accessibilityLabel={t('maternal.scan_qr')} onPress={() => setScanning(true)} style={({ pressed }) => [styles.scan, pressed && { opacity: 0.7 }]}>
              <MaternalIcon name="qr" size={18} color={m.primary} strokeWidth={2} /><Text style={styles.scanText}>{t('maternal.scan_qr')}</Text>
            </Pressable>
          </View>
          {code ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: share }} onPress={() => setShare(v => !v)} style={styles.check}>
            <View style={[styles.box, share && styles.boxOn]}>{share ? <MaternalIcon name="check" size={14} color="#FFFFFF" strokeWidth={3} /> : null}</View>
            <Text style={[styles.muted, { flex: 1 }]}>{t('maternal.share_with_doctor')}</Text>
          </Pressable> : <Text style={styles.muted}>{t('maternal.doctor_code_hint')}</Text>}
        </View>
        <MButton title={t('maternal.create_account')} loading={busy} onPress={() => { void submit(); }} />
        <SocialAuthButtons mode="signup" />
        <Pressable accessibilityRole="link" onPress={() => navigation.replace('Login')} style={styles.link}>
          <Text style={styles.muted}>{t('mobile.auth.has_account')} <Text style={styles.linkText}>{t('maternal.sign_in')}</Text></Text>
        </Pressable>
        <Text style={[styles.muted, { textAlign: 'center' }]}>{t('mobile.auth.register_legal')}</Text>
      </FormScrollView>
    </KeyboardAvoidingView>
    <QrScannerSheet visible={scanning} onClose={() => setScanning(false)} onCode={setPendingDoctorCode} />
  </SafeAreaView>;
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: m.background },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40, gap: 16 },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.textSoft },
  input: { minHeight: 50, borderWidth: 1, borderColor: m.borderStrong, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, color: m.text, backgroundColor: m.surface },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: m.primary },
  muted: { fontSize: 14, lineHeight: 20, color: m.textMuted },
  codeBox: { padding: 14, borderRadius: 18, backgroundColor: m.lavenderSoft, gap: 10 },
  scan: { minHeight: 50, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1.5, borderColor: m.primary, backgroundColor: m.surface, flexDirection: 'row', alignItems: 'center', gap: 6 },
  scanText: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.primary },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: '#A89DB0', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: m.primary, borderColor: m.primary },
});
