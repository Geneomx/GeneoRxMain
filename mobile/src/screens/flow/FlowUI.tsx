// The look shared by every numbered step: a back arrow and progress bar on top,
// a large title, the step's content, and one wide button at the bottom.

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, type ScrollViewInstance, type StyleProp, StyleSheet, View, type ViewInstance, type ViewStyle } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { AppText as Text } from '@/components/AppText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { FormScrollView } from '@/components/FormScrollView';
import { useFlow } from '@/store/FlowContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { colors } from '@/theme';

/** Colours of the flow picture that are not part of the app-wide theme. */
export const flowColors = {
  teal: colors.primary,
  mint: '#E6F4F2',
  mintBorder: '#BFE0DB',
  coralBg: '#FDEEE9',
  coralBorder: '#F6CFC4',
  coral: '#D9543A',
  sandBg: '#FFF6E0',
  sandBorder: '#F3E3B5',
  line: '#E3E8EA',
  track: '#DDE5E6',
  ink: '#12262B',
  muted: '#5B6B70',
};

export type FlowAction = { title: string; onPress: () => void; disabled?: boolean; loading?: boolean; arrow?: boolean; icon?: AppIconName };

export const FlowButton: React.FC<FlowAction & { variant?: 'solid' | 'outline'; style?: ViewStyle }> = ({ title, onPress, disabled, loading, arrow, icon, variant = 'solid', style }) => {
  const off = disabled || loading;
  const solid = variant === 'solid';
  const tint = solid ? colors.onPrimary : flowColors.teal;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: !!off, busy: !!loading }} disabled={off} onPress={onPress}
    style={({ pressed }) => [ui.button, solid ? ui.buttonSolid : ui.buttonOutline, off && { opacity: 0.45 }, pressed && !off && { opacity: 0.8 }, style]}>
    {loading ? <ActivityIndicator color={tint} /> : <>
      {icon ? <AppIcon name={icon} size={20} color={tint} /> : null}
      <Text style={[ui.buttonText, { color: tint }]}>{title}</Text>
      {arrow ? <AppIcon name="arrow" size={20} color={tint} /> : null}
    </>}
  </Pressable>;
};

/** Leaves the open flow: back to the tab the person came from. */
export function useLeaveFlow() {
  const flow = useFlow();
  const navigation = useNavigation();
  return () => {
    Keyboard.dismiss();
    flow.close();
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Home' as never);
  };
}

export const FlowPage: React.FC<React.PropsWithChildren<{
  title: string;
  sub?: string;
  primary?: FlowAction;
  secondary?: FlowAction;
  /** Shown above the buttons, for example a save error. */
  notice?: string | null;
  /** Shown to the right of the progress bar, for example "+" on a legacy step. */
  headerRight?: React.ReactNode;
  /** The last screen of the first visit has no bar and no back arrow. */
  bare?: boolean;
  /** Centre the content, used by "Baseline saved". */
  centered?: boolean;
  onBack?: () => void;
  busy?: boolean;
}>> = ({ title, sub, primary, secondary, notice, headerRight, bare, centered, onBack, busy, children }) => {
  const flow = useFlow();
  const leave = useLeaveFlow();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { horizontal } = useResponsiveLayout();
  // "Baseline saved" is the result of the steps, not one of them, so it has no segment.
  const barSteps: string[] = flow.steps.filter(id => id !== 'saved');
  const position = flow.step ? barSteps.indexOf(flow.step) : -1;

  const goBack = () => {
    if (busy) return;
    Keyboard.dismiss();
    if (onBack) onBack();
    else if (!flow.back()) leave();
  };
  useFocusEffect(React.useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => subscription.remove();
  }, [flow.flow, busy, onBack]));

  // Android draws edge to edge, so the screen is lifted above the keyboard by hand.
  const viewport = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance | null>(null);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(Keyboard.metrics()?.screenY ?? null);
  const [overlap, setOverlap] = useState(0);
  const measure = () => {
    if (Platform.OS !== 'android' || keyboardTop === null) { setOverlap(0); return; }
    viewport.current?.measureInWindow((_x, y, _width, height) => setOverlap(Math.max(0, Math.max(y, insets.top) + height - keyboardTop)));
  };
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', event => setKeyboardTop(event.endCoordinates.screenY));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardTop(null));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  useEffect(measure, [keyboardTop, insets.top]);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [flow.step]);

  return <SafeAreaView style={ui.safe} edges={['top', 'left', 'right']}>
    <View ref={viewport} collapsable={false} onLayout={measure} style={{ flex: 1, paddingBottom: overlap }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={insets.top}>
        {bare ? null : <View style={[ui.header, { paddingHorizontal: horizontal }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('nav.back')} disabled={busy} onPress={goBack} hitSlop={8} style={({ pressed }) => [ui.back, pressed && { opacity: 0.6 }]}>
            <View style={{ transform: [{ rotate: '180deg' }] }}><AppIcon name="chevron" size={22} color={flowColors.ink} /></View>
          </Pressable>
          {position >= 0 ? <View style={ui.segments} accessible accessibilityRole="progressbar" accessibilityLabel={t('flow.step_count', { current: position + 1, total: barSteps.length })} accessibilityValue={{ min: 0, max: barSteps.length, now: position + 1 }}>
            {barSteps.map((id, index) => <View key={id} style={[ui.segment, index <= position && ui.segmentOn]} />)}
          </View> : <View style={{ flex: 1 }} />}
          {headerRight ?? <View style={{ width: 8 }} />}
        </View>}
        <FormScrollView ref={scroll} style={{ flex: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[{ paddingHorizontal: horizontal, paddingTop: bare ? 32 : 10, paddingBottom: 28, gap: 16 }, centered && { flexGrow: 1, justifyContent: 'center' }]}>
          <View style={[{ gap: 8 }, centered && { alignItems: 'center' }]}>
            <Text accessibilityRole="header" style={[ui.title, centered && { textAlign: 'center' }]}>{title}</Text>
            {sub ? <Text style={[ui.sub, centered && { textAlign: 'center' }]}>{sub}</Text> : null}
          </View>
          {children}
        </FormScrollView>
        {primary || secondary ? <View style={[ui.dock, { paddingHorizontal: horizontal, paddingBottom: keyboardTop === null ? Math.max(insets.bottom, 14) : 10 }]}>
          {notice ? <Text accessibilityRole="alert" style={ui.notice}>{notice}</Text> : null}
          {primary ? <FlowButton {...primary} /> : null}
          {secondary && keyboardTop === null ? <FlowButton {...secondary} variant="outline" /> : null}
        </View> : null}
      </KeyboardAvoidingView>
    </View>
  </SafeAreaView>;
};

/** A white card with a thin outline; `tone` paints the soft coloured cards of the picture. */
export const FlowCard: React.FC<React.PropsWithChildren<{ tone?: 'plain' | 'mint' | 'coral' | 'sand'; style?: StyleProp<ViewStyle> }>> = ({ tone = 'plain', style, children }) =>
  <View style={[ui.card, tone === 'mint' && ui.cardMint, tone === 'coral' && ui.cardCoral, tone === 'sand' && ui.cardSand, style]}>{children}</View>;

export const IconBadge: React.FC<{ name: AppIconName; tone?: 'mint' | 'coral' | 'sand' | 'white'; size?: number }> = ({ name, tone = 'mint', size = 40 }) =>
  <View accessible={false} style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), alignItems: 'center', justifyContent: 'center', backgroundColor: tone === 'coral' ? '#FBD9CF' : tone === 'sand' ? '#FBE9B8' : tone === 'white' ? '#FFFFFF' : flowColors.mint }}>
    <AppIcon name={name} size={Math.round(size * 0.52)} color={tone === 'coral' ? flowColors.coral : tone === 'sand' ? '#9A6A12' : flowColors.teal} />
  </View>;

/** A row that opens something: icon, title, one line of detail, chevron. */
export const FlowRow: React.FC<{ icon: AppIconName; title: string; detail?: string; detailTint?: string; tone?: 'mint' | 'coral' | 'sand'; onPress: () => void }> = ({ icon, title, detail, detailTint, tone = 'mint', onPress }) =>
  <Pressable accessibilityRole="button" accessibilityLabel={[title, detail].filter(Boolean).join('. ')} onPress={onPress} style={({ pressed }) => [ui.card, ui.row, pressed && { opacity: 0.7 }]}>
    <IconBadge name={icon} tone={tone} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={ui.rowTitle}>{title}</Text>
      {detail ? <Text style={[ui.rowDetail, detailTint ? { color: detailTint, fontWeight: '600' } : null]}>{detail}</Text> : null}
    </View>
    <AppIcon name="chevron" size={18} color={flowColors.muted} />
  </Pressable>;

export const CheckRow: React.FC<{ label: string; checked: boolean; onPress: () => void; detail?: string }> = ({ label, checked, onPress, detail }) =>
  <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onPress} style={({ pressed }) => [ui.checkRow, pressed && { opacity: 0.7 }]}>
    <View style={[ui.box, checked && ui.boxOn]}>{checked ? <AppIcon name="check" size={16} color={colors.onPrimary} /> : null}</View>
    <View style={{ flex: 1, gap: 2 }}><Text style={ui.rowTitle}>{label}</Text>{detail ? <Text style={ui.rowDetail}>{detail}</Text> : null}</View>
  </Pressable>;

export const RadioCard: React.FC<{ title: string; detail: string; selected: boolean; onPress: () => void }> = ({ title, detail, selected, onPress }) =>
  <Pressable accessibilityRole="radio" accessibilityLabel={`${title}. ${detail}`} accessibilityState={{ selected }} onPress={onPress} style={({ pressed }) => [ui.card, ui.row, selected && ui.radioOn, pressed && { opacity: 0.75 }]}>
    <View style={[ui.radio, selected && ui.radioDotOn]}>{selected ? <AppIcon name="check" size={15} color={colors.onPrimary} /> : null}</View>
    <View style={{ flex: 1, gap: 2 }}><Text style={ui.rowTitle}>{title}</Text><Text style={ui.rowDetail}>{detail}</Text></View>
  </Pressable>;

const THUMB = 22;
/** A 0 to 10 slider. An unanswered rating has no thumb and reads "—". */
export const Slider10: React.FC<{ label: string; value: number | null; onChange: (value: number) => void; onDone?: (value: number) => void }> = ({ label, value, onChange, onDone }) => {
  const [width, setWidth] = useState(0);
  const last = useRef<number | null>(value);
  const at = (x: number) => Math.max(0, Math.min(10, Math.round(((x - THUMB / 2) / Math.max(1, width - THUMB)) * 10)));
  const move = (x: number) => { const next = at(x); if (next !== last.current) { last.current = next; onChange(next); } };
  const step = (delta: number) => { const next = Math.max(0, Math.min(10, (value ?? 5) + delta)); last.current = next; onChange(next); onDone?.(next); };
  const fraction = value === null ? 0 : value / 10;
  return <View
    accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 10, now: value ?? undefined, text: value === null ? '—' : `${value} / 10` }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={event => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    onLayout={event => setWidth(event.nativeEvent.layout.width)} style={ui.sliderHit}
    onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
    onResponderGrant={event => move(event.nativeEvent.locationX)} onResponderMove={event => move(event.nativeEvent.locationX)}
    onResponderRelease={() => { if (last.current !== null) onDone?.(last.current); }}>
    <View pointerEvents="none" style={ui.sliderTrack}><View style={[ui.sliderFill, { width: value === null ? 0 : THUMB / 2 + fraction * Math.max(0, width - THUMB) }]} /></View>
    {value === null ? null : <View pointerEvents="none" style={[ui.sliderThumb, { left: fraction * Math.max(0, width - THUMB) }]} />}
  </View>;
};

/** One rating line: icon, name, "6 / 10" on the right, slider underneath. */
export const RatingLine: React.FC<{ icon?: AppIconName; label: string; value: number | null; onChange: (value: number) => void; onDone?: (value: number) => void }> = ({ icon, label, value, onChange, onDone }) =>
  <View style={{ gap: 4 }}>
    <View style={ui.ratingHead}>
      {icon ? <AppIcon name={icon} size={22} color={flowColors.teal} /> : null}
      <Text style={[ui.rowTitle, { flex: 1 }]}>{label}</Text>
      <Text style={ui.ratingValue}>{value === null ? '—' : value}<Text style={ui.ratingOutOf}> / 10</Text></Text>
    </View>
    <Slider10 label={label} value={value} onChange={onChange} onDone={onDone} />
  </View>;

export const ui = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  segments: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: flowColors.track },
  segmentOn: { backgroundColor: flowColors.teal },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: flowColors.ink },
  sub: { fontSize: 16, lineHeight: 23, color: flowColors.muted },
  dock: { paddingTop: 10, gap: 10, backgroundColor: colors.background },
  notice: { fontSize: 15, lineHeight: 21, color: colors.danger },
  button: { minHeight: 54, borderRadius: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  buttonSolid: { backgroundColor: flowColors.teal },
  buttonOutline: { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: flowColors.teal },
  buttonText: { fontSize: 17, lineHeight: 22, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: flowColors.line, padding: 14, gap: 10 },
  cardMint: { backgroundColor: flowColors.mint, borderColor: flowColors.mintBorder },
  cardCoral: { backgroundColor: flowColors.coralBg, borderColor: flowColors.coralBorder },
  cardSand: { backgroundColor: flowColors.sandBg, borderColor: flowColors.sandBorder },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: flowColors.ink },
  rowDetail: { fontSize: 14, lineHeight: 20, color: flowColors.muted },
  checkRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: flowColors.line },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: '#9AA8AC', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  boxOn: { backgroundColor: flowColors.teal, borderColor: flowColors.teal },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#9AA8AC', alignItems: 'center', justifyContent: 'center' },
  radioDotOn: { backgroundColor: flowColors.teal, borderColor: flowColors.teal },
  radioOn: { backgroundColor: flowColors.mint, borderColor: flowColors.teal },
  sliderHit: { height: 40, justifyContent: 'center' },
  sliderTrack: { height: 6, borderRadius: 3, backgroundColor: flowColors.track, overflow: 'hidden' },
  sliderFill: { height: 6, borderRadius: 3, backgroundColor: flowColors.teal },
  sliderThumb: { position: 'absolute', top: (40 - THUMB) / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: flowColors.teal, borderWidth: 3, borderColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(0,0,0,0.25)' },
  ratingHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ratingValue: { fontSize: 17, lineHeight: 22, fontWeight: '700', color: flowColors.ink },
  ratingOutOf: { fontSize: 15, fontWeight: '500', color: flowColors.muted },
  label: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: flowColors.ink },
  body: { fontSize: 15, lineHeight: 22, color: flowColors.ink },
  link: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: flowColors.teal },
});
