import type { DoctorMessage } from '@/api/doctors';
import type { MaternalAlert } from './health';
import { appointmentDate, type Appointment } from './care';
import { latestTurn } from './messages';

/**
 * The bell's Notifications list, built from what the app already has:
 * alerts raised, alerts the care team reviewed, doctor replies, and visits in the next two days.
 * Pure, so it is tested without rendering.
 */
export type NoticeKind = 'alert' | 'reviewed' | 'message' | 'appointment';

export interface Notice {
  id: string;
  kind: NoticeKind;
  /** ISO time used for ordering and for "new since you last looked". */
  at: string;
  alert?: MaternalAlert;
  thread?: DoctorMessage;
  appointment?: Appointment;
}

const DAY = 24 * 60 * 60 * 1000;
/** Older things live in Alerts and Messages; the bell shows the last 60 days. */
export const NOTICE_WINDOW_DAYS = 60;
/** An appointment shows up this long before it starts. */
export const APPOINTMENT_LEAD_HOURS = 48;

export function buildNotices(input: {
  alerts: MaternalAlert[];
  threads: DoctorMessage[] | null | undefined;
  appointments: Appointment[];
  now?: Date;
}): Notice[] {
  const now = input.now ?? new Date();
  const since = now.getTime() - NOTICE_WINDOW_DAYS * DAY;
  // Server and phone write times in different ISO styles; compare them as one UTC form.
  const norm = (iso: string | null | undefined) => {
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(ms) && ms >= since && ms <= now.getTime() + 60_000 ? new Date(ms).toISOString() : null;
  };
  const list: Notice[] = [];

  for (const a of input.alerts) {
    const raised = norm(a.createdAt);
    if (raised) list.push({ id: `alert:${a.id}`, kind: 'alert', at: raised, alert: a });
    const reviewed = a.status === 'reviewed' && a.reviewedBy ? norm(a.statusAt) : null;
    if (reviewed) list.push({ id: `reviewed:${a.id}`, kind: 'reviewed', at: reviewed, alert: a });
  }

  for (const th of input.threads ?? []) {
    const last = latestTurn(th);
    const at = last.from === 'doctor' ? norm(last.at) : null;
    if (at) list.push({ id: `message:${th.id}`, kind: 'message', at, thread: th });
  }

  for (const ap of input.appointments) {
    const starts = appointmentDate(ap.startsAt).getTime();
    const shownFrom = starts - APPOINTMENT_LEAD_HOURS * 60 * 60 * 1000;
    if (starts > now.getTime() && shownFrom <= now.getTime()) {
      list.push({ id: `appointment:${ap.id}`, kind: 'appointment', at: new Date(shownFrom).toISOString(), appointment: ap });
    }
  }

  return list.sort((a, b) => b.at.localeCompare(a.at));
}

/** Whether a notice arrived after the person last opened the list (seenAt is a toISOString value). */
export const isUnread = (n: Notice, seenAt: string | null) => !seenAt || n.at > seenAt;

export function unreadNotices(list: Notice[], seenAt: string | null): number {
  return list.filter(n => isUnread(n, seenAt)).length;
}
