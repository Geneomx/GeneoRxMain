import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/auth/AuthContext';
import { useDoctorThreads } from '@/screens/maternity/MaternalMessagesScreen';
import { useMaternalHealth } from './useMaternalHealth';
import { useMaternalCare } from './useMaternalCare';
import { buildNotices, unreadNotices } from './notifications';

/**
 * When the Notifications list was last opened, kept on this phone per account.
 * Shared by every screen through one listener set, so the bell's dot clears as soon as the list is left.
 */
const listeners = new Set<(v: string | null) => void>();
const cache = new Map<string, string | null>();
const keyFor = (userId: string | number | undefined) => `geneorx.maternal.noticesSeenAt.${userId ?? 'anon'}`;

export function useNoticesSeen() {
  const { user } = useAuth();
  const key = keyFor(user?.id);
  const [seenAt, setSeenAt] = useState<string | null>(cache.get(key) ?? null);

  useEffect(() => {
    let alive = true;
    if (!cache.has(key)) {
      AsyncStorage.getItem(key).then(v => {
        cache.set(key, v);
        if (alive) setSeenAt(v);
      }).catch(() => undefined);
    }
    const listener = () => setSeenAt(cache.get(key) ?? null);
    listeners.add(listener);
    return () => { alive = false; listeners.delete(listener); };
  }, [key]);

  const markSeen = useCallback(() => {
    const now = new Date().toISOString();
    cache.set(key, now);
    listeners.forEach(l => l(now));
    void AsyncStorage.setItem(key, now).catch(() => undefined);
  }, [key]);

  return { seenAt, markSeen };
}

/** Everything the bell shows, plus how many are new. */
export function useNotices() {
  const { health } = useMaternalHealth();
  const { appointments } = useMaternalCare();
  const { threads, error, refreshing, refresh } = useDoctorThreads();
  const { seenAt, markSeen } = useNoticesSeen();
  const notices = useMemo(() => buildNotices({ alerts: health.alerts, threads, appointments }), [health.alerts, threads, appointments]);
  return { notices, unread: unreadNotices(notices, seenAt), seenAt, markSeen, threads, threadsError: error, refreshing, refresh };
}
