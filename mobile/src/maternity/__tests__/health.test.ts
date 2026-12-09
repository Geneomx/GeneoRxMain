import { evaluateCheckin, evaluateVital, glucoseFromMg, glucoseToMg, healthStatus, readHealth, weightFromKg, weightToKg, withinRange, type Checkin } from '../health';

const none = { headache: false, nausea: false, swelling: false, blurred_vision: false, short_breath: false };

describe('early-warning rules', () => {
  it('grades blood pressure at the review and urgent lines', () => {
    expect(evaluateVital({ type: 'bp', systolic: 128, diastolic: 82 })).toBeNull();
    expect(evaluateVital({ type: 'bp', systolic: 140, diastolic: 80 })).toMatchObject({ severity: 'needs_review', reason: 'bp_high' });
    expect(evaluateVital({ type: 'bp', systolic: 130, diastolic: 90 })).toMatchObject({ severity: 'needs_review' });
    expect(evaluateVital({ type: 'bp', systolic: 160, diastolic: 100 })).toMatchObject({ severity: 'urgent', reason: 'bp_severe', detail: '160/100 mmHg' });
    expect(evaluateVital({ type: 'bp', systolic: 150, diastolic: 110 })).toMatchObject({ severity: 'urgent' });
  });

  it('flags fast heart rate and out-of-range glucose', () => {
    expect(evaluateVital({ type: 'hr', value: 119 })).toBeNull();
    expect(evaluateVital({ type: 'hr', value: 120 })).toMatchObject({ reason: 'hr_high' });
    expect(evaluateVital({ type: 'glucose', value: 140 })).toMatchObject({ reason: 'glucose_high' });
    expect(evaluateVital({ type: 'glucose', value: 55 })).toMatchObject({ reason: 'glucose_low' });
    expect(evaluateVital({ type: 'weight', value: 300 })).toBeNull();
  });

  it('treats headache with blurred vision, breathlessness and fewer movements as urgent', () => {
    expect(evaluateCheckin({ symptoms: { ...none, headache: true, blurred_vision: true } }, 30)).toEqual([{ severity: 'urgent', reason: 'preeclampsia_symptoms' }]);
    expect(evaluateCheckin({ symptoms: { ...none, short_breath: true } }, 20)[0]).toMatchObject({ severity: 'urgent', reason: 'short_breath' });
    expect(evaluateCheckin({ symptoms: none, movement: 'less' }, 30)[0]).toMatchObject({ reason: 'movement_less' });
    expect(evaluateCheckin({ symptoms: none, movement: 'less' }, 22)).toEqual([]);
  });

  it('asks for review on a single warning symptom and ignores nausea', () => {
    expect(evaluateCheckin({ symptoms: { ...none, swelling: true } }, 30)).toEqual([{ severity: 'needs_review', reason: 'symptom_watch', detail: 'swelling' }]);
    expect(evaluateCheckin({ symptoms: { ...none, nausea: true } }, 10)).toEqual([]);
  });
});

describe('health records', () => {
  it('reads maps, drops deleted and malformed entries, newest first', () => {
    const h = readHealth({ maternity: {
      vitals: {
        a: { type: 'bp', systolic: 120, diastolic: 80, measuredAt: '2026-12-01T08:00:00Z' },
        b: { type: 'hr', value: 80, measuredAt: '2026-12-05T08:00:00Z' },
        c: null,
        d: { type: 'bp', systolic: 120, measuredAt: '2026-12-02T08:00:00Z' },
      },
      checkins: { '2026-12-08': { symptoms: { headache: true }, savedAt: '2026-12-08T09:00:00Z' } },
      alerts: { x: { severity: 'urgent', reason: 'bp_severe', createdAt: '2026-12-05T08:00:00Z', status: 'weird' } },
      units: { weight: 'kg' },
    } });
    expect(h.vitals.map(v => v.id)).toEqual(['b', 'a']);
    expect(h.checkins[0].symptoms).toEqual({ ...none, headache: true });
    expect(h.alerts[0].status).toBe('open');
    expect(h.units).toEqual({ weight: 'kg', glucose: 'mg' });
  });

  it('works out the status from open alerts', () => {
    const checkin = { date: '2026-12-08' } as Checkin;
    expect(healthStatus({ vitals: [], checkins: [], alerts: [] })).toBe('none');
    expect(healthStatus({ vitals: [], checkins: [checkin], alerts: [] })).toBe('good');
    expect(healthStatus({ vitals: [], checkins: [checkin], alerts: [{ id: '1', severity: 'needs_review', reason: 'bp_high', status: 'open', createdAt: 'x' }] })).toBe('review');
    expect(healthStatus({ vitals: [], checkins: [checkin], alerts: [{ id: '1', severity: 'urgent', reason: 'bp_severe', status: 'acknowledged', createdAt: 'x' }] })).toBe('good');
  });

  it('converts units both ways', () => {
    expect(weightFromKg(weightToKg(150, 'lb'), 'lb')).toBe(150);
    expect(glucoseFromMg(glucoseToMg(5.5, 'mmol'), 'mmol')).toBe(5.5);
    expect(glucoseFromMg(99.4, 'mg')).toBe(99);
  });

  it('filters by date range', () => {
    const now = new Date('2026-12-09T12:00:00Z');
    const items = ['2026-12-08T00:00:00Z', '2026-11-25T00:00:00Z', '2026-09-01T00:00:00Z'];
    expect(withinRange(items, i => i, '7d', now)).toHaveLength(1);
    expect(withinRange(items, i => i, '30d', now)).toHaveLength(2);
    expect(withinRange(items, i => i, 'all', now)).toHaveLength(3);
  });
});
