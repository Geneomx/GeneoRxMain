import React from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/AppText';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppTabsParamList } from '@/navigation/AppTabs';
import type { ClinicTabsParamList } from '@/navigation/ClinicTabs';
import { TAB_BAR_HEIGHT } from '@/hooks/useResponsiveLayout';
import { colors, touchMin } from '@/theme';

/**
 * This bar is shared by the patient tabs and the clinician's, so the order
 * comes from whichever navigator rendered it rather than a list here.
 */
type TabKey = keyof AppTabsParamList | keyof ClinicTabsParamList;

/** English follows the flow picture; other languages keep the words they already have. */
const TAB_LABEL_KEYS: Record<TabKey, { en: string; other: string }> = {
  Home: { en: 'flow.tab.home', other: 'mobile.tab.home' },
  Progress: { en: 'mobile.tab.progress', other: 'step.6' },
  Report: { en: 'mobile.tab.report', other: 'step.8' },
  Profile: { en: 'flow.tab.profile', other: 'mobile.tab.profile' },
  Guided: { en: 'mobile.tab.guided', other: 'mobile.tab.guided' },
  Appointments: { en: 'clinic.tab.appointments', other: 'clinic.tab.appointments' },
  Messages: { en: 'clinic.tab.messages', other: 'clinic.tab.messages' },
  Patients: { en: 'clinic.tab.patients', other: 'clinic.tab.patients' },
};
/** Routes that are reached from buttons, not from the bar. The bar hides while one is open. */
const HIDDEN: string[] = ['Guided'];
const MUTED = '#5B6B70';

export const AppTabBar: React.FC<BottomTabBarProps> = ({ state, descriptors, navigation }) => {
  const { t, language } = useTranslation();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const navigationScale = Math.min(fontScale, 1.5);
  const bottomInset = Math.max(insets.bottom, 8);
  if (HIDDEN.includes(state.routes[state.index].name)) return null;

  return (
    <View style={[styles.wrap, { minHeight: TAB_BAR_HEIGHT + bottomInset, height: Math.max(TAB_BAR_HEIGHT, 34 + 30 * navigationScale) + bottomInset, paddingBottom: bottomInset }]}>
      {state.routes.map((route, index) => {
        if (HIDDEN.includes(route.name)) return null;
        const focused = state.index === index;
        const color = focused ? colors.primary : MUTED;
        const icon = descriptors[route.key].options.tabBarIcon?.({ focused, color, size: 24 });
        const keys = TAB_LABEL_KEYS[route.name as TabKey];
        const label = keys ? t(language === 'en' ? keys.en : keys.other) : route.name;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
        };
        return (
          <Pressable key={route.key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={focused ? { selected: true } : {}}
            onPress={onPress} onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })} style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}>
            {icon}
            <Text maxFontSizeMultiplier={1.5} numberOfLines={1} style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: '#E3E8EA', paddingTop: 8, paddingHorizontal: 8 },
  item: { flex: 1, minWidth: 0, minHeight: touchMin, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontSize: 12.5, lineHeight: 17, fontWeight: '600', textAlign: 'center', maxWidth: '100%' },
});
