/**
 * GeneoRx Maternal health data: readings, labs, daily check-ins and early-warning alerts.
 *
 * Stored on the account in portal_state.maternity as maps keyed by id (or by date for check-ins).
 * The server merges portal_state recursively, so maps (never lists) keep edits and deletions safe:
 * a deleted entry is sent as null and filtered out on read.
 */

export type VitalType = 'bp' | 'hr' | 'weight' | 'glucose';

export interface Vital {
  id: string;
  type: VitalType;
  /** bp only */
  systolic?: number | null;
  diastolic?: number | null;
  /** hr: bpm · weight: kg · glucose: mg/dL (always stored in these units) */
  value?: number | null;
  measuredAt: string;
  source: 'manual';
}

export interface LabResult { id: string; name: string; value: string; unit?: string | null; date: string; note?: string | null }

export const CHECKIN_SYMPTOMS = ['headache', 'nausea', 'swelling', 'blurred_vision', 'short_breath'] as const;
export type CheckinSymptom = typeof CHECKIN_SYMPTOMS[number];
export type Feeling = 'great' | 'good' | 'okay' | 'low' | 'bad';
export type Level = 'low' | 'ok' | 'high';
export type Movement = 'normal' | 'less' | 'not_sure';

export interface Checkin {
  date: string;
  /** Every symptom key is always sent (true/false), so a later edit can clear one. */
  symptoms: Record<CheckinSymptom, boolean>;
  feeling?: Feeling | null;
  energy?: Level | null;
  sleep?: Level | null;
  movement?: Movement | null;
  notes?: string | null;
  savedAt: string;
}

export type AlertSeverity = 'needs_review' | 'urgent';
export type AlertStatus = 'open' | 'acknowledged' | 'reviewed';
export type AlertReason = 'bp_high' | 'bp_severe' | 'hr_high' | 'glucose_high' | 'glucose_low' | 'preeclampsia_symptoms' | 'short_breath' | 'symptom_watch' | 'movement_less' | 'epds_high' | 'epds_self_harm';

export interface MaternalAlert {
  id: string;
  severity: AlertSeverity;
  reason: AlertReason;
  status: AlertStatus;
  createdAt: string;
  /** e.g. "152/96 mmHg" or "Headache, Blurred vision" */
  detail?: string | null;
  /** Set by the server when a linked doctor was told. */
  notifiedAt?: string | null;
  /** Set when a doctor marks it reviewed. */
  reviewedBy?: string | null;
  reviewNote?: string | null;
  /** When the status last changed (set by the server when a doctor reviews it). */
  statusAt?: string | null;
}

export interface MaternityUnits { weight: 'lb' | 'kg'; glucose: 'mg' | 'mmol' }

export interface MaternalHealth {
  vitals: Vital[];
  labs: LabResult[];
  checkins: Checkin[];
  alerts: MaternalAlert[];
  units: MaternityUnits;
}

/**
 * Starting thresholds for early warning. PROVISIONAL: the client's clinician must sign these off
 * before release. Kept together here so the server can use the same numbers later.
 */
export const ALERT_RULES = {
  bpReview: { systolic: 140, diastolic: 90 },
  bpUrgent: { systolic: 160, diastolic: 110 },
  hrReview: 120,
  glucoseHigh: 140,
  glucoseLow: 60,
  movementFromWeek: 28,
};

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' && v ? v : null);

/** Reads everything under portal_state.maternity, dropping deleted (null) and malformed entries. Newest first. */
export function readHealth(portalState: Record<string, unknown> | null | undefined): MaternalHealth {
  const root = obj(obj(portalState).maternity);
  const vitals: Vital[] = Object.entries(obj(root.vitals)).flatMap(([id, raw]) => {
    const v = obj(raw);
    const type = v.type as VitalType;
    const measuredAt = str(v.measuredAt);
    if (!measuredAt || !['bp', 'hr', 'weight', 'glucose'].includes(type)) return [];
    if (type === 'bp' ? num(v.systolic) === null || num(v.diastolic) === null : num(v.value) === null) return [];
    return [{ id, type, systolic: num(v.systolic), diastolic: num(v.diastolic), value: num(v.value), measuredAt, source: 'manual' as const }];
  }).sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  const labs: LabResult[] = Object.entries(obj(root.labs)).flatMap(([id, raw]) => {
    const l = obj(raw);
    const name = str(l.name), value = str(l.value), date = str(l.date);
    return name && value && date ? [{ id, name, value, date, unit: str(l.unit), note: str(l.note) }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date));
  const checkins: Checkin[] = Object.entries(obj(root.checkins)).flatMap(([date, raw]) => {
    const c = obj(raw);
    if (!str(c.savedAt)) return [];
    const s = obj(c.symptoms);
    const symptoms = Object.fromEntries(CHECKIN_SYMPTOMS.map(k => [k, s[k] === true])) as Record<CheckinSymptom, boolean>;
    return [{ date, symptoms, feeling: str(c.feeling) as Feeling | null, energy: str(c.energy) as Level | null, sleep: str(c.sleep) as Level | null,
      movement: str(c.movement) as Movement | null, notes: str(c.notes), savedAt: c.savedAt as string }];
  }).sort((a, b) => b.date.localeCompare(a.date));
  const alerts: MaternalAlert[] = Object.entries(obj(root.alerts)).flatMap(([id, raw]) => {
    const a = obj(raw);
    const createdAt = str(a.createdAt);
    if (!createdAt || (a.severity !== 'needs_review' && a.severity !== 'urgent')) return [];
    const status = (['open', 'acknowledged', 'reviewed'].includes(a.status as string) ? a.status : 'open') as AlertStatus;
    return [{ id, severity: a.severity as AlertSeverity, reason: a.reason as AlertReason, status, createdAt, detail: str(a.detail),
      notifiedAt: str(a.notifiedAt), reviewedBy: str(a.reviewedBy), reviewNote: str(a.reviewNote), statusAt: str(a.statusAt) }];
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const u = obj(root.units);
  return { vitals, labs, checkins, alerts, units: { weight: u.weight === 'kg' ? 'kg' : 'lb', glucose: u.glucose === 'mmol' ? 'mmol' : 'mg' } };
}

// ── Units ──
export const LB_PER_KG = 2.2046226;
export const MG_PER_MMOL = 18.0182;
export const round1 = (n: number) => Math.round(n * 10) / 10;

export function weightToKg(value: number, unit: MaternityUnits['weight']) { return unit === 'kg' ? value : value / LB_PER_KG; }
export function weightFromKg(kg: number, unit: MaternityUnits['weight']) { return round1(unit === 'kg' ? kg : kg * LB_PER_KG); }
export function glucoseToMg(value: number, unit: MaternityUnits['glucose']) { return unit === 'mg' ? value : value * MG_PER_MMOL; }
export function glucoseFromMg(mg: number, unit: MaternityUnits['glucose']) { return unit === 'mg' ? Math.round(mg) : round1(mg / MG_PER_MMOL); }

/** Plausible ranges a person can type; anything outside is a typo, not a reading. */
export const INPUT_LIMITS = {
  systolic: [60, 260], diastolic: [30, 160], hr: [30, 220], weightKg: [30, 250], glucoseMg: [20, 600],
} as const;

export function inRange(value: number, [min, max]: readonly [number, number]) { return Number.isFinite(value) && value >= min && value <= max; }

// ── Early-warning rules ──
export interface AlertDraft { severity: AlertSeverity; reason: AlertReason; detail?: string }

export function evaluateVital(v: Pick<Vital, 'type' | 'systolic' | 'diastolic' | 'value'>): AlertDraft | null {
  const r = ALERT_RULES;
  if (v.type === 'bp' && v.systolic != null && v.diastolic != null) {
    const detail = `${v.systolic}/${v.diastolic} mmHg`;
    if (v.systolic >= r.bpUrgent.systolic || v.diastolic >= r.bpUrgent.diastolic) return { severity: 'urgent', reason: 'bp_severe', detail };
    if (v.systolic >= r.bpReview.systolic || v.diastolic >= r.bpReview.diastolic) return { severity: 'needs_review', reason: 'bp_high', detail };
  }
  if (v.type === 'hr' && v.value != null && v.value >= r.hrReview) return { severity: 'needs_review', reason: 'hr_high', detail: `${v.value} bpm` };
  if (v.type === 'glucose' && v.value != null) {
    if (v.value >= r.glucoseHigh) return { severity: 'needs_review', reason: 'glucose_high', detail: `${Math.round(v.value)} mg/dL` };
    if (v.value <= r.glucoseLow) return { severity: 'needs_review', reason: 'glucose_low', detail: `${Math.round(v.value)} mg/dL` };
  }
  return null;
}

/** Symptoms and baby movement from one check-in. Returns every alert it raises (most serious first). */
export function evaluateCheckin(c: Pick<Checkin, 'symptoms' | 'movement'>, pregnancyWeek: number | null): AlertDraft[] {
  const s = c.symptoms;
  const out: AlertDraft[] = [];
  if (s.short_breath) out.push({ severity: 'urgent', reason: 'short_breath' });
  if (s.headache && s.blurred_vision) out.push({ severity: 'urgent', reason: 'preeclampsia_symptoms' });
  if (c.movement === 'less' && pregnancyWeek !== null && pregnancyWeek >= ALERT_RULES.movementFromWeek) out.push({ severity: 'urgent', reason: 'movement_less' });
  const watch = (['headache', 'swelling', 'blurred_vision'] as const).filter(k => s[k]);
  if (!out.some(a => a.reason === 'preeclampsia_symptoms') && watch.length) out.push({ severity: 'needs_review', reason: 'symptom_watch', detail: watch.join(',') });
  return out;
}

/** "All good" needs at least one reading or check-in and no open alert. */
export type HealthStatus = 'none' | 'good' | 'review' | 'urgent';
export function healthStatus(h: Pick<MaternalHealth, 'vitals' | 'checkins' | 'alerts'>): HealthStatus {
  const open = h.alerts.filter(a => a.status === 'open');
  if (open.some(a => a.severity === 'urgent')) return 'urgent';
  if (open.length) return 'review';
  return h.vitals.length || h.checkins.length ? 'good' : 'none';
}

export type Range = '7d' | '30d' | 'all';
export function withinRange<T>(items: T[], at: (item: T) => string, range: Range, now: Date = new Date()): T[] {
  if (range === 'all') return items;
  const since = now.getTime() - (range === '7d' ? 7 : 30) * 86_400_000;
  return items.filter(i => new Date(at(i)).getTime() >= since);
}
