import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
  card: { padding: 16, borderRadius: maternityRadius.card, backgroundColor: m.surface, borderWidth: 1, borderColor: m.border, gap: 8 },
});
