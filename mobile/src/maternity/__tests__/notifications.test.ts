import type { DoctorMessage } from '@/api/doctors';
import type { MaternalAlert } from '../health';
import { dialable, readCare, type Appointment } from '../care';
import { buildNotices, isUnread, unreadNotices } from '../notifications';

const now = new Date('2026-12-09T12:00:00Z');

const alert = (id: string, over: Partial<MaternalAlert> = {}): MaternalAlert => ({
  id, severity: 'needs_review', reason: 'bp_high', status: 'open', createdAt: '2026-12-08T09:00:00.000Z', ...over,
});
const thread = (id: number, over: Partial<DoctorMessage> = {}): DoctorMessage => ({
  id, doctor_id: 7, doctor: 'Dr Ada Okafor', doctor_specialty: null, body: 'Hello', status: 'new',
  thread: [], reply: null, replied_at: null, created_at: '2026-12-07T10:00:00Z', ...over,
});
const localStamp = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const visit = (id: string, hoursFromNow: number): Appointment => ({
  id, title: `Visit ${id}`, startsAt: localStamp(new Date(now.getTime() + hoursFromNow * 3600_000)),
});

describe('notifications list', () => {
  it('lists raised alerts and, separately, reviews by the care team, newest first', () => {
    const list = buildNotices({
      alerts: [
        alert('a', { status: 'reviewed', reviewedBy: 'Dr Ada Okafor', statusAt: '2026-12-09T08:00:00+00:00' }),
        alert('b', { createdAt: '2026-12-09T10:00:00.000Z' }),
      ],
      threads: [], appointments: [], now,
    });
    expect(list.map(n => n.id)).toEqual(['alert:b', 'reviewed:a', 'alert:a']);
    // Server-style "+00:00" times are turned into the same form the phone writes.
    expect(list[1].at).toBe('2026-12-09T08:00:00.000Z');
  });

  it('does not show a review without a reviewer, or anything older than 60 days', () => {
    const list = buildNotices({
      alerts: [alert('a', { status: 'reviewed', statusAt: '2026-12-09T08:00:00Z' }), alert('old', { createdAt: '2026-09-01T00:00:00Z' })],
      threads: [], appointments: [], now,
    });
    expect(list.map(n => n.id)).toEqual(['alert:a']);
  });

  it('shows a conversation only when the doctor spoke last', () => {
    const list = buildNotices({
      alerts: [],
      threads: [
        thread(1, { thread: [{ id: 1, from: 'doctor', body: 'Please rest', at: '2026-12-09T09:00:00Z' }] }),
        thread(2),
        thread(3, { opened_by: 'doctor' }),
      ],
      appointments: [], now,
    });
    expect(list.map(n => n.id)).toEqual(['message:1', 'message:3']);
  });

  it('shows visits starting in the next 48 hours, not later ones or past ones', () => {
    const list = buildNotices({ alerts: [], threads: null, appointments: [visit('soon', 5), visit('later', 72), visit('past', -2)], now });
    expect(list.map(n => n.id)).toEqual(['appointment:soon']);
  });

  it('counts what came after the list was last opened', () => {
    const list = buildNotices({ alerts: [alert('a'), alert('b', { createdAt: '2026-12-09T10:00:00.000Z' })], threads: [], appointments: [], now });
    expect(unreadNotices(list, null)).toBe(2);
    expect(unreadNotices(list, '2026-12-08T12:00:00.000Z')).toBe(1);
    expect(isUnread(list[1], '2026-12-08T12:00:00.000Z')).toBe(false);
  });
});

describe('pharmacy contact', () => {
  it('reads it from the record, and ignores one without a name', () => {
    expect(readCare({ maternity: { pharmacy: { name: ' Main St Pharmacy ', phone: '555 0100', address: null } } }).pharmacy)
      .toEqual({ name: 'Main St Pharmacy', phone: '555 0100', address: null });
    expect(readCare({ maternity: { pharmacy: null } }).pharmacy).toBeNull();
    expect(readCare({ maternity: { pharmacy: { phone: '555' } } }).pharmacy).toBeNull();
  });

  it('makes a number dialable, keeping only a leading plus', () => {
    expect(dialable('+1 (555) 123-4567')).toBe('+15551234567');
    expect(dialable('555+0100')).toBe('5550100');
    expect(dialable('call me')).toBeNull();
    expect(dialable(null)).toBeNull();
  });
});
