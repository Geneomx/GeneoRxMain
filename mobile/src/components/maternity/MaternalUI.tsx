import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/AppText';
import { maternity as m, maternityRadius } from '@/theme/maternity';
import { MaternalIcon, type MaternalIconName } from './MaternalIcon';

/** Purple pill button from the mockup. 48dp tall, so it is also the touch target. */
export const MButton: React.FC<{
  title: string; onPress?: () => void; variant?: 'primary' | 'outline'; loading?: boolean; disabled?: boolean;
  icon?: MaternalIconName; style?: StyleProp<ViewStyle>;
}> = ({ title, onPress, variant = 'primary', loading = false, disabled = false, icon, style }) => {
  const primary = variant === 'primary';
  const color = primary ? m.onPrimary : m.primary;
  const off = disabled || loading;
  return <Pressable
    accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: off, busy: loading }}
    disabled={off} onPress={onPress}
    style={({ pressed }) => [styles.button, primary ? styles.primary : styles.outline, pressed && !off && { opacity: 0.75 }, off && !loading && { opacity: 0.5 }, style]}
  >
    {loading ? <ActivityIndicator color={color} /> : <>
      {icon ? <MaternalIcon name={icon} size={18} color={color} strokeWidth={2.2} /> : null}
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </>}
  </Pressable>;
};

/** Back arrow + centred title, as on every inner screen of the mockup. */
export const MHeader: React.FC<{ title: string; onBack?: () => void; right?: React.ReactNode; backLabel?: string }> = ({ title, onBack, right, backLabel = 'Back' }) => (
  <View style={styles.header}>
    <View style={styles.headerSide}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} hitSlop={8} style={styles.headerBtn}><MaternalIcon name="back" size={22} color={m.text} strokeWidth={2} /></Pressable> : null}
    </View>
    <Text accessibilityRole="header" style={styles.headerTitle} numberOfLines={1}>{title}</Text>
    <View style={[styles.headerSide, { alignItems: 'flex-end' }]}>{right}</View>
  </View>
);

/** Rounded icon tile used in list rows (Today's Tasks, More). */
export const MIconTile: React.FC<{ name: MaternalIconName; bg: string; color: string; size?: number }> = ({ name, bg, color, size = 40 }) => (
  <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
    <MaternalIcon name={name} size={size * 0.55} color={color} />
  </View>
);

/** A tappable row: icon tile, title, subtitle, and a chevron or a right-hand element. */
export const MRow: React.FC<{
  icon: MaternalIconName; iconBg: string; iconColor: string; title: string; subtitle?: string;
  onPress?: () => void; right?: React.ReactNode; style?: StyleProp<ViewStyle>;
}> = ({ icon, iconBg, iconColor, title, subtitle, onPress, right, style }) => (
  <Pressable
    accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
    onPress={onPress} disabled={!onPress}
    style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }, style]}
  >
    <MIconTile name={icon} bg={iconBg} color={iconColor} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.rowTitle}>{title}</Text>
      {subtitle ? <Text style={styles.rowSub}>{subtitle}</Text> : null}
    </View>
    {right ?? (onPress ? <MaternalIcon name="chevron" size={16} color={m.textDim} strokeWidth={2} /> : null)}
  </Pressable>
);

export const MCard: React.FC<{ children: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({ children, style }) => (
  <View style={[styles.card, style]}>{children}</View>
);

/** Two or three options in a lavender track, as in the mockup's Pregnancy / Postpartum toggle. */
export function MSegment<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T) => void; label?: string;
}) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.segment}>
    {options.map(o => {
      const on = o.value === value;
      return <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)}
        style={[styles.segmentItem, on && styles.segmentOn]}>
        <Text style={[styles.segmentText, on && { color: m.onPrimary, fontWeight: '700' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{o.label}</Text>
      </Pressable>;
    })}
  </View>;
}

/** Labelled text box in the Maternal look. */
export const MField: React.FC<TextInputProps & { label: string; hint?: string }> = ({ label, hint, style, ...rest }) => (
  <View style={{ gap: 6 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={m.textDim} style={[styles.field, rest.multiline && { minHeight: 76, paddingTop: 12, textAlignVertical: 'top' }, style]} {...rest} />
    {hint ? <Text style={styles.rowSub}>{hint}</Text> : null}
  </View>
);

/** Month / day / year boxes that keep an ISO date (YYYY-MM-DD) as the value. */
export const MDateField: React.FC<{ label: string; value: string; onChange: (iso: string) => void; error?: string | null; hint?: string; placeholders: [string, string, string] }> = ({ label, value, onChange, error, hint, placeholders }) => {
  const [year = '', month = '', day = ''] = value.split('-');
  const set = (part: 0 | 1 | 2, next: string) => {
    const parts = [year, month, day];
    parts[part] = next.replace(/\D/g, '');
    onChange(parts.every(p => !p) ? '' : parts.join('-'));
  };
  const box = (part: 0 | 1 | 2, v: string, max: number, ph: string, flex: number) => (
    <TextInput accessibilityLabel={`${label}, ${ph}`} value={v} onChangeText={t => set(part, t)} maxLength={max} placeholder={ph}
      placeholderTextColor={m.textDim} keyboardType="number-pad" style={[styles.field, { flex, textAlign: 'center' }, error ? { borderColor: m.danger } : null]} />
  );
  return <View style={{ gap: 6 }}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {box(1, month, 2, placeholders[0], 1)}{box(2, day, 2, placeholders[1], 1)}{box(0, year, 4, placeholders[2], 1.4)}
    </View>
    {error ? <Text accessibilityLiveRegion="polite" style={[styles.rowSub, { color: m.danger }]}>{error}</Text> : hint ? <Text style={styles.rowSub}>{hint}</Text> : null}
  </View>;
};

/** Thin purple progress bar. */
export const MProgress: React.FC<{ value: number; label?: string }> = ({ value, label }) => (
  <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={styles.track}>
    <View style={[styles.fill, { width: `${Math.max(2, Math.min(100, value * 100))}%` }]} />
  </View>
);

const styles = StyleSheet.create({
  button: { minHeight: 50, borderRadius: maternityRadius.pill, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primary: { backgroundColor: m.primary },
  outline: { backgroundColor: m.surface, borderWidth: 1.5, borderColor: m.primary },
  buttonText: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  headerSide: { width: 48 },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, lineHeight: 24, fontWeight: '700', color: m.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 12, borderRadius: maternityRadius.row, backgroundColor: m.surface, borderWidth: 1, borderColor: m.border },
  rowTitle: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: m.text },
  rowSub: { fontSize: 13, lineHeight: 18, color: m.textMuted },
  segment: { flexDirection: 'row', padding: 4, borderRadius: maternityRadius.pill, backgroundColor: m.segment, gap: 4 },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: maternityRadius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentOn: { backgroundColor: m.primary },
  segmentText: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: m.textSoft },
  fieldLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: m.textSoft },
  field: { minHeight: 50, borderWidth: 1, borderColor: m.borderStrong, borderRadius: 14, paddingHorizontal: 14, fontSize: 16, color: m.text, backgroundColor: m.surface },
  track: { height: 8, borderRadius: 4, backgroundColor: m.lavender, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: m.primary },
  card: { padding: 16, borderRadius: maternityRadius.card, backgroundColor: m.surface, borderWidth: 1, borderColor: m.border, gap: 8 },
});
