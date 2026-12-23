/**
 * Pregnancy dates for GeneoRx Maternal. Stored on the account in portal_state.maternity.pregnancy.
 * All maths works on calendar dates (YYYY-MM-DD) in UTC so daylight-saving changes never shift a week.
 */

export type PregnancyStatus = 'pregnant' | 'postpartum';

/** History fields are plain text: the server merges portal_state recursively, which would keep deleted list items. */
export interface PregnancyHistory {
  conditions?: string;
  pastPregnancies?: string;
  allergies?: string;
  medicines?: string;
}

export interface PregnancyRecord {
  status: PregnancyStatus;
  dueDate: string;
  lmpDate?: string | null;
  deliveryDate?: string | null;
  babyCount?: number;
  history?: PregnancyHistory;
  updatedAt?: string;
}

export const PREGNANCY_DAYS = 280;
const DAY = 86_400_000;

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses YYYY-MM-DD to a UTC day number, or null when the date does not exist (e.g. 2026-02-30). */
export function dayNumber(iso: string | null | undefined): number | null {
  const match = iso ? ISO.exec(iso) : null;
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return Math.round(ms / DAY);
}

export function isoFromDay(day: number): string {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

/** Today's calendar date on the phone, as a UTC day number. */
export function todayDay(now: Date = new Date()): number {
  return Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY);
}

export const todayIso = (now: Date = new Date()) => isoFromDay(todayDay(now));

/** Naegele's rule: due date is 280 days after the first day of the last period. */
export function dueFromLmp(lmp: string): string | null {
  const day = dayNumber(lmp);
  return day === null ? null : isoFromDay(day + PREGNANCY_DAYS);
}

export type Trimester = 1 | 2 | 3;

export interface PregnancyProgress {
  /** Completed weeks of pregnancy (gestational age), e.g. 24 for 24w3d. */
  week: number;
  day: number;
  trimester: Trimester;
  weeksToGo: number;
  daysToGo: number;
  /** 0–1 share of the 40 weeks. */
  progress: number;
  /** Monday-agnostic: the 7 days of the current pregnancy week. */
  weekStart: string;
  weekEnd: string;
  /** Past 42 weeks while still marked pregnant: the dates need updating. */
  overdue: boolean;
}

export function pregnancyProgress(dueDate: string, today: number = todayDay()): PregnancyProgress | null {
  const due = dayNumber(dueDate);
  if (due === null) return null;
  const daysToGo = due - today;
  const ga = Math.max(0, PREGNANCY_DAYS - daysToGo);
  const week = Math.floor(ga / 7);
  const day = ga % 7;
  const weekStartDay = today - day;
  return {
    week,
    day,
    trimester: week < 14 ? 1 : week < 28 ? 2 : 3,
    weeksToGo: Math.max(0, Math.ceil(daysToGo / 7)),
    daysToGo: Math.max(0, daysToGo),
    progress: Math.min(1, ga / PREGNANCY_DAYS),
    weekStart: isoFromDay(weekStartDay),
    weekEnd: isoFromDay(weekStartDay + 6),
    overdue: ga >= 43 * 7,
  };
}

/** Whole weeks since the birth (0 in the first week). */
export function postpartumWeeks(deliveryDate: string | null | undefined, today: number = todayDay()): number | null {
  const born = dayNumber(deliveryDate);
  if (born === null || born > today) return null;
  return Math.floor((today - born) / 7);
}

export type DateProblem = 'invalid' | 'due_past' | 'due_far' | 'lmp_future' | 'lmp_old' | 'birth_future' | 'birth_old';

/** Checks the dates someone typed. Returns the first problem, or null when they are usable. */
export function checkPregnancyDates(input: { status: PregnancyStatus; dueDate?: string; lmpDate?: string; deliveryDate?: string }, today: number = todayDay()): DateProblem | null {
  if (input.status === 'postpartum') {
    const born = dayNumber(input.deliveryDate);
    if (born === null) return 'invalid';
    if (born > today) return 'birth_future';
    if (today - born > 365 * 2) return 'birth_old';
    return null;
  }
  if (input.lmpDate) {
    const lmp = dayNumber(input.lmpDate);
    if (lmp === null) return 'invalid';
    if (lmp > today) return 'lmp_future';
    if (today - lmp > 44 * 7) return 'lmp_old';
    return null;
  }
  const due = dayNumber(input.dueDate);
  if (due === null) return 'invalid';
  if (due < today - 14) return 'due_past';
  if (due > today + PREGNANCY_DAYS + 14) return 'due_far';
  return null;
}

/** Reads the saved record from portal_state, ignoring anything malformed. */
export function readPregnancy(portalState: Record<string, unknown> | null | undefined): PregnancyRecord | null {
  const raw = (portalState?.maternity as { pregnancy?: unknown } | undefined)?.pregnancy;
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<PregnancyRecord>;
  if (p.status !== 'pregnant' && p.status !== 'postpartum') return null;
  if (dayNumber(p.dueDate) === null) return null;
  return {
    status: p.status,
    dueDate: p.dueDate as string,
    lmpDate: typeof p.lmpDate === 'string' ? p.lmpDate : null,
    deliveryDate: typeof p.deliveryDate === 'string' && p.deliveryDate ? p.deliveryDate : null,
    babyCount: typeof p.babyCount === 'number' && p.babyCount > 0 ? p.babyCount : 1,
    history: typeof p.history === 'object' && p.history ? p.history : {},
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : undefined,
  };
}

/** "Jun 2 – Jun 8" in the phone's language. */
export function formatWeekRange(start: string, end: string, locale?: string): string {
  const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${fmt(start)} – ${fmt(end)}`;
}

/** "2027-5-1" (typed without leading zeros) → "2027-05-01". Anything incomplete is returned as it is. */
export function padIso(value: string): string {
  const [y, m, d] = value.split('-');
  return y && m && d && y.length === 4 ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : value;
}
