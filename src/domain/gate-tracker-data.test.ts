import { describe, expect, it } from 'vitest';
import {
  HISTORICAL_TRAJECTORY,
  INITIAL_SPRINT_TOPICS,
  INITIAL_TEST_SERIES,
  SUBJECT_WEIGHTAGES,
  TRAJECTORY_DELTAS,
  createInitialSprintTopics,
  createInitialTestSeries,
  getDerivedBlunderEntries,
  inferBlunderErrorType,
  inferTestSubject,
} from './gate-tracker-data';
import type { BlunderEntry, MockLogEntry } from './types';

describe('40-Day Sprint Seed Data', () => {
  it('contains 40 contiguous topics across Days 1-40 with expected aggregate totals', () => {
    expect(INITIAL_SPRINT_TOPICS).toHaveLength(40);

    const days = INITIAL_SPRINT_TOPICS.map((t) => t.day);
    expect(days).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));

    const totalDone = INITIAL_SPRINT_TOPICS.reduce((sum, t) => sum + t.done, 0);
    const totalLectures = INITIAL_SPRINT_TOPICS.reduce((sum, t) => sum + t.total, 0);
    const totalAtt = INITIAL_SPRINT_TOPICS.reduce((sum, t) => sum + t.att, 0);
    const totalCor = INITIAL_SPRINT_TOPICS.reduce((sum, t) => sum + t.cor, 0);
    const notesCount = INITIAL_SPRINT_TOPICS.filter((t) => t.note.trim().length > 0).length;

    expect(totalDone).toBe(69);
    expect(totalLectures).toBe(348);
    expect(totalAtt).toBe(175);
    expect(totalCor).toBe(154);
    expect(notesCount).toBe(11);

    const day39 = INITIAL_SPRINT_TOPICS.find((t) => t.day === 39);
    expect(day39?.note).toBe('Non-core ECE weightage (0 to 1M)');

    for (const topic of INITIAL_SPRINT_TOPICS) {
      expect(topic.topic.includes('\u2014')).toBe(false);
      expect(topic.note.includes('\u2014')).toBe(false);
      expect(topic.cor).toBeLessThanOrEqual(topic.att);
    }
  });

  it('has expected tier counts and returns fresh clones from createInitialSprintTopics', () => {
    const tierCounts = INITIAL_SPRINT_TOPICS.reduce<Record<string, number>>((acc, t) => {
      acc[t.tier] = (acc[t.tier] ?? 0) + 1;
      return acc;
    }, {});

    expect(tierCounts).toEqual({
      'Tier 1': 14,
      'Tier 2': 13,
      'Tier 3': 8,
      'Tier 4': 5,
    });

    const cloned = createInitialSprintTopics();
    expect(cloned).toHaveLength(40);
    expect(cloned[0]).not.toBe(INITIAL_SPRINT_TOPICS[0]);
    cloned[0]!.done = 0;
    expect(INITIAL_SPRINT_TOPICS[0]!.done).toBe(5);
  });
});

describe('74 Test Series Seed Data', () => {
  it('contains 49 Made Easy + 25 NPTEL unique entries matching exact durations and max marks', () => {
    expect(INITIAL_TEST_SERIES).toHaveLength(74);

    const ids = new Set(INITIAL_TEST_SERIES.map((t) => t.id));
    expect(ids.size).toBe(74);

    const madeEasy = INITIAL_TEST_SERIES.filter((t) => t.series === 'Made Easy');
    const nptel = INITIAL_TEST_SERIES.filter((t) => t.series === 'NPTEL');
    expect(madeEasy).toHaveLength(49);
    expect(nptel).toHaveLength(25);

    const byCategory = INITIAL_TEST_SERIES.reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] ?? 0) + 1;
      return acc;
    }, {});

    expect(byCategory).toEqual({
      'Demo Test': 1,
      'Topic-wise': 24,
      'Subject-wise': 12,
      'Full Subject': 8,
      'Mock Test': 4,
      'NPTEL Test': 14,
      'Assigned Test': 11,
    });

    const demo = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-DEMO-01');
    expect(demo).toMatchObject({ mins: 180, qs: 65, maxMarks: 100, state: 'Active' });

    const tw1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-TW-01');
    expect(tw1).toMatchObject({ mins: 45, qs: 17, maxMarks: 25, state: 'Active' });

    const sw1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-SW-01');
    expect(sw1).toMatchObject({ mins: 90, qs: 33, maxMarks: 50, state: 'Active' });

    const fs1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-FS-01');
    expect(fs1).toMatchObject({ mins: 180, qs: 65, maxMarks: 100, state: 'Active' });

    const mock1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-MOCK-01');
    expect(mock1).toMatchObject({ mins: 180, qs: 65, maxMarks: 100, state: 'Upcoming' });

    const nptelT1 = INITIAL_TEST_SERIES.find((t) => t.id === 'NPTEL-T-01');
    expect(nptelT1).toMatchObject({
      priority: 'Least Priority',
      category: 'NPTEL Test',
      mins: 180,
      qs: null,
      maxMarks: 100,
    });

    const nptelA1 = INITIAL_TEST_SERIES.find((t) => t.id === 'NPTEL-A-01');
    expect(nptelA1).toMatchObject({
      priority: 'Least Priority',
      category: 'Assigned Test',
      mins: 90,
      qs: null,
      maxMarks: 50,
    });

    for (const entry of INITIAL_TEST_SERIES) {
      expect(entry.title.includes('\u2014')).toBe(false);
      expect(entry.availability.includes('\u2014')).toBe(false);
    }

    const cloned = createInitialTestSeries();
    expect(cloned[0]).not.toBe(INITIAL_TEST_SERIES[0]);
    cloned[0]!.marks = 80;
    expect(INITIAL_TEST_SERIES[0]!.marks).toBeNull();
  });
});

describe('Historical Trajectory & Subject Weightages', () => {
  it('exposes verified 2025-2027 trajectory records and deltas', () => {
    expect(HISTORICAL_TRAJECTORY).toHaveLength(3);
    expect(HISTORICAL_TRAJECTORY[0]).toMatchObject({
      year: 2025,
      marks: 21.33,
      score: 307,
      air: '14,837',
      cutoff: 25.0,
    });
    expect(HISTORICAL_TRAJECTORY[1]).toMatchObject({
      year: 2026,
      marks: 37.33,
      score: 483,
      air: '5,459',
      totalCandidates: 95752,
      cutoff: 26.4,
    });
    expect(HISTORICAL_TRAJECTORY[2]).toMatchObject({
      year: 2027,
      marks: 65.0,
      air: 'below 1,000',
    });
    expect(TRAJECTORY_DELTAS.yoyGain).toBe(16.0);
    expect(TRAJECTORY_DELTAS.gapToTarget).toBe(27.67);
  });

  it('exposes all 11 subjects with 10-year, 5-year, and annual weightages summing to 100', () => {
    expect(SUBJECT_WEIGHTAGES).toHaveLength(11);
    const w23Sum = SUBJECT_WEIGHTAGES.reduce((s, r) => s + r.w23, 0);
    const w24Sum = SUBJECT_WEIGHTAGES.reduce((s, r) => s + r.w24, 0);
    const w25Sum = SUBJECT_WEIGHTAGES.reduce((s, r) => s + r.w25, 0);

    expect(w23Sum).toBe(100);
    expect(w24Sum).toBe(100);
    expect(w25Sum).toBe(100);
    expect(SUBJECT_WEIGHTAGES.find((s) => s.id === 'coa')).toMatchObject({
      tenYearAvg: 0.0,
      fiveYearAvg: 0.0,
    });
  });
});

describe('Blunder Book Derivation Helpers', () => {
  it('classifies error types deterministically across Formula, Silly, and Conceptual', () => {
    expect(inferBlunderErrorType('Z to Y parameter conversion formula confusion')).toBe('Formula');
    expect(inferBlunderErrorType('Minor arithmetic sign error in circuit')).toBe('Silly');
    expect(inferBlunderErrorType('Geometric multiplicity for repeated eigenvalue')).toBe('Conceptual');
    expect(inferBlunderErrorType('General review needed', 4, 1)).toBe('Silly');
    expect(inferBlunderErrorType('General review needed', 1, 4)).toBe('Conceptual');
  });

  it('maps test titles to canonical subjects and milestone mocks safely', () => {
    expect(inferTestSubject('Network Test 1', 'Topic-wise')).toBe('Networks');
    expect(inferTestSubject('Signal and Systems Test 2', 'Topic-wise')).toBe('Signals and Systems');
    expect(inferTestSubject('Analog Circuit Test 1', 'Topic-wise')).toBe('Analog Circuits');
    expect(inferTestSubject('Digital Circuits Test 1', 'Topic-wise')).toBe('Digital Electronics');
    expect(inferTestSubject('Computer Organisation', 'Subject-wise')).toBe(
      'Computer Organisation and Architecture',
    );
    expect(inferTestSubject('MT-01', 'Mock Test')).toBe('Milestone Mocks');
  });

  it('derives collision-free blunder entries in order [custom, topics, tests, mocks]', () => {
    const topics = createInitialSprintTopics();
    const tests = createInitialTestSeries();
    tests[1]!.action = 'Missed dependent source polarity';
    tests[1]!.silly = 3;

    const mocks: MockLogEntry[] = [
      {
        id: 'mock-1',
        label: 'MT-01',
        date: '2026-11-25',
        score: 74.5,
        maxScore: 100,
        minutes: 180,
        sillyMistakes: 2,
        conceptMistakes: 4,
        action: 'Log formula sheet for Z-transform ROC',
      },
    ];

    const custom: BlunderEntry[] = [
      {
        id: 'custom-100',
        source: 'custom',
        sourceId: 'custom-100',
        subject: 'Analog Circuits',
        errorType: 'Formula',
        title: 'Op-Amp Slew Rate',
        note: 'Forgot 2*pi*f*Vp condition',
        resolved: false,
        canDelete: true,
        createdAt: '2026-11-24T10:00:00Z',
      },
    ];

    const entries = getDerivedBlunderEntries(topics, tests, mocks, custom, ['topic-1', 'mock-mock-1']);

    // 1 custom + 11 topics + 1 test + 1 mock = 14
    expect(entries).toHaveLength(14);
    expect(entries[0]?.id).toBe('custom-100');
    expect(entries[0]?.canDelete).toBe(true);
    expect(entries[1]?.id).toBe('topic-1');
    expect(entries[1]?.resolved).toBe(true);
    expect(entries[1]?.canDelete).toBe(false);
    expect(entries[12]?.id).toBe('test-ME-TW-01');
    expect(entries[12]?.subject).toBe('Networks');
    expect(entries[13]?.id).toBe('mock-mock-1');
    expect(entries[13]?.resolved).toBe(true);
    expect(entries[13]?.errorType).toBe('Formula');
  });
});
