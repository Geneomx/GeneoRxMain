// Which numbered step of the Medication app is on screen.
//
// Two flows, each one step per screen with a progress bar on top:
//   first  - the first visit: medicines, symptoms, wellbeing, insights, action plan, baseline saved
//   weekly - the weekly visit: confirm medicines, symptom check-in, wellbeing, insights, trend, report
// and a single 'edit' screen, opened from Home or Profile to change one thing.
//
// The position is a local bookmark only. It holds no health answers and is never sent to the server.

import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { SymptomChange, WizardState } from '@/wizard/types';

export type FirstStep = 'account' | 'meds' | 'symptoms' | 'wellbeing' | 'insights' | 'plan' | 'saved';
export type WeeklyStep = 'confirm' | 'symptoms' | 'wellbeing' | 'insights' | 'trend' | 'report';
export type EditStep = 'meds' | 'symptoms' | 'wellbeing' | 'insights' | 'results' | 'checkin';
export type FlowStep = FirstStep | WeeklyStep | EditStep;
export type Flow =
  | { kind: 'first'; index: number }
  | { kind: 'weekly'; index: number }
  | { kind: 'edit'; step: EditStep };

export type MedChange = 'none' | 'dose' | 'added' | 'stopped';
export type WellbeingKey = 'energy' | 'mood' | 'sleep' | 'focus';
/** Answers of the weekly visit that is under way. Kept in memory until it is saved as a check-in. */
export interface WeeklyDraft {
  medChange: MedChange | null;
  changes: Record<string, SymptomChange>;
  severities: Record<string, number>;
  wellbeing: Partial<Record<WellbeingKey, number>>;
  /** One id per visit, so going back and continuing again updates the same check-in. */
  clientId: string | null;
}
export const emptyWeeklyDraft = (): WeeklyDraft => ({ medChange: null, changes: {}, severities: {}, wellbeing: {}, clientId: null });

export function firstSteps(isGuest: boolean): FirstStep[] {
  return [...(isGuest ? ['account' as const] : []), 'meds', 'symptoms', 'wellbeing', 'insights', 'plan', 'saved'];
}
export const WEEKLY_STEPS: WeeklyStep[] = ['confirm', 'symptoms', 'wellbeing', 'insights', 'trend', 'report'];

/** A new account has a first visit to do until it is finished once, or until a check-in exists. */
export function firstVisitPending(state: Pick<WizardState, 'checkins'>, firstDone: boolean): boolean {
  return !firstDone && state.checkins.length === 0;
}

type FlowContextValue = {
  ready: boolean;
  flow: Flow | null;
  /** The step ids of the flow that is open, in order. Empty for a single edit screen. */
  steps: FlowStep[];
  step: FlowStep | null;
  firstPending: boolean;
  weekly: WeeklyDraft;
  setWeekly: (change: (draft: WeeklyDraft) => WeeklyDraft) => void;
  startFirst: () => void;
  startWeekly: () => void;
  edit: (step: EditStep) => void;
  /** Moves forward. Returns false on the last step. */
  next: () => boolean;
  /** Moves back. Returns false on the first step. */
  back: () => boolean;
  close: () => void;
  completeFirst: () => void;
};
const FlowContext = createContext<FlowContextValue | null>(null);

export const FlowProvider: React.FC<React.PropsWithChildren<{
  storageKey: string; state: WizardState; hydrated: boolean; isGuest: boolean; resetKey: number;
}>> = ({ children, storageKey, state, hydrated, isGuest, resetKey }) => {
  const key = `${storageKey}:flow`;
  const [flow, setFlow] = useState<Flow | null>(null);
  const [firstDone, setFirstDone] = useState(false);
  const [firstIndex, setFirstIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [weekly, setWeeklyState] = useState<WeeklyDraft>(emptyWeeklyDraft);

  useEffect(() => {
    let live = true;
    void Promise.all([AsyncStorage.getItem(key), AsyncStorage.getItem(`${storageKey}:setup`)]).then(([raw, oldRaw]) => {
      if (!live) return;
      let saved: { firstDone?: boolean; firstIndex?: number } = {};
      let old: { status?: string } = {};
      try { saved = raw ? JSON.parse(raw) : {}; } catch { /* A damaged bookmark restarts the steps; health records are untouched. */ }
      try { old = oldRaw ? JSON.parse(oldRaw) : {}; } catch { /* Same. */ }
      // People who finished the older guided setup are not asked to do a first visit again.
      setFirstDone(saved.firstDone === true || old.status === 'complete');
      setFirstIndex(Number.isInteger(saved.firstIndex) ? Math.max(0, saved.firstIndex!) : 0);
    }).catch(() => undefined).finally(() => { if (live) setLoaded(true); });
    return () => { live = false; };
  }, [key, storageKey]);

  const write = useCallback((value: { firstDone: boolean; firstIndex: number }) => {
    void AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
  }, [key]);

  // "Reset my data" in Settings starts the first visit again.
  const [seenReset, setSeenReset] = useState(resetKey);
  useEffect(() => {
    if (seenReset === resetKey) return;
    setSeenReset(resetKey); setFlow(null); setFirstDone(false); setFirstIndex(0); setWeeklyState(emptyWeeklyDraft());
    write({ firstDone: false, firstIndex: 0 });
  }, [resetKey, seenReset, write]);

  const first = useMemo(() => firstSteps(isGuest), [isGuest]);
  const steps: FlowStep[] = flow?.kind === 'first' ? first : flow?.kind === 'weekly' ? WEEKLY_STEPS : [];
  const step: FlowStep | null = !flow ? null : flow.kind === 'edit' ? flow.step : steps[Math.min(flow.index, steps.length - 1)] ?? null;

  const move = useCallback((direction: 1 | -1): boolean => {
    if (!flow || flow.kind === 'edit') return false;
    const count = flow.kind === 'first' ? first.length : WEEKLY_STEPS.length;
    const index = flow.index + direction;
    if (index < 0 || index >= count) return false;
    setFlow({ ...flow, index });
    if (flow.kind === 'first') { setFirstIndex(index); write({ firstDone, firstIndex: index }); }
    return true;
  }, [flow, first.length, firstDone, write]);

  const value = useMemo<FlowContextValue>(() => ({
    ready: loaded && hydrated,
    flow, steps, step,
    firstPending: loaded && hydrated && firstVisitPending(state, firstDone),
    weekly,
    setWeekly: change => setWeeklyState(change),
    // A first visit that was left half way opens again on the step it was left on ("Baseline saved" is never a resume point).
    startFirst: () => setFlow({ kind: 'first', index: Math.min(firstIndex, first.length - 2) }),
    startWeekly: () => { setWeeklyState(emptyWeeklyDraft()); setFlow({ kind: 'weekly', index: 0 }); },
    edit: next => setFlow({ kind: 'edit', step: next }),
    next: () => move(1),
    back: () => move(-1),
    close: () => setFlow(null),
    completeFirst: () => { setFirstDone(true); setFirstIndex(0); write({ firstDone: true, firstIndex: 0 }); },
  }), [loaded, hydrated, flow, steps, step, state, firstDone, weekly, firstIndex, first.length, move, write]);

  return <FlowContext.Provider value={value}>{children}</FlowContext.Provider>;
};

export function useFlow(): FlowContextValue {
  const value = useContext(FlowContext);
  if (!value) throw new Error('useFlow must be used inside FlowProvider');
  return value;
}
