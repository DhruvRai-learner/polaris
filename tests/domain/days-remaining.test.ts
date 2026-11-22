import { describe, it, expect } from 'vitest';
import { daysRemaining, getLocalTodayDate } from '@/domain/days-remaining';

describe('daysRemaining', () => {
  it('returns 0 for the same calendar day', () => {
    expect(daysRemaining('2027-02-06', '2027-02-06')).toBe(0);
  });

  it('returns 1 for tomorrow', () => {
    expect(daysRemaining('2027-02-05', '2027-02-06')).toBe(1);
  });

  it('returns negative number for past dates', () => {
    expect(daysRemaining('2027-02-07', '2027-02-06')).toBe(-1);
    expect(daysRemaining('2027-02-16', '2027-02-06')).toBe(-10);
  });

  it('handles month boundaries correctly', () => {
    expect(daysRemaining('2027-01-31', '2027-02-01')).toBe(1);
    expect(daysRemaining('2026-11-22', '2027-02-06')).toBe(76);
  });

  it('handles leap years correctly (e.g. 2028 leap day)', () => {
    // 2028 is a leap year (29 days in Feb)
    expect(daysRemaining('2028-02-28', '2028-03-01')).toBe(2);
    // 2027 is not a leap year (28 days in Feb)
    expect(daysRemaining('2027-02-28', '2027-03-01')).toBe(1);
  });

  it('throws an error for missing or malformed dates', () => {
    expect(() => daysRemaining('', '2027-02-06')).toThrow();
    expect(() => daysRemaining('2027-02-06', 'invalid')).toThrow();
  });

  it('getLocalTodayDate returns exact local YYYY-MM-DD', () => {
    const fixedDate = new Date(2026, 10, 22, 23, 45, 0); // Nov 22, 2026 local
    expect(getLocalTodayDate(fixedDate)).toBe('2026-11-22');

    const nextMorning = new Date(2026, 10, 23, 1, 15, 0); // Nov 23, 2026 local
    expect(getLocalTodayDate(nextMorning)).toBe('2026-11-23');
  });
});
