import { describe, it, expect } from 'vitest';
import {
  calculateParMinutes,
  evaluateRunOutcome,
  evaluateRunCredit,
  getRemainingSeconds,
  isNearDeadline,
} from '@/domain/timer';

describe('timer domain functions', () => {
  describe('calculateParMinutes', () => {
    it('rounds up to nearest 5 minutes', () => {
      // 12 mins steps + (5 * 60s / 60) = 5 mins practice + (5 * 60s / 60) = 5 mins test = 22 mins -> rounds to 25 mins
      const par = calculateParMinutes(
        [{ estimateMinutes: 12 }],
        { questionCount: 5, secondsPerQuestion: 60 },
        { questionCount: 5, secondsPerQuestion: 60 }
      );
      expect(par).toBe(25);
    });

    it('returns minimum 5 minutes for empty or zero-duration steps', () => {
      const par = calculateParMinutes(
        [],
        { questionCount: 0, secondsPerQuestion: 0 },
        { questionCount: 0, secondsPerQuestion: 0 }
      );
      expect(par).toBe(5);
    });
  });

  describe('evaluateRunOutcome', () => {
    const startedAt = '2026-11-22T10:00:00.000Z';
    const deadlineAt = '2026-11-22T11:00:00.000Z'; // 60 minutes
    const limitMinutes = 60;

    it('returns beat if finished with at least 10% remaining', () => {
      // Finished at 10:50:00 -> 10 mins remaining out of 60 mins (16.6% >= 10%)
      const finishedAt = '2026-11-22T10:50:00.000Z';
      expect(evaluateRunOutcome(startedAt, deadlineAt, finishedAt, limitMinutes, 0.1)).toBe('beat');
    });

    it('returns met if finished before deadline with less than 10% remaining', () => {
      // Finished at 10:56:00 -> 4 mins remaining (6.6% < 10%)
      const finishedAt = '2026-11-22T10:56:00.000Z';
      expect(evaluateRunOutcome(startedAt, deadlineAt, finishedAt, limitMinutes, 0.1)).toBe('met');
    });

    it('returns missed if finished after the deadline', () => {
      // Finished at 11:02:00
      const finishedAt = '2026-11-22T11:02:00.000Z';
      expect(evaluateRunOutcome(startedAt, deadlineAt, finishedAt, limitMinutes, 0.1)).toBe('missed');
    });
  });

  describe('evaluateRunCredit', () => {
    it('grants full credit for missions only when checklist is complete and test passed', () => {
      expect(evaluateRunCredit('mission', true, true)).toBe('full');
      expect(evaluateRunCredit('mission', false, true)).toBe('none');
      expect(evaluateRunCredit('mission', true, false)).toBe('none');
      expect(evaluateRunCredit('mission', false, false)).toBe('none');
    });

    it('grants full credit for free tasks upon completion', () => {
      expect(evaluateRunCredit('free', false, false)).toBe('full');
    });
  });

  describe('getRemainingSeconds & isNearDeadline', () => {
    it('computes remaining seconds from deadline and injected now', () => {
      const deadlineAt = '2026-11-22T12:00:00.000Z';
      const now = new Date('2026-11-22T11:58:30.000Z');
      expect(getRemainingSeconds(deadlineAt, now)).toBe(90);
    });

    it('correctly detects near deadline warning state within 10%', () => {
      const startedAt = '2026-11-22T11:00:00.000Z';
      const deadlineAt = '2026-11-22T12:00:00.000Z'; // 60 min session
      const normalNow = new Date('2026-11-22T11:30:00.000Z');
      const warningNow = new Date('2026-11-22T11:55:00.000Z'); // 5 mins left <= 6 mins (10%)

      expect(isNearDeadline(startedAt, deadlineAt, normalNow)).toBe(false);
      expect(isNearDeadline(startedAt, deadlineAt, warningNow)).toBe(true);
    });
  });
});
