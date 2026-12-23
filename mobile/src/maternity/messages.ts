import type { DoctorMessage } from '@/api/doctors';

/**
 * Small pure helpers for the Maternal Messages tab and Care Team.
 * Kept here so they are tested without rendering.
 */

/** The newest thing said in a conversation, for the inbox row. */
export function latestTurn(m: DoctorMessage): { from: 'patient' | 'doctor'; body: string; at: string | null } {
  const last = m.thread?.[m.thread.length - 1];
  if (last) return { from: last.from, body: last.body, at: last.at };
  return { from: m.opened_by === 'doctor' ? 'doctor' : 'patient', body: m.body, at: m.created_at };
}

/** Newest activity first. */
export function sortThreads(list: DoctorMessage[]): DoctorMessage[] {
  return [...list].sort((a, b) => (latestTurn(b).at ?? '').localeCompare(latestTurn(a).at ?? ''));
}

/** Conversations waiting on the patient: the doctor spoke last and it is not closed. */
export function awaitingPatient(list: DoctorMessage[]): number {
  return list.filter(m => m.status !== 'closed' && latestTurn(m).from === 'doctor').length;
}

/**
 * Where "Message" on a care-team row should go: the open conversation with
 * that doctor if there is one, otherwise a new one.
 */
export function threadForDoctor(list: DoctorMessage[], doctorId: number): DoctorMessage | null {
  return sortThreads(list).find(m => m.doctor_id === doctorId && m.status !== 'closed') ?? null;
}

/** First letters of a name, for an avatar without a photo. */
export function initials(name: string | null | undefined): string {
  const parts = (name ?? '').replace(/^(dr|dr\.)\s+/i, '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}
