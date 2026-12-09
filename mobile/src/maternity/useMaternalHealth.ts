import { useCallback, useMemo } from 'react';
import { apiRequest } from '@/api/client';
import { useProfile } from '@/store/ProfileContext';
import { todayIso } from './pregnancy';
import {
  evaluateCheckin, evaluateVital, newId, readHealth,
  type AlertDraft, type AlertStatus, type Checkin, type LabResult, type MaternityUnits, type Vital,
} from './health';

/** One focused portal_state.maternity patch. Maps merge on the server, so only the keys sent change. */
export function saveMaternityPatch(patch: Record<string, unknown>) {
  return apiRequest<{ success: boolean; message: string }>('/mobile/profile', {
    method: 'POST',
    body: { portal_state: { maternity: patch } },
  });
}

function alertEntries(drafts: AlertDraft[]) {
  const now = new Date().toISOString();
  return Object.fromEntries(drafts.map(d => [newId(), { ...d, detail: d.detail ?? null, status: 'open', createdAt: now }]));
}

/** Readings, labs, check-ins and alerts for the signed-in person, with saves that raise alerts by the shared rules. */
export function useMaternalHealth() {
  const { data, refresh } = useProfile();
  const health = useMemo(() => readHealth(data?.portal_state), [data?.portal_state]);

  const send = useCallback(async (patch: Record<string, unknown>) => {
    await saveMaternityPatch(patch);
    await refresh().catch(() => undefined);
  }, [refresh]);

  /** Saves a reading; returns the alert it raised, if any. */
  const addVital = useCallback(async (v: Omit<Vital, 'id' | 'source'>) => {
    const draft = evaluateVital(v);
    await send({ vitals: { [newId()]: { ...v, source: 'manual' } }, ...(draft ? { alerts: alertEntries([draft]) } : {}) });
    return draft;
  }, [send]);

  const deleteVital = useCallback((id: string) => send({ vitals: { [id]: null } }), [send]);
  const addLab = useCallback((lab: Omit<LabResult, 'id'>) => send({ labs: { [newId()]: lab } }), [send]);
  const deleteLab = useCallback((id: string) => send({ labs: { [id]: null } }), [send]);

  /**
   * Saves today's check-in (and an optional blood pressure reading in the same request).
   * Returns every alert raised, most serious first.
   */
  const saveCheckin = useCallback(async (c: Omit<Checkin, 'date' | 'savedAt'>, pregnancyWeek: number | null, bp?: { systolic: number; diastolic: number } | null) => {
    const now = new Date().toISOString();
    const drafts = evaluateCheckin(c, pregnancyWeek);
    const patch: Record<string, unknown> = { checkins: { [todayIso()]: { ...c, savedAt: now } } };
    if (bp) {
      patch.vitals = { [newId()]: { type: 'bp', ...bp, measuredAt: now, source: 'manual' } };
      const bpDraft = evaluateVital({ type: 'bp', ...bp });
      if (bpDraft) drafts.push(bpDraft);
    }
    drafts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'urgent' ? -1 : 1));
    if (drafts.length) patch.alerts = alertEntries(drafts);
    await send(patch);
    return drafts;
  }, [send]);

  const setAlertStatus = useCallback((id: string, status: AlertStatus) => send({ alerts: { [id]: { status, statusAt: new Date().toISOString() } } }), [send]);
  const setUnits = useCallback((units: Partial<MaternityUnits>) => send({ units }), [send]);

  const checkedInToday = health.checkins[0]?.date === todayIso();
  return { health, checkedInToday, addVital, deleteVital, addLab, deleteLab, saveCheckin, setAlertStatus, setUnits };
}
