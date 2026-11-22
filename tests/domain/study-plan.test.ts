import { describe, expect, it } from 'vitest';
import {
  applySchedulePreset,
  clampPlannedMinutes,
  generateStudyPlanDraft,
  type StudyPlanConfig,
} from '@/domain/study-plan';

describe('editable schedule presets and 30-day draft', () => {
  const baseConfig: StudyPlanConfig = {
    goal: 'Finish GATE EC core',
    examDate: '2027-02-06',
    dailyMinutes: 40,
    studyDays: [1, 2],
    notes: 'Keep weekends light',
  };

  it('changes only minutes and study days when applying a preset', () => {
    const next = applySchedulePreset(baseConfig, 'weekend');
    expect(next.dailyMinutes).toBe(45);
    expect(next.studyDays).toEqual([2, 4, 6, 0]);
    expect(next.goal).toBe('Finish GATE EC core');
    expect(next.examDate).toBe('2027-02-06');
    expect(next.notes).toBe('Keep weekends light');
  });

  it('clamps invalid planned minutes back to valid range 1..1440', () => {
    expect(clampPlannedMinutes(0, 45)).toBe(45);
    expect(clampPlannedMinutes(Number.NaN, 30)).toBe(30);
    expect(clampPlannedMinutes(2000, 60)).toBe(60);
    expect(clampPlannedMinutes(90, 30)).toBe(90);
  });

  it('caps draft at 30 days and stops before examDate', () => {
    const tasks = generateStudyPlanDraft(
      { ...baseConfig, examDate: '2026-11-30', studyDays: [0, 1, 2, 3, 4, 5, 6] },
      ['Networks', 'Signals'],
      new Date('2026-11-22T10:00:00'),
    );
    expect(tasks.length).toBe(8);
    expect(tasks[0]?.date).toBe('2026-11-22');
    expect(tasks[7]?.date).toBe('2026-11-29');
  });
});
