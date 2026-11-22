import { describe, it, expect } from 'vitest';
import { computeSkills } from '@/domain/skills';
import type { SkillEvent, SkillsConfig } from '@/domain/types';

describe('computeSkills', () => {
  const config: SkillsConfig = {
    intelligence: {
      name: 'Intelligence',
      description: 'Verified question accuracy',
      windowDays: 30,
      eventKinds: ['question_answered'],
      pointsPerEvent: { question_answered: 10 },
      levelThresholds: [0, 50, 150, 300],
    },
    timeManagement: {
      name: 'Time Management',
      description: 'Missions finished at or under par',
      windowDays: 14,
      eventKinds: ['run_finished'],
      pointsPerEvent: { run_finished_beat: 25, run_finished_met: 15 },
      levelThresholds: [0, 40, 100, 200],
    },
  };

  const now = new Date('2026-11-22T12:00:00.000Z');

  it('returns level 1 with 0 points when event log is empty', () => {
    const levels = computeSkills([], config, now);
    expect(levels['intelligence']?.level).toBe(1);
    expect(levels['intelligence']?.points).toBe(0);
    expect(levels['timeManagement']?.level).toBe(1);
    expect(levels['timeManagement']?.points).toBe(0);
  });

  it('computes correct level progression based on valid rolling events', () => {
    const events: SkillEvent[] = [
      {
        id: 'e1',
        kind: 'question_answered',
        at: '2026-11-20T10:00:00.000Z',
        payload: { correct: true, marks: 1 }, // 10 pts
      },
      {
        id: 'e2',
        kind: 'question_answered',
        at: '2026-11-21T10:00:00.000Z',
        payload: { correct: true, marks: 2 }, // 20 pts
      },
      {
        id: 'e3',
        kind: 'question_answered',
        at: '2026-11-22T08:00:00.000Z',
        payload: { correct: true, marks: 2 }, // 20 pts -> total 50 pts
      },
    ];

    const levels = computeSkills(events, config, now);
    // 50 points reaches threshold index 1 (threshold 50 = level 2)
    expect(levels['intelligence']?.points).toBe(50);
    expect(levels['intelligence']?.level).toBe(2);
  });

  it('ignores events outside the rolling window', () => {
    const events: SkillEvent[] = [
      {
        id: 'old-event',
        kind: 'question_answered',
        at: '2026-09-01T10:00:00.000Z', // > 30 days old
        payload: { correct: true, marks: 2 },
      },
      {
        id: 'recent-event',
        kind: 'question_answered',
        at: '2026-11-21T10:00:00.000Z', // inside 30 days
        payload: { correct: true, marks: 1 },
      },
    ];

    const levels = computeSkills(events, config, now);
    expect(levels['intelligence']?.points).toBe(10);
    expect(levels['intelligence']?.level).toBe(1);
  });

  it('is a deterministic pure function (same events give same levels)', () => {
    const events: SkillEvent[] = [
      {
        id: 'e1',
        kind: 'question_answered',
        at: '2026-11-21T10:00:00.000Z',
        payload: { correct: true, marks: 1 },
      },
    ];

    const res1 = computeSkills(events, config, now);
    const res2 = computeSkills(events, config, now);
    expect(res1).toEqual(res2);
  });

  it('enforces that level is never below 1', () => {
    const levels = computeSkills([], config, now);
    expect(levels['intelligence']?.level).toBeGreaterThanOrEqual(1);
  });
});
