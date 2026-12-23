import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '@/navigation/AuthStack';
import { AmbientBackground } from '@/components/AmbientBackground';
import { BrandIdentity } from '@/components/BrandHeader';
import { AppIcon } from '@/components/AppIcon';
import { WelcomeArt } from '@/components/WelcomeArt';
import { FlowButton } from '@/screens/flow/FlowUI';
import { LanguageSelector } from '@/components/LanguageSelector';
import { useAuth } from '@/auth/AuthContext';
import { useLanguage } from '@/store/LanguageContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { translate } from '@/content/siteTranslations';
import { colors } from '@/theme';
import { useToast } from '@/components/Toast';
import { useAppMode } from '@/store/AppModeContext';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'>;

/** Step 1 of the first visit, as in the flow picture: title, a short paragraph, a picture, four tick lines, Get Started. */
export const WelcomeScreen: React.FC<Props> = ({ navigation }) => {
  const { continueAsGuest } = useAuth();
  const { setMode } = useAppMode();
  const { language } = useLanguage();
  const { page } = useResponsiveLayout();
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const { fontScale } = useWindowDimensions();
  const largeText = fontScale > 1.3;
  const t = (key: string) => translate(key, language.code);
  const start = async () => {
    if (starting) return;
    setStarting(true);
    try { await continueAsGuest(); }
    catch { toast.show(t('mobile.alert.try_again'), 'error'); }
    finally { setStarting(false); }
  };
  // Back (the arrow or the phone's own Back) returns to the "How would you like us to support you" page.
  const backToSpaces = () => setMode(null);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused()) return false;
      setMode(null);
      return true;
    });
    return () => sub.remove();
  }, [navigation, setMode]);
  const header = <View style={[page, styles.header, largeText && styles.headerStacked]}>
    <View style={styles.headerLeft}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('nav.back')} hitSlop={8} onPress={backToSpaces} style={styles.back}>
        <View style={{ transform: [{ rotate: '180deg' }] }}><AppIcon name="chevron" size={20} color={colors.pine} /></View>
      </Pressable>
      <BrandIdentity />
    </View>
    <LanguageSelector compact />
  </View>;
  const actions = <>
    <FlowButton title={t('flow.welcome_cta')} arrow loading={starting} onPress={() => { void start(); }} />
    <View style={styles.links}>
      <Pressable accessibilityRole="link" onPress={() => navigation.navigate('Login')} style={styles.linkHit}><Text style={styles.link}>{t('nav.signin')}</Text></Pressable>
      <Text style={styles.linkDot}>·</Text>
      <Pressable accessibilityRole="link" onPress={() => navigation.navigate('Register')} style={styles.linkHit}><Text style={styles.link}>{t('cta.register')}</Text></Pressable>
    </View>
    <Text style={styles.legal}>{t('welcome.legal')}</Text>
  </>;
  return <SafeAreaView style={styles.safe} edges={largeText ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}>
    <AmbientBackground />
    {!largeText ? header : null}
    <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={largeText ? styles.largeScroll : styles.scroll}>
      {largeText ? header : null}
      <View style={[page, styles.content]}>
        <View style={styles.intro}>
          <Text accessibilityRole="header" style={styles.title}>{t('flow.welcome_title')}</Text>
          <Text style={styles.body}>{t('flow.welcome_body')}</Text>
        </View>
        <View style={styles.art} accessible={false}>
          <View style={[styles.blob, styles.blobA]} /><View style={[styles.blob, styles.blobB]} />
          <WelcomeArt width={128} />
        </View>
        <View style={styles.points}>
          {[1, 2, 3, 4].map(index => <View key={index} style={[styles.point, index > 1 && styles.pointLine]}><View style={styles.tick}><AppIcon name="check" size={13} color={colors.onPrimary} /></View><Text style={styles.pointText}>{t('flow.welcome_' + index)}</Text></View>)}
        </View>
      </View>
    </ScrollView>
    {!largeText ? <SafeAreaView edges={['bottom']} style={styles.footer}><View style={[page, styles.actions]}>{actions}</View></SafeAreaView> : null}
  </SafeAreaView>;
};
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 12 },
  headerStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 6 },
  largeScroll: { paddingBottom: 24, gap: 20 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft },
  content: { gap: 14 }, intro: { gap: 6 },
  art: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 26, backgroundColor: '#E4F4F1', overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: '#FFFFFF', opacity: 0.55 },
  blobA: { width: 150, height: 150, left: -46, top: -58 }, blobB: { width: 190, height: 190, right: -70, bottom: -96 },
  points: {
    paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSoft,
    shadowColor: '#0F1B3D', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40, paddingVertical: 8 },
  pointLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSoft },
  tick: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  pointText: { flex: 1, fontSize: 15.5, lineHeight: 21, color: colors.text },
  title: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.8, color: colors.pine },
  body: { fontSize: 16, lineHeight: 23, color: colors.textMuted },
  benefits: { paddingHorizontal: 16, borderRadius: 26, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderSoft },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary50, alignItems: 'center', justifyContent: 'center' },
  benefitText: { flex: 1, fontSize: 17, lineHeight: 25, color: colors.text },
  footer: { backgroundColor: colors.background },
  actions: { gap: 4, paddingTop: 12, paddingBottom: 8 },
  links: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 8 },
  linkHit: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  link: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: colors.primary },
  linkDot: { fontSize: 16, color: colors.textDim },
  secondary: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 12 },
  guest: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  guestText: { fontSize: 16, lineHeight: 24, color: colors.textMuted },
  legal: { fontSize: 12.5, lineHeight: 18, color: colors.textMuted, textAlign: 'center' },
});
