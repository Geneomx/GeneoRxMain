/**
 * GeneoRx Maternal medicines, dose log and appointments.
 *
 * Stored on the account in portal_state.maternity as maps (merged recursively by the server):
 *   meds:         { [id]: MaternalMed }           times kept as "08:00,20:00" text, never a list
 *   medLogs:      { [YYYY-MM-DD]: { "<id>@<HH:MM>": takenAt ISO | null } }
 *   appointments: { [id]: Appointment }
 * These are kept apart from the medication-tracker wizard's medicines, which mirror the website.
 */

export type MedKind = 'medicine' | 'supplement';

export interface MaternalMed {
  id: string;
  name: string;
  dose: string;
  kind: MedKind;
  /** HH:MM, sorted, at least one. */
  times: string[];
  reminders: boolean;
  active: boolean;
  startDate: string;
  stoppedDate?: string | null;
  notes?: string | null;
}

export interface Appointment {
  id: string;
  title: string;
  provider?: string | null;
  /** Local date and time as typed, "YYYY-MM-DDTHH:MM", so it never shifts with time zones. */
  startsAt: string;
  location?: string | null;
  notes?: string | null;
}

export type MedLogs = Record<string, Record<string, string | null>>;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "8:00, 20:30 ,8:00" → ["08:00", "20:30"]. Returns null if any part is not a real time. */
export function parseTimes(text: string): string[] | null {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  if (!parts.length) return null;
  const out = new Set<string>();
  for (const p of parts) {
    const m = TIME.exec(p);
    if (!m) return null;
    out.add(`${m[1].padStart(2, '0')}:${m[2]}`);
  }
  return [...out].sort();
}

export const doseKey = (medId: string, time: string) => `${medId}@${time}`;

export function readCare(portalState: Record<string, unknown> | null | undefined) {
  const root = obj(obj(portalState).maternity);
  const meds: MaternalMed[] = Object.entries(obj(root.meds)).flatMap(([id, raw]) => {
    const m = obj(raw);
    const name = str(m.name), startDate = str(m.startDate);
    const times = typeof m.times === 'string' ? parseTimes(m.times) : null;
    if (!name || !startDate || !times) return [];
    return [{
      id, name, dose: str(m.dose) ?? '', kind: m.kind === 'supplement' ? 'supplement' : 'medicine', times,
      reminders: m.reminders === true, active: m.active !== false, startDate, stoppedDate: str(m.stoppedDate), notes: str(m.notes),
    } as MaternalMed];
  }).sort((a, b) => a.times[0].localeCompare(b.times[0]) || a.name.localeCompare(b.name));
  const medLogs: MedLogs = Object.fromEntries(Object.entries(obj(root.medLogs)).map(([day, raw]) =>
    [day, Object.fromEntries(Object.entries(obj(raw)).map(([k, v]) => [k, typeof v === 'string' ? v : null]))]));
  const appointments: Appointment[] = Object.entries(obj(root.appointments)).flatMap(([id, raw]) => {
    const a = obj(raw);
    const title = str(a.title), startsAt = str(a.startsAt);
    if (!title || !startsAt || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(startsAt)) return [];
    return [{ id, title, startsAt, provider: str(a.provider), location: str(a.location), notes: str(a.notes) }];
  }).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const ph = obj(root.pharmacy);
  const pharmacy: Pharmacy | null = str(ph.name) ? { name: str(ph.name)!, phone: str(ph.phone), address: str(ph.address) } : null;
  return { meds, medLogs, appointments, pharmacy };
}

/** The patient's own pharmacy: a contact, not a GeneoRx account. */
export interface Pharmacy { name: string; phone: string | null; address: string | null }

/** Digits and a leading + only, for a tel: link. */
export function dialable(phone: string | null | undefined): string | null {
  const cleaned = (phone ?? '').trim().replace(/(?!^\+)[^\d]/g, '');
  return cleaned.replace(/\D/g, '').length >= 3 ? cleaned : null;
}

/** Serialised form sent to the server (times as text). */
export function medPayload(m: Omit<MaternalMed, 'id'>) {
  return { ...m, times: m.times.join(','), stoppedDate: m.stoppedDate ?? null, notes: m.notes ?? null };
}

export interface Dose { med: MaternalMed; time: string; takenAt: string | null }

/** Every dose of the active medicines on one day, in time order. */
export function dosesForDay(meds: MaternalMed[], logs: MedLogs, day: string): Dose[] {
  const log = logs[day] ?? {};
  return meds
    .filter(m => m.active && m.startDate <= day)
    .flatMap(med => med.times.map(time => ({ med, time, takenAt: log[doseKey(med.id, time)] ?? null })))
    .sort((a, b) => a.time.localeCompare(b.time) || a.med.name.localeCompare(b.med.name));
}

/** The first dose today not yet taken, preferring ones still to come over missed ones. */
export function nextDose(doses: Dose[], nowTime: string): Dose | null {
  const open = doses.filter(d => !d.takenAt);
  return open.find(d => d.time >= nowTime) ?? open[open.length - 1] ?? null;
}

export const hhmm = (d: Date = new Date()) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Local "YYYY-MM-DDTHH:MM" for now. */
export function localStamp(d: Date = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function splitAppointments(list: Appointment[], now: string = localStamp()) {
  return {
    upcoming: list.filter(a => a.startsAt >= now),
    past: list.filter(a => a.startsAt < now).reverse(),
  };
}

/** "YYYY-MM-DDTHH:MM" read as local time. */
export function appointmentDate(startsAt: string): Date {
  const [d, t] = startsAt.split('T');
  const [y, mo, da] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  return new Date(y, mo - 1, da, h, mi);
}
