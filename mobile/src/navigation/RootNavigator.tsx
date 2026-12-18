import React, { useEffect, useRef, useState } from 'react';
import {
  NavigationContainer,
  DefaultTheme,
  LinkingOptions,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { useLastNotificationResponse } from '@/notifications/runtime';
import { useAuth } from '@/auth/AuthContext';
import { useWizard } from '@/store/WizardContext';
import { useProfile } from '@/store/ProfileContext';
import { refreshPushRegistration } from '@/notifications/push';
import { AuthStack } from './AuthStack';
import { AppTabs } from './AppTabs';
import { ClinicTabs } from './ClinicTabs';
import { MaternityAuthStack } from './MaternityAuthStack';
import { MaternityTabs } from './MaternityTabs';
import { ModeChooserScreen } from '@/screens/maternity/ModeChooserScreen';
import { useAppMode } from '@/store/AppModeContext';
import { useFlow } from '@/store/FlowContext';
import { VerifyEmailScreen } from '@/screens/VerifyEmailScreen';
import { Loader } from '@/components/Loader';
import { colors } from '@/theme';

// Container-level ref so a notification tap can navigate before any screen mounts.
export const navigationRef = createNavigationContainerRef<ReactNavigation.RootParamList>();

// Deep-link config   geneorx://reset?token=...&email=...
const linking: LinkingOptions<ReactNavigation.RootParamList> = {
  prefixes: ['geneorx://'],
  // Doctor invite links (geneorx://join?code=…) are handled by AppModeContext, not by a screen.
  filter: (url) => !/^geneorx:\/\/join/i.test(url),
  config: {
    screens: {
      // These match the screens in AuthStack
      ResetPassword: {
        path: 'reset',
        parse: {
          token: (v: string) => v,
          email: (v: string) => decodeURIComponent(v),
        },
      },
    },
  },
};

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.surface,
    primary: colors.primary,
    text: colors.text,
    border: colors.border,
  },
};

export const RootNavigator: React.FC = () => {
  const { token, loading, isGuest, emailVerified } = useAuth();
  const { hydrated } = useWizard();
  const flow = useFlow();
  const { data: profile } = useProfile();
  const { mode, signedInMode, ready: modeReady } = useAppMode();
  const [navReady, setNavReady] = useState(false);
  const lastResponse = useLastNotificationResponse();
  const handledResponseId = useRef<string | null>(null);

  const isSignedIn = Boolean(token) && !isGuest && emailVerified;
  // Only a registered, active clinician gets this; the server decides.
  const isDoctor = Boolean(profile?.doctor);

  // Silently refresh this device's push token whenever a signed-in, verified
  // user opens the app. No-op (and no prompt) unless they've opted in before.
  useEffect(() => {
    if (!isSignedIn) return;
    // Pass the account-level preference so a second device (or a reinstall)
    // registers its own token instead of showing the toggle on and delivering
    // nothing.
    const optedIn = Boolean(
      (profile?.portal_state as { reminderPreferences?: { enabled?: boolean } } | undefined)
        ?.reminderPreferences?.enabled,
    );
    void refreshPushRegistration(optedIn);
  }, [isSignedIn, profile]);

  // Route a tapped weekly reminder to the check-in step. Waits for the
  // container (navReady) so it also works on a cold start, and dedupes by the
  // notification id so a stale last-response isn't re-handled every render.
  useEffect(() => {
    if (!lastResponse || !navReady || !isSignedIn) return;
    const id = lastResponse.notification.request.identifier;
    if (handledResponseId.current === id) return;
    handledResponseId.current = id;
    const screen = lastResponse.notification.request.content.data?.screen as string | undefined;
    if (screen === 'checkin' && navigationRef.isReady()) {
      // A new account does its first visit before any weekly check-in.
      if (flow.firstPending) flow.startFirst(); else flow.startWeekly();
      navigationRef.navigate('Guided' as never);
    }
  }, [lastResponse, navReady, isSignedIn, flow.ready]);

  if (loading || !modeReady || (token && !hydrated)) return <Loader />;
  // Signed out with no choice yet: GeneoRx Maternal or medication tracking comes before any sign-in.
  if (!token && !mode) return <ModeChooserScreen />;

  // Mirrors the website flow: register → email code verification → portal.
  const needsVerification = Boolean(token) && !isGuest && !emailVerified;

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navTheme}
      linking={linking}
      onReady={() => setNavReady(true)}
    >
      {!token ? (
        mode === 'maternity' ? <MaternityAuthStack key="maternity-auth" /> : <AuthStack key="medication-auth" />
      ) : needsVerification ? (
        <VerifyEmailScreen />
      ) : isDoctor ? (
        /* A clinician signing in used to land in the patient's own health
           journey — Home, the wizard, "my plan" — none of which is theirs. */
        <ClinicTabs />
      ) : signedInMode === 'maternity' && !isGuest ? (
        <MaternityTabs key="maternity-app" />
      ) : (
        <AppTabs key="medication-app" />
      )}
    </NavigationContainer>
  );
};
