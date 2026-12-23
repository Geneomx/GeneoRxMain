jest.mock('@/api/client', () => ({ apiRequest: jest.fn() }));

import { doctorCodeFromUrl, normalizeDoctorCode } from '../careLinks';

describe('doctor invite codes', () => {
  it('normalises typed codes', () => {
    expect(normalizeDoctorCode(' k7q4-m2xp ')).toBe('K7Q4M2XP');
  });

  it('reads the code from the app link and the web fallback', () => {
    expect(doctorCodeFromUrl('geneorx://join?code=K7Q4M2XP')).toBe('K7Q4M2XP');
    expect(doctorCodeFromUrl('https://geneorx.com/join?code=k7q4-m2xp')).toBe('K7Q4M2XP');
    expect(doctorCodeFromUrl('geneorx://join?ref=qr&code=K7Q4M2XP')).toBe('K7Q4M2XP');
  });

  it('ignores links that are not invites or carry no usable code', () => {
    expect(doctorCodeFromUrl('geneorx://reset?token=abc&email=a%40b.c')).toBeNull();
    expect(doctorCodeFromUrl('https://evil.example/login?code=K7Q4M2XP')).toBeNull();
    expect(doctorCodeFromUrl('geneorx://join?code=AB')).toBeNull();
    expect(doctorCodeFromUrl('not a url')).toBeNull();
  });
});
