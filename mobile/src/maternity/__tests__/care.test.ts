import { appointmentDate, dosesForDay, medPayload, nextDose, parseTimes, readCare, splitAppointments } from '../care';

describe('medicine times', () => {
  it('cleans, de-duplicates and sorts typed times', () => {
    expect(parseTimes('20:30, 8:00 8:00')).toEqual(['08:00', '20:30']);
    expect(parseTimes('24:00')).toBeNull();
    expect(parseTimes('8am')).toBeNull();
    expect(parseTimes(' ')).toBeNull();
  });
});

describe('maternal care records', () => {
  const state = { maternity: {
    meds: {
      v: { name: 'Prenatal vitamin', dose: '1 tablet', kind: 'supplement', times: '08:00', reminders: true, startDate: '2026-12-01' },
      a: { name: 'Aspirin', dose: '81 mg', times: '20:00,08:00', startDate: '2026-12-05' },
      gone: null,
      bad: { name: 'Iron', times: 'later', startDate: '2026-12-01' },
      stopped: { name: 'Old', times: '09:00', startDate: '2026-11-01', active: false },
    },
    medLogs: { '2026-12-09': { 'v@08:00': '2026-12-09T08:05:00Z', 'a@08:00': null } },
    appointments: {
      p: { title: 'OB visit', startsAt: '2026-12-01T10:00', provider: 'Dr. Lee' },
      u: { title: 'Ultrasound', startsAt: '2026-12-20T09:30' },
      bad: { title: 'No time', startsAt: '2026-12-20' },
    },
  } };

  it('reads meds as lists of times and drops deleted or broken ones', () => {
    const { meds } = readCare(state);
    expect(meds.map(m => m.id)).toEqual(['a', 'v', 'stopped']);
    expect(meds[0].times).toEqual(['08:00', '20:00']);
    expect(meds[1]).toMatchObject({ kind: 'supplement', reminders: true, active: true });
    expect(meds[2].active).toBe(false);
  });

  it('lists the day\'s doses with what was taken', () => {
    const { meds, medLogs } = readCare(state);
    const doses = dosesForDay(meds, medLogs, '2026-12-09');
    expect(doses.map(d => `${d.med.id}@${d.time}:${d.takenAt ? 'y' : 'n'}`)).toEqual(['a@08:00:n', 'v@08:00:y', 'a@20:00:n']);
    expect(dosesForDay(meds, medLogs, '2026-12-02').map(d => d.med.id)).toEqual(['v']);
  });

  it('picks the next dose still to take', () => {
    const { meds, medLogs } = readCare(state);
    const doses = dosesForDay(meds, medLogs, '2026-12-09');
    expect(nextDose(doses, '12:00')).toMatchObject({ time: '20:00' });
    expect(nextDose(doses, '07:00')).toMatchObject({ time: '08:00', med: { id: 'a' } });
    expect(nextDose(doses, '21:00')).toMatchObject({ time: '20:00' });
  });

  it('sends times as text so the server merge cannot keep removed ones', () => {
    expect(medPayload({ name: 'X', dose: '', kind: 'medicine', times: ['08:00', '20:00'], reminders: false, active: true, startDate: '2026-12-01' }).times).toBe('08:00,20:00');
  });

  it('splits appointments into upcoming and past by local time', () => {
    const { appointments } = readCare(state);
    const { upcoming, past } = splitAppointments(appointments, '2026-12-09T12:00');
    expect(upcoming.map(a => a.id)).toEqual(['u']);
    expect(past.map(a => a.id)).toEqual(['p']);
    expect(appointmentDate('2026-12-20T09:30').getHours()).toBe(9);
  });
});
