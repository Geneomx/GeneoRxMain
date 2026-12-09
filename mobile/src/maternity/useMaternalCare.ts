import { useCallback, useEffect, useMemo } from 'react';
import { useProfile } from '@/store/ProfileContext';
import { useTranslation } from '@/hooks/useTranslation';
import { newId } from './health';
import { todayIso } from './pregnancy';
import { saveMaternityPatch } from './useMaternalHealth';
import { dosesForDay, doseKey, medPayload, readCare, type Appointment, type MaternalMed, type Pharmacy } from './care';
import { syncMedReminders } from './medReminders';

let lastReminderSync = '';

/** Maternal medicines, today's doses and appointments, with saves that keep dose reminders in step. */
export function useMaternalCare() {
  const { t } = useTranslation();
  const { data, refresh } = useProfile();
  const care = useMemo(() => readCare(data?.portal_state), [data?.portal_state]);
  const today = todayIso();
  const todayDoses = useMemo(() => dosesForDay(care.meds, care.medLogs, today), [care.meds, care.medLogs, today]);

  const send = useCallback(async (patch: Record<string, unknown>) => {
    await saveMaternityPatch(patch);
    await refresh().catch(() => undefined);
  }, [refresh]);

  // Reschedule reminders whenever the medicine list changes (also after signing in on a new phone).
  // The signature is shared by every screen using this hook, so the schedule is rebuilt once per change.
  useEffect(() => {
    const signature = JSON.stringify(care.meds.map(m => [m.id, m.active, m.reminders, m.times, m.name, m.dose]));
    if (signature === lastReminderSync) return;
    lastReminderSync = signature;
    void syncMedReminders(care.meds, t('meds.reminder_title'), med => (med.dose ? `${med.name} · ${med.dose}` : med.name));
  }, [care.meds, t]);

  const saveMed = useCallback((med: Omit<MaternalMed, 'id'>, id?: string) => send({ meds: { [id ?? newId()]: medPayload(med) } }), [send]);
  const stopMed = useCallback((med: MaternalMed) => send({ meds: { [med.id]: { active: false, stoppedDate: todayIso() } } }), [send]);
  const deleteMed = useCallback((id: string) => send({ meds: { [id]: null } }), [send]);
  const setDoseTaken = useCallback((medId: string, time: string, taken: boolean) =>
    send({ medLogs: { [todayIso()]: { [doseKey(medId, time)]: taken ? new Date().toISOString() : null } } }), [send]);

  const saveAppointment = useCallback((a: Omit<Appointment, 'id'>, id?: string) => send({ appointments: { [id ?? newId()]: {
    ...a, provider: a.provider ?? null, location: a.location ?? null, notes: a.notes ?? null,
  } } }), [send]);
  const deleteAppointment = useCallback((id: string) => send({ appointments: { [id]: null } }), [send]);
  const savePharmacy = useCallback((p: Pharmacy | null) => send({ pharmacy: p ? { name: p.name, phone: p.phone ?? null, address: p.address ?? null } : null }), [send]);

  return { ...care, todayDoses, saveMed, stopMed, deleteMed, setDoseTaken, saveAppointment, deleteAppointment, savePharmacy };
}
