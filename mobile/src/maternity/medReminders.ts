import { Platform } from 'react-native';
import { notifications as Notifications } from '@/notifications/runtime';
import type { MaternalMed } from './care';

const KIND = 'maternal-med';

/** Asks for notification permission. False when not granted or not available (Expo Go, web). */
export async function allowMedReminders(): Promise<boolean> {
  if (!Notifications) return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return true;
  return (await Notifications.requestPermissionsAsync()).status === 'granted';
}

/**
 * Replaces every scheduled medicine reminder with one daily reminder per dose time of each active
 * medicine that has reminders on. Runs on the phone only; nothing is sent to the server.
 */
export async function syncMedReminders(meds: MaternalMed[], title: string, bodyFor: (med: MaternalMed) => string): Promise<void> {
  const N = Notifications;
  if (!N) return;
  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled
      .filter(n => (n.content.data as { kind?: string } | undefined)?.kind === KIND)
      .map(n => N.cancelScheduledNotificationAsync(n.identifier)));
    const wanted = meds.filter(m => m.active && m.reminders);
    if (!wanted.length) return;
    if ((await N.getPermissionsAsync()).status !== 'granted') return;
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync('medicines', {
        name: 'Medicine reminders',
        importance: N.AndroidImportance.HIGH,
        lockscreenVisibility: N.AndroidNotificationVisibility.PRIVATE,
      });
    }
    for (const med of wanted) {
      for (const time of med.times) {
        const [hour, minute] = time.split(':').map(Number);
        await N.scheduleNotificationAsync({
          content: { title, body: bodyFor(med), data: { kind: KIND, medId: med.id, time } },
          trigger: { type: N.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'medicines' },
        });
      }
    }
  } catch {
    // Reminders are a convenience: a failure here must never block saving a medicine.
  }
}
