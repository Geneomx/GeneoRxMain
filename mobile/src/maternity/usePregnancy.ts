import { useCallback, useMemo, useState } from 'react';
import { apiRequest } from '@/api/client';
import { useProfile } from '@/store/ProfileContext';
import { readPregnancy, todayIso, type PregnancyRecord } from './pregnancy';

/** Saves the pregnancy record as one focused portal_state patch, leaving check-ins and medicines untouched. */
export function savePregnancyRecord(record: PregnancyRecord) {
  return apiRequest<{ success: boolean; message: string }>('/mobile/profile', {
    method: 'POST',
    body: { portal_state: { maternity: { pregnancy: { ...record, updatedAt: todayIso() } } } },
  });
}

/** The signed-in person's pregnancy (or null before setup), and a save that refreshes the profile. */
export function usePregnancy() {
  const { data, refresh } = useProfile();
  const [saved, setSaved] = useState<PregnancyRecord | null>(null);
  const fromServer = useMemo(() => readPregnancy(data?.portal_state), [data?.portal_state]);
  const save = useCallback(async (record: PregnancyRecord) => {
    await savePregnancyRecord(record);
    setSaved(record);
    await refresh().catch(() => undefined);
  }, [refresh]);
  // The save waits for the profile refresh; if that refresh fails, a first save still shows straight away.
  return { pregnancy: fromServer ?? saved, save };
}
