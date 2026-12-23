import { lastSeverity, overallSeverityTrend, percentChange, symptomSeries, symptomTrend, weeklyHighlights } from '../flowInsights';
import { firstSteps, firstVisitPending, WEEKLY_STEPS } from '../../store/FlowContext';
import type { CheckinSymptomItem, WizardCheckin } from '../types';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn() }));

const item = (symptom: string, severityNow?: number, change: CheckinSymptomItem['change'] = 'No change'): CheckinSymptomItem => ({ symptom, change, changeScore: 0, severityNow });
const entry = (dateISO: string, items: CheckinSymptomItem[]): WizardCheckin => ({
  dateISO, adherencePct: null, supplementsTaken: [], sideEffects: [], notes: '',
  symptoms: { items }, wellbeing: { energy: null, mood: null, sleep: null, focus: null },
});

test('a percentage needs a starting rating above zero', () => {
  expect(percentChange(10, 6)).toBe(-40);
  expect(percentChange(5, 6)).toBe(20);
  expect(percentChange(0, 3)).toBeNull();
});

test('a symptom trend uses only rated check-ins, oldest first, and needs two of them', () => {
  const records = [entry('2026-05-05', [item('Fatigue', 6)]), entry('2026-04-07', [item('Fatigue', 10)]), entry('2026-04-21', [item('Fatigue')])];
  expect(symptomSeries(records, 'Fatigue').map(point => point.value)).toEqual([10, 6]);
  expect(symptomTrend(records, 'Fatigue')).toEqual({ from: 10, to: 6, percent: -40, count: 2 });
  expect(symptomTrend([records[0]], 'Fatigue')).toBeNull();
  expect(lastSeverity(records, 'Fatigue')).toBe(6);
  expect(lastSeverity(records, 'Brain fog')).toBeNull();
});

test('the overall trend averages each check-in and ignores unrated ones', () => {
  const records = [
    entry('2026-04-07', [item('Fatigue', 8), item('Brain fog', 8)]),
    entry('2026-04-14', [item('Fatigue')]),
    entry('2026-04-21', [item('Fatigue', 6), item('Brain fog', 4)]),
  ];
  expect(overallSeverityTrend(records)).toEqual({ from: 8, to: 5, percent: -38, count: 2 });
  expect(overallSeverityTrend(records.slice(0, 2))).toBeNull();
});

test('weekly highlights compare the newest check-in with the one before', () => {
  expect(weeklyHighlights([])).toEqual([]);
  expect(weeklyHighlights([entry('2026-04-07', [item('Fatigue', 5)])])).toEqual([{ kind: 'first' }]);
  const before = entry('2026-04-07', [item('Fatigue', 5), item('Brain fog', 4), item('Cramps', 3)]);
  const after = entry('2026-04-14', [item('Fatigue', 3), item('Brain fog', 6), item('Cramps', 3)]);
  expect(weeklyHighlights([after, before])).toEqual([
    { kind: 'better', symptom: 'Fatigue', percent: 40 },
    { kind: 'worse', symptom: 'Brain fog', percent: 50 },
  ]);
  expect(weeklyHighlights([before, entry('2026-04-14', [item('Fatigue', 5)])])).toEqual([{ kind: 'same' }]);
});

test('without ratings on both sides the reported change is used, with no percentage', () => {
  const before = entry('2026-04-07', [item('Fatigue')]);
  const after = entry('2026-04-14', [item('Fatigue', undefined, 'Slightly better')]);
  expect(weeklyHighlights([before, after])).toEqual([{ kind: 'better', symptom: 'Fatigue', percent: null }]);
});

test('step order follows the flow picture', () => {
  expect(firstSteps(false)).toEqual(['meds', 'symptoms', 'wellbeing', 'insights', 'plan', 'saved']);
  expect(firstSteps(true)[0]).toBe('account');
  expect(WEEKLY_STEPS).toEqual(['confirm', 'symptoms', 'wellbeing', 'insights', 'trend', 'report']);
});

test('the first visit is pending only for a new record that has not finished it', () => {
  expect(firstVisitPending({ checkins: [] }, false)).toBe(true);
  expect(firstVisitPending({ checkins: [] }, true)).toBe(false);
  expect(firstVisitPending({ checkins: [entry('2026-04-07', [])] }, false)).toBe(false);
});

import { translate } from '@/content/i18n';
import { EXTRA_EN } from '@/content/extraText';
import { EXTRA_PACKS } from '@/content/extraTextPacks';

describe('flow text in other languages', () => {
  const keys = Object.keys(EXTRA_EN).filter(key => key.startsWith('flow.'));
  it.each(['es', 'fr', 'ar', 'ur', 'sw'])('%s has every flow key with the same placeholders', lang => {
    for (const key of keys) {
      const text = EXTRA_PACKS[lang][key];
      expect(typeof text).toBe('string');
      expect((text.match(/\{\w+\}/g) ?? []).sort()).toEqual((EXTRA_EN[key].match(/\{\w+\}/g) ?? []).sort());
    }
  });
  it('uses the translation, and English when there is none', () => {
    expect(translate('flow.continue', 'es')).toBe(EXTRA_PACKS.es['flow.continue']);
    expect(translate('flow.continue', 'en')).toBe('Continue');
    expect(translate('flow.step_count', 'fr', { current: 2, total: 6 })).toContain('2');
  });
});
