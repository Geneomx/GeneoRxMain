import React, { useEffect } from 'react';
import { Appearance } from 'react-native';
import { VisualPreferencesProvider } from '@/store/VisualPreferencesContext';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/auth/AuthContext';
import { MedCatalogProvider } from '@/store/MedCatalogContext';
import { ProfileProvider } from '@/store/ProfileContext';
import { AppModeProvider, useAppMode } from '@/store/AppModeContext';
import { WizardProvider } from '@/store/WizardContext';
import { LanguageProvider } from '@/store/LanguageContext';
import { RootNavigator } from '@/navigation/RootNavigator';
import { OnboardingModal } from '@/components/OnboardingModal';
import { ToastProvider } from '@/components/Toast';
import { AppStatusOverlays } from '@/components/AppStatusOverlays';
import { TypographyProvider } from '@/store/TypographyContext';

/** The first-run intro describes the medication tracker, so it waits until that mode is picked (never over the mode chooser or Maternal). */
function MedicationOnboarding() {
  const { mode } = useAppMode();
  return mode === 'medication' ? <OnboardingModal /> : null;
}

export default function App() {
  useEffect(() => { Appearance.setColorScheme('light'); }, []);
  return (
    <SafeAreaProvider><VisualPreferencesProvider><TypographyProvider>
      <AuthProvider>
        <LanguageProvider>
          <MedCatalogProvider>
            <WizardProvider>
              <ProfileProvider>
                <AppModeProvider>
                <ToastProvider>
                <StatusBar style="dark" />
                <RootNavigator />
                <AppStatusOverlays />
                <MedicationOnboarding />
                </ToastProvider>
                </AppModeProvider>
              </ProfileProvider>
            </WizardProvider>
          </MedCatalogProvider>
        </LanguageProvider>
      </AuthProvider>
    </TypographyProvider></VisualPreferencesProvider></SafeAreaProvider>
  );
}
