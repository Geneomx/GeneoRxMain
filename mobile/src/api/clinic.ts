import { apiRequest } from './client';
import type { ConsultTurn } from './doctors';

/**
 * The clinician's own side of the app — the same thing /clinic gives them in
 * a browser.
 *
 * Every endpoint is scoped server-side to the signed-in doctor's own
 * directory entry, so another doctor's patient is a 403 rather than a
 * filtered list. A doctor sees who wrote to them and the number that patient
 * gave for a reply; a patient's health record is theirs to share.
 */
export interface ClinicDoctor {
  id: number;
  name: string;
  specialty: string | null;
}

export interface ClinicOverview {
  doctor: ClinicDoctor;
  /** Bookings still waiting on an answer. */
  waiting: number;
  /** Patient turns this doctor has not opened. */
  unread: number;
}

export type ClinicAppointmentStatus = 'requested' | 'confirmed' | 'declined' | 'done';

export interface ClinicAppointment {
  id: number;
  patient: string | null;
  patient_id: number | null;
  summary_shared: boolean;
  contact_mobile: string | null;
  preferred_date: string | null;
  preferred_time: string | null;
  mode: 'chat' | 'call' | 'visit';
  mode_label: string;
  slot_at: string | null;
  slot_date: string | null;
  slot_time: string | null;
  slot_ends: string | null;
  note: string | null;
  status: ClinicAppointmentStatus;
  /** What this doctor last told the patient. */
  response: string | null;
  created_at: string | null;
}

/** What a patient chose to share. Their own record, not a clinical one. */
export interface PatientSummary {
  patient: string | null;
  age: number | null;
  gender: string | null;
  flags: string[];
  medications: string[];
  symptoms: string[];
  latest_checkin: {
    date: string | null;
    adherence: number | null;
    /** A rating they skipped stays null — never zero. */
    ratings: Record<string, number | null>;
    side_effects: string[];
    notes: string | null;
  } | null;
  checkins_total: number;
  self_reported: boolean;
}

export interface ClinicThread {
  id: number;
  patient: string | null;
  patient_id: number | null;
  /** True when this patient has shared their summary with this doctor. */
  summary_shared: boolean;
  contact_mobile: string | null;
  status: 'new' | 'answered' | 'closed';
  unread: number;
  /** The most recent thing said, for the list. */
  latest: string;
  thread: ConsultTurn[];
  created_at: string | null;
  updated_at: string | null;
}

export function fetchClinicOverview(): Promise<ClinicOverview> {
  return apiRequest('/mobile/clinic/overview');
}

export async function fetchClinicAppointments(): Promise<{
  appointments: ClinicAppointment[];
  waiting: number;
  unread: number;
}> {
  const res = await apiRequest<{ appointments: ClinicAppointment[]; waiting: number; unread: number }>(
    '/mobile/clinic/appointments',
  );
  return { appointments: res.appointments ?? [], waiting: res.waiting ?? 0, unread: res.unread ?? 0 };
}

/** Confirm, decline or finish a booking. Declining frees the time. */
export function respondToAppointment(
  id: number,
  status: 'confirmed' | 'declined' | 'done',
  note?: string | null,
): Promise<{ ok: boolean; appointment: ClinicAppointment }> {
  return apiRequest(`/mobile/clinic/appointments/${id}`, {
    method: 'POST',
    body: { status, admin_note: note || null },
  });
}

export async function fetchClinicThreads(): Promise<{
  threads: ClinicThread[];
  waiting: number;
  unread: number;
}> {
  const res = await apiRequest<{ threads: ClinicThread[]; waiting: number; unread: number }>(
    '/mobile/clinic/messages',
  );
  return { threads: res.threads ?? [], waiting: res.waiting ?? 0, unread: res.unread ?? 0 };
}

/** Opening a conversation is what marks the patient's turns as seen. */
export function markThreadRead(id: number): Promise<{ ok: boolean; unread: number }> {
  return apiRequest(`/mobile/clinic/messages/${id}/read`, { method: 'POST' });
}

/** The server answers 409 if the conversation has since been closed. */
export function replyAsDoctor(id: number, body: string): Promise<{ ok: boolean; thread: ClinicThread }> {
  return apiRequest(`/mobile/clinic/messages/${id}/reply`, { method: 'POST', body: { body } });
}

/**
 * The patient's shared summary. Fetched only when asked for, so it is never
 * carried around inside a list of conversations.
 */
export async function fetchPatientSummary(patientId: number): Promise<PatientSummary> {
  const res = await apiRequest<{ summary: PatientSummary }>(`/mobile/clinic/patients/${patientId}/summary`);
  return res.summary;
}

export function closeThread(id: number): Promise<{ ok: boolean }> {
  return apiRequest(`/mobile/clinic/messages/${id}/close`, { method: 'POST' });
}

// ── GeneoRx Maternal: invite codes and linked patients ──────────────────

export interface DoctorInviteCode {
  id: number;
  code: string;
  /** geneorx://join?code=… — what the QR holds. */
  join_url: string;
  status: 'active' | 'revoked' | 'expired' | 'used_up' | string;
  expires_at: string | null;
  max_uses: number | null;
  uses: number;
  revoked_at: string | null;
  created_at: string | null;
}

export interface LinkedPatient {
  id: number;
  patient_id: number;
  patient: string | null;
  role?: string | null;
  linked_at: string | null;
  summary_shared: boolean;
  /** Null when the patient does not share with this doctor. */
  maternity: {
    status: 'pregnant' | 'postpartum' | null;
    week: number | null;
    stage: string | null;
    alerts: { open: number; urgent: number };
  } | null;
}

/** The patient's maternity record, in the same shape the phone stores it (maps keyed by id). */
export interface PatientMaternity {
  pregnancy: Record<string, unknown> | null;
  vitals: Record<string, Record<string, unknown>>;
  labs: Record<string, Record<string, unknown>>;
  checkins: Record<string, Record<string, unknown>>;
  alerts: Record<string, Record<string, unknown>>;
  epds: Record<string, Record<string, unknown>>;
  meds: Record<string, Record<string, unknown>>;
  appointments: Record<string, Record<string, unknown>>;
  units: Record<string, unknown> | null;
}

export async function fetchInvites(): Promise<DoctorInviteCode[]> {
  const res = await apiRequest<{ invites: DoctorInviteCode[] }>('/mobile/clinic/invites');
  return res.invites ?? [];
}

export async function createInvite(input: { expiresInDays?: number | null; maxUses?: number | null } = {}): Promise<DoctorInviteCode> {
  const res = await apiRequest<{ invite: DoctorInviteCode }>('/mobile/clinic/invites', {
    method: 'POST',
    body: { expires_in_days: input.expiresInDays ?? null, max_uses: input.maxUses ?? null },
  });
  return res.invite;
}

export async function revokeInvite(id: number): Promise<DoctorInviteCode> {
  const res = await apiRequest<{ invite: DoctorInviteCode }>(`/mobile/clinic/invites/${id}/revoke`, { method: 'POST' });
  return res.invite;
}

export async function fetchLinkedPatients(): Promise<LinkedPatient[]> {
  const res = await apiRequest<{ patients: LinkedPatient[] }>('/mobile/clinic/patients');
  return res.patients ?? [];
}

/** 403 with code 'not_shared' when the patient has not shared with this doctor. */
export async function fetchPatientMaternity(patientId: number): Promise<{ patient: { id: number; name: string }; maternity: PatientMaternity }> {
  return apiRequest(`/mobile/clinic/patients/${patientId}/maternity`);
}

export function reviewMaternalAlert(patientId: number, alertId: string, note?: string | null): Promise<{ ok: boolean }> {
  return apiRequest(`/mobile/clinic/patients/${patientId}/alerts/${encodeURIComponent(alertId)}/review`, {
    method: 'POST',
    body: { note: note || null },
  });
}

/** A doctor writes first to a linked patient. */
export function messagePatient(patientId: number, body: string): Promise<{ ok: boolean; thread: ClinicThread }> {
  return apiRequest(`/mobile/clinic/patients/${patientId}/messages`, { method: 'POST', body: { body } });
}
