import { checkPregnancyDates, dayNumber, dueFromLmp, postpartumWeeks, pregnancyProgress, readPregnancy } from '../pregnancy';

const day = (iso: string) => dayNumber(iso) as number;

describe('pregnancy dates', () => {
  it('rejects dates that do not exist', () => {
    expect(dayNumber('2026-02-30')).toBeNull();
    expect(dayNumber('2026-2-3')).toBeNull();
    expect(dayNumber('2028-02-29')).not.toBeNull();
  });

  it('adds 280 days to the last period for the due date', () => {
    expect(dueFromLmp('2026-03-01')).toBe('2026-12-06');
  });

  it('counts weeks, days and trimester from the due date', () => {
    // Due 2027-03-01: 280 days before is 2026-05-25. On 2026-11-12 that is 171 days = 24w3d.
    const p = pregnancyProgress('2027-03-01', day('2026-11-12'))!;
    expect([p.week, p.day, p.trimester]).toEqual([24, 3, 2]);
    expect(p.weeksToGo).toBe(16);
    expect(p.weekStart).toBe('2026-11-09');
    expect(p.weekEnd).toBe('2026-11-15');
    expect(p.overdue).toBe(false);
  });

  it('switches trimester at 14 and 28 weeks', () => {
    const due = '2027-03-01';
    const start = day(due) - 280;
    expect(pregnancyProgress(due, start + 13 * 7 + 6)!.trimester).toBe(1);
    expect(pregnancyProgress(due, start + 14 * 7)!.trimester).toBe(2);
    expect(pregnancyProgress(due, start + 28 * 7)!.trimester).toBe(3);
  });

  it('stops at zero weeks to go and flags long-past due dates', () => {
    const p = pregnancyProgress('2026-10-01', day('2026-11-20'))!;
    expect(p.weeksToGo).toBe(0);
    expect(p.progress).toBe(1);
    expect(p.overdue).toBe(true);
  });

  it('counts whole postpartum weeks and ignores a future birth date', () => {
    expect(postpartumWeeks('2026-11-01', day('2026-11-20'))).toBe(2);
    expect(postpartumWeeks('2026-11-25', day('2026-11-20'))).toBeNull();
  });

  it('checks typed dates', () => {
    const today = day('2026-12-09');
    expect(checkPregnancyDates({ status: 'pregnant', dueDate: '2027-05-01' }, today)).toBeNull();
    expect(checkPregnancyDates({ status: 'pregnant', dueDate: '2026-10-01' }, today)).toBe('due_past');
    expect(checkPregnancyDates({ status: 'pregnant', dueDate: '2028-01-01' }, today)).toBe('due_far');
    expect(checkPregnancyDates({ status: 'pregnant', lmpDate: '2027-01-01' }, today)).toBe('lmp_future');
    expect(checkPregnancyDates({ status: 'postpartum', deliveryDate: '2026-12-20' }, today)).toBe('birth_future');
    expect(checkPregnancyDates({ status: 'postpartum', deliveryDate: 'soon' }, today)).toBe('invalid');
  });

  it('reads only well-formed saved records', () => {
    expect(readPregnancy({})).toBeNull();
    expect(readPregnancy({ maternity: { pregnancy: { status: 'pregnant', dueDate: 'x' } } })).toBeNull();
    expect(readPregnancy({ maternity: { pregnancy: { status: 'pregnant', dueDate: '2027-05-01' } } })).toMatchObject({ babyCount: 1, deliveryDate: null });
  });
});
