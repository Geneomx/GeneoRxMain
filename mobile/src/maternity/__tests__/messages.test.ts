import type { DoctorMessage } from '@/api/doctors';
import { awaitingPatient, initials, latestTurn, sortThreads, threadForDoctor } from '../messages';

const msg = (id: number, over: Partial<DoctorMessage> = {}): DoctorMessage => ({
  id, doctor_id: 7, doctor: 'Dr Ada Okafor', doctor_specialty: null, body: 'Hello', status: 'new',
  thread: [], reply: null, replied_at: null, created_at: `2026-12-0${id}T10:00:00Z`, ...over,
});

describe('maternal messages helpers', () => {
  it('uses the last turn, or the opening message when there are no turns', () => {
    expect(latestTurn(msg(1)).body).toBe('Hello');
    expect(latestTurn(msg(1, { opened_by: 'doctor' })).from).toBe('doctor');
    expect(latestTurn(msg(1, { thread: [{ id: 1, from: 'patient', body: 'a', at: 'x' }, { id: 2, from: 'doctor', body: 'b', at: 'y' }] })).body).toBe('b');
  });

  it('sorts newest activity first and counts threads waiting on the patient', () => {
    const a = msg(1, { thread: [{ id: 1, from: 'doctor', body: 'reply', at: '2026-12-09T00:00:00Z' }] });
    const b = msg(2);
    const c = msg(3, { status: 'closed', thread: [{ id: 2, from: 'doctor', body: 'bye', at: '2026-12-08T00:00:00Z' }] });
    expect(sortThreads([b, c, a]).map(m => m.id)).toEqual([1, 3, 2]);
    expect(awaitingPatient([a, b, c])).toBe(1);
  });

  it('finds the open thread with a doctor, never a closed one', () => {
    expect(threadForDoctor([msg(1, { status: 'closed' }), msg(2, { doctor_id: 8 })], 7)).toBeNull();
    expect(threadForDoctor([msg(1), msg(3)], 7)?.id).toBe(3);
  });

  it('makes initials without the title', () => {
    expect(initials('Dr Ada Okafor')).toBe('AO');
    expect(initials('Nurse')).toBe('N');
    expect(initials('')).toBe('?');
  });
});
