import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/auth/AuthContext';
import { useProfile } from '@/store/ProfileContext';
import { setAppModePreference } from '@/api/profile';
import { doctorCodeFromUrl } from '@/api/careLinks';

/**
 * Which GeneoRx the person uses: the medication tracker (today's app) or GeneoRx Maternal.
 * It is picked on the first screen, before sign-in, and kept on the phone; once signed in it
 * is also written to the account (portal_state.appMode) so another phone opens the same one.
 */
export type AppMode = 'medication' | 'maternity';

const STORAGE_KEY = 'geneorx.appMode';

interface AppModeValue {
  /** null until the person picks on the chooser (signed-out first open). */
  mode: AppMode | null;
  /** The mode to show once signed in: the phone's choice, else the account's, else medication. */
  signedInMode: AppMode;
  ready: boolean;
  setMode: (mode: AppMode | null) => void;
  /** A doctor code from an opened invite link or QR, waiting for the sign-up form. */
  pendingDoctorCode: string | null;
  /** Typed or scanned on the Maternal welcome screen, used by sign-up or claimed right after sign-in. */
  setPendingDoctorCode: (code: string | null) => void;
  clearPendingDoctorCode: () => void;
}

const AppModeContext = createContext<AppModeValue | undefined>(undefined);

const isMode = (value: unknown): value is AppMode => value === 'medication' || value === 'maternity';

export const AppModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { token, isGuest, emailVerified } = useAuth();
  const { data: profile } = useProfile();
  const [mode, setModeState] = useState<AppMode | null>(null);
  const [ready, setReady] = useState(false);
  const [pendingDoctorCode, setPendingDoctorCode] = useState<string | null>(null);
  const pushed = useRef<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => { if (isMode(saved)) setModeState(saved); })
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  const setMode = useCallback((next: AppMode | null) => {
    setModeState(next);
    if (next) void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
    else void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  }, []);

  // An invite link (geneorx://join?code=…) always means GeneoRx Maternal, with the code filled in.
  useEffect(() => {
    const handle = (url: string | null | undefined) => {
      const code = url ? doctorCodeFromUrl(url) : null;
      if (!code) return;
      setPendingDoctorCode(code);
      setMode('maternity');
    };
    void Linking.getInitialURL().then(handle).catch(() => undefined);
    const subscription = Linking.addEventListener('url', ({ url }) => handle(url));
    return () => subscription.remove();
  }, [setMode]);

  const serverMode = (profile?.portal_state as { appMode?: unknown } | undefined)?.appMode;
  const signedIn = Boolean(token) && !isGuest && emailVerified;

  // A returning account on a new phone: take the account's choice when the phone has none.
  useEffect(() => {
    if (signedIn && !mode && isMode(serverMode)) setMode(serverMode);
  }, [signedIn, mode, serverMode, setMode]);

  // Keep the account in step with the phone's choice (once per change).
  useEffect(() => {
    if (!signedIn || !mode || mode === serverMode || pushed.current === mode) return;
    pushed.current = mode;
    setAppModePreference(mode).catch(() => { pushed.current = null; });
  }, [signedIn, mode, serverMode]);

  const value = useMemo<AppModeValue>(() => ({
    mode,
    signedInMode: mode ?? (isMode(serverMode) ? serverMode : 'medication'),
    ready,
    setMode,
    pendingDoctorCode,
    setPendingDoctorCode,
    clearPendingDoctorCode: () => setPendingDoctorCode(null),
  }), [mode, serverMode, ready, setMode, pendingDoctorCode]);

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
};

export function useAppMode(): AppModeValue {
  const ctx = useContext(AppModeContext);
  if (!ctx) throw new Error('useAppMode must be used inside AppModeProvider');
  return ctx;
}
