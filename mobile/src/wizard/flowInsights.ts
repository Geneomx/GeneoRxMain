// Numbers shown on Home, "Updated insights" and "Symptom trend".
// They come only from severity ratings the person gave. A missing rating is never treated as zero,
// and a single rating is never presented as a change.

import { compareCheckins } from './checkinOrder';
import type { WizardCheckin } from './types';

const rated = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10;
const ordered = (checkins: WizardCheckin[]) => checkins.filter(record => Number.isFinite(new Date(record.dateISO).getTime())).sort(compareCheckins);

/** Change from one rating to a later one, as a whole percentage. Null when the start is 0 (no base to compare with). */
export function percentChange(from: number, to: number): number | null {
  if (!(from > 0)) return null;
  // Halves round away from zero, so a drop of 37.5% reads the same as a rise of 37.5%.
  const percent = ((to - from) / from) * 100;
  return Math.sign(percent) * Math.round(Math.abs(percent)) + 0;
}

export type Trend = { from: number; to: number; percent: number | null; count: number };

/** Average rated severity of each of the last `limit` check-ins, first against last. */
export function overallSeverityTrend(checkins: WizardCheckin[], limit = 4): Trend | null {
  const averages = ordered(checkins).slice(-limit).flatMap(record => {
    const values = record.symptoms.items.map(item => item.severityNow).filter(rated);
    return values.length ? [values.reduce((sum, value) => sum + value, 0) / values.length] : [];
  });
  if (averages.length < 2) return null;
  const from = averages[0], to = averages[averages.length - 1];
  return { from, to, percent: percentChange(from, to), count: averages.length };
}

/** One symptom's rated severities over the last `limit` rated check-ins, oldest first. */
export function symptomSeries(checkins: WizardCheckin[], symptom: string, limit = 8): Array<{ time: number; value: number }> {
  return ordered(checkins).flatMap(record => {
    const value = record.symptoms.items.find(item => item.symptom === symptom)?.severityNow;
    return rated(value) ? [{ time: new Date(record.dateISO).getTime(), value }] : [];
  }).slice(-limit);
}

export function symptomTrend(checkins: WizardCheckin[], symptom: string, limit = 8): Trend | null {
  const series = symptomSeries(checkins, symptom, limit);
  if (series.length < 2) return null;
  const from = series[0].value, to = series[series.length - 1].value;
  return { from, to, percent: percentChange(from, to), count: series.length };
}

export type WeeklyHighlight =
  | { kind: 'first' }
  | { kind: 'same' }
  | { kind: 'better' | 'worse'; symptom: string; percent: number | null };

/**
 * What changed between the newest check-in and the one before it.
 * The largest rated drop wins; without ratings on both sides, the person's own Better / Worse answer is used.
 */
export function weeklyHighlights(checkins: WizardCheckin[]): WeeklyHighlight[] {
  const records = ordered(checkins);
  const latest = records.at(-1), previous = records.at(-2);
  if (!latest) return [];
  if (!previous) return [{ kind: 'first' }];
  const moves = latest.symptoms.items.flatMap(item => {
    const before = previous.symptoms.items.find(row => row.symptom === item.symptom)?.severityNow;
    if (rated(before) && rated(item.severityNow) && before !== item.severityNow) {
      return [{ symptom: item.symptom, delta: item.severityNow - before, percent: percentChange(before, item.severityNow) }];
    }
    if (item.change === 'Slightly better' || item.change === 'Much better') return [{ symptom: item.symptom, delta: -0.5, percent: null }];
    if (item.change === 'Worse') return [{ symptom: item.symptom, delta: 0.5, percent: null }];
    return [];
  });
  const better = moves.filter(move => move.delta < 0).sort((a, b) => a.delta - b.delta)[0];
  const worse = moves.filter(move => move.delta > 0).sort((a, b) => b.delta - a.delta)[0];
  const out: WeeklyHighlight[] = [];
  if (better) out.push({ kind: 'better', symptom: better.symptom, percent: better.percent === null ? null : Math.abs(better.percent) });
  if (worse) out.push({ kind: 'worse', symptom: worse.symptom, percent: worse.percent === null ? null : Math.abs(worse.percent) });
  return out.length ? out : [{ kind: 'same' }];
}

/** The previous rated severity of a symptom, shown as a hint next to this week's slider. */
export function lastSeverity(checkins: WizardCheckin[], symptom: string): number | null {
  return symptomSeries(checkins, symptom, 1)[0]?.value ?? null;
}
