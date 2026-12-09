import { EPDS_ITEMS, evaluateEpds, readEpds, scoreEpds } from '../epds';

describe('EPDS', () => {
  it('has 10 items of 4 options each, scored 0-3 with items 3 and 5-10 reversed', () => {
    expect(EPDS_ITEMS).toHaveLength(10);
    EPDS_ITEMS.forEach(item => expect(item.options.map(o => o.score).sort()).toEqual([0, 1, 2, 3]));
    expect(EPDS_ITEMS[0].options[0].score).toBe(0);
    expect(EPDS_ITEMS[2].options[0].score).toBe(3);
    expect(EPDS_ITEMS[3].options[0].score).toBe(0);
    expect(EPDS_ITEMS[9].options[3]).toEqual({ label: 'Never', score: 0 });
  });

  it('totals the score and bands it', () => {
    expect(scoreEpds([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toEqual({ score: 0, selfHarm: false, band: 'low' });
    expect(scoreEpds([1, 1, 1, 1, 1, 1, 1, 1, 2, 0]).band).toBe('possible');
    expect(scoreEpds([2, 2, 2, 2, 2, 1, 1, 1, 0, 0])).toMatchObject({ score: 13, band: 'likely' });
    expect(() => scoreEpds([0, 0])).toThrow();
    expect(() => scoreEpds([0, 0, 0, 0, 0, 0, 0, 0, 0, 4])).toThrow();
  });

  it('raises an urgent alert for any self-harm answer, even with a low total', () => {
    const r = scoreEpds([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    expect(r).toMatchObject({ score: 1, selfHarm: true });
    expect(evaluateEpds(r)).toEqual([{ severity: 'urgent', reason: 'epds_self_harm' }]);
  });

  it('asks for review from 13, and not for a possible-depression score alone', () => {
    expect(evaluateEpds(scoreEpds([1, 1, 1, 1, 1, 1, 1, 1, 2, 0]))).toEqual([]);
    expect(evaluateEpds(scoreEpds([2, 2, 2, 2, 2, 1, 1, 1, 0, 0]))).toEqual([{ severity: 'needs_review', reason: 'epds_high', detail: 'EPDS 13' }]);
  });

  it('reads saved check-ins newest first and drops deleted or broken ones', () => {
    const list = readEpds({ maternity: { epds: {
      a: { answers: '0,0,0,0,0,0,0,0,0,0', takenAt: '2026-12-01T10:00:00Z' },
      b: { answers: '3,3,3,3,3,3,3,3,3,3', takenAt: '2026-12-08T10:00:00Z' },
      c: null,
      d: { answers: '1,2', takenAt: '2026-12-09T10:00:00Z' },
    } } });
    expect(list.map(e => [e.id, e.score, e.selfHarm])).toEqual([['b', 30, true], ['a', 0, false]]);
  });
});
