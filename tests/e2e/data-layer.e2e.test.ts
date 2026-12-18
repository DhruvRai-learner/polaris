import {restoreWorkbook} from '../fixtures/workbook';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  BlunderEntry,
  BlunderErrorType,
  ExamTrajectoryRecord,
  PolarisExportData,
  SprintStatus,
  SprintTier,
  SprintTopic,
  SubjectWeightageRecord,
  TestSeriesCategory,
  TestSeriesEntry,
  TestSeriesProvider,
  TestSeriesStatus,
} from '@/domain/types';
import {
  HISTORICAL_TRAJECTORY,
  INITIAL_SPRINT_TOPICS,
  INITIAL_TEST_SERIES,
  SUBJECT_WEIGHTAGES,
  TRAJECTORY_DELTAS,
} from '@/domain/gate-tracker-data';
import { storageAdapter } from '@/data/storage/storage-adapter';
import {
  STORAGE_KEY,
  coldStartReload,
  resetE2EState,
  seedLegacyV1Storage,
} from './helpers/e2e-harness';

function assertRejectsOrPreserves(
  action: () => void,
  verifyInvariant: () => void,
): void {
  try {
    action();
  } catch {
    // Throwing on invalid input is acceptable
  }
  verifyInvariant();
}

function findSubjectWeightage(
  records: readonly SubjectWeightageRecord[],
  id: string,
  pattern: RegExp,
): SubjectWeightageRecord | undefined {
  return records.find(
    (item) => item.id.toLowerCase() === id || pattern.test(item.subject),
  );
}

describe('Data Layer E2E — Tiers 1 & 2 (Features #1–#5)', () => {
  beforeEach(() => {
    resetE2EState();
    restoreWorkbook();
  });

  // =========================================================================
  // Feature #1: Sprint, Test Series, Blunder, Trajectory & Weightage Types
  // =========================================================================
  describe('Feature #1: Domain Types & Backup Contracts', () => {
    // Tier 1
    it('T1.1: SprintTopic seed items conform to all required contract fields and unions', () => {
      const validTiers: SprintTier[] = ['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4'];
      const validStatuses: SprintStatus[] = [
        'Not Started',
        'In Progress',
        'Mastered',
      ];
      const validFormulas = ['Pending', 'In Progress', 'Updated'] as const;

      for (const topic of INITIAL_SPRINT_TOPICS) {
        const typed: SprintTopic = topic;
        expect(typeof typed.day).toBe('number');
        expect(validTiers).toContain(typed.tier);
        expect(typeof typed.subject).toBe('string');
        expect(typeof typed.topic).toBe('string');
        expect(typeof typed.pp).toBe('boolean');
        expect(typeof typed.done).toBe('number');
        expect(typeof typed.total).toBe('number');
        expect(typeof typed.att).toBe('number');
        expect(typeof typed.cor).toBe('number');
        expect(typeof typed.r1).toBe('boolean');
        expect(typeof typed.r2).toBe('boolean');
        expect(typeof typed.r3).toBe('boolean');
        expect(validFormulas).toContain(typed.formula);
        expect(validStatuses).toContain(typed.status);
        expect(typeof typed.note).toBe('string');
      }
    });

    it('T1.2: TestSeriesEntry seed items conform to all required contract fields and unions', () => {
      const validProviders: TestSeriesProvider[] = ['Made Easy', 'NPTEL'];
      const validCategories: TestSeriesCategory[] = [
        'Demo Test',
        'Topic-wise',
        'Subject-wise',
        'Full Subject',
        'Mock Test',
        'NPTEL Test',
        'Assigned Test',
      ];
      const validStatuses: TestSeriesStatus[] = [
        'Not Started',
        'In Progress',
        'Completed',
      ];

      for (const entry of INITIAL_TEST_SERIES) {
        const typed: TestSeriesEntry = entry;
        expect(typeof typed.id).toBe('string');
        expect(typeof typed.title).toBe('string');
        expect(validProviders).toContain(typed.series);
        expect(['Primary', 'Least Priority']).toContain(typed.priority);
        expect(validCategories).toContain(typed.category);
        expect(typeof typed.mins).toBe('number');
        expect(typed.qs === null || typeof typed.qs === 'number').toBe(true);
        expect(typeof typed.maxMarks).toBe('number');
        expect(typeof typed.availability).toBe('string');
        expect(['Active', 'Upcoming']).toContain(typed.state);
        expect(validStatuses).toContain(typed.status);
        expect(typeof typed.date).toBe('string');
        expect(typed.marks === null || typeof typed.marks === 'number').toBe(
          true,
        );
        expect(
          typed.timeTaken === null || typeof typed.timeTaken === 'number',
        ).toBe(true);
        expect(typeof typed.silly).toBe('number');
        expect(typeof typed.conceptual).toBe('number');
        expect(typeof typed.action).toBe('string');
      }
    });

    it('T1.3: ExamTrajectoryRecord and SubjectWeightageRecord seeds conform to contracts', () => {
      for (const record of HISTORICAL_TRAJECTORY) {
        const typed: ExamTrajectoryRecord = record;
        expect(typeof typed.year).toBe('number');
        expect(typeof typed.label).toBe('string');
        expect(typeof typed.marks).toBe('number');
        expect(typeof typed.maxMarks).toBe('number');
        expect(typed.score === null || typeof typed.score === 'number').toBe(
          true,
        );
        expect(typeof typed.air).toBe('string');
        expect(
          typed.totalCandidates === null ||
            typeof typed.totalCandidates === 'number',
        ).toBe(true);
        expect(typed.cutoff === null || typeof typed.cutoff === 'number').toBe(
          true,
        );
      }

      for (const weightage of SUBJECT_WEIGHTAGES) {
        const typed: SubjectWeightageRecord = weightage;
        expect(typeof typed.id).toBe('string');
        expect(typeof typed.subject).toBe('string');
        expect(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4']).toContain(typed.tier);
        expect(typeof typed.tenYearAvg).toBe('number');
        expect(typeof typed.fiveYearAvg).toBe('number');
        expect(typeof typed.w23).toBe('number');
        expect(typeof typed.w24).toBe('number');
        expect(typeof typed.w25).toBe('number');
      }
    });

    it('T1.4: PolarisExportData maintains backward compatibility with legacy v1 backups lacking new optional fields', () => {
      const legacyExport: PolarisExportData = {
        schemaVersion: 1,
        exportedAt: '2026-11-20T00:00:00.000Z',
        profile: storageAdapter.getProfile(),
        targets: {
          'gate-ece': storageAdapter.getTarget('gate-ece')!,
        },
        topicProgress: storageAdapter.getAllProgress(),
        mocks: storageAdapter.getMocks(),
        runs: [],
        attempts: [],
        events: [],
      };

      const result = storageAdapter.importUserData(JSON.stringify(legacyExport));
      expect(result.success).toBe(true);
      expect(storageAdapter.getSprintTopics()).toHaveLength(40);
      expect(storageAdapter.getTestSeries()).toHaveLength(74);
    });

    it('T1.5: PolarisExportData export includes optional sprintTopics, testSeries, customBlunders, and resolvedBlunderIds', () => {
      storageAdapter.updateSprintTopic(2, { done: 3, status: 'In Progress' });
      storageAdapter.updateTestSeriesEntry('ME-TW-01', {
        status: 'Completed',
        marks: 20,
      });
      const custom = storageAdapter.addBlunder({
        subject: 'Networks',
        errorType: 'Formula',
        title: 'Exported formula check',
        note: 'Remember ABCD parameters sign',
      });
      storageAdapter.toggleBlunderResolved(custom.id);

      const exported: PolarisExportData = storageAdapter.exportUserData();
      expect(exported.sprintTopics).toHaveLength(40);
      expect(exported.testSeries).toHaveLength(74);
      expect(exported.customBlunders?.some((b) => b.id === custom.id)).toBe(
        true,
      );
      expect(exported.resolvedBlunderIds).toContain(custom.id);
    });

    it('T1.6: BlunderEntry contract shape is satisfied by derived and custom entries', () => {
      const custom: BlunderEntry = storageAdapter.addBlunder({
        subject: 'Analog Circuits',
        errorType: 'Silly',
        title: 'Sign inversion in inverting op-amp',
        note: 'Check feedback node polarity before gain ratio',
      });
      const validErrorTypes: BlunderErrorType[] = [
        'Conceptual',
        'Silly',
        'Formula',
      ];
      const all = storageAdapter.getBlunders();
      expect(all.length).toBeGreaterThanOrEqual(1);
      for (const entry of all) {
        expect(typeof entry.id).toBe('string');
        expect(['topic', 'test', 'mock', 'custom']).toContain(entry.source);
        expect(typeof entry.sourceId).toBe('string');
        expect(typeof entry.subject).toBe('string');
        expect(validErrorTypes).toContain(entry.errorType);
        expect(typeof entry.title).toBe('string');
        expect(typeof entry.note).toBe('string');
        expect(typeof entry.resolved).toBe('boolean');
        expect(typeof entry.canDelete).toBe('boolean');
        expect(typeof entry.createdAt).toBe('string');
      }
      expect(custom.source).toBe('custom');
      expect(custom.canDelete).toBe(true);
    });

    // Tier 2
    it('T2.1: Rejects backup import with unsupported schemaVersion', () => {
      const exported = storageAdapter.exportUserData();
      const badPayload = { ...exported, schemaVersion: 99 };
      const res = storageAdapter.importUserData(JSON.stringify(badPayload));
      expect(res.success).toBe(false);
    });

    it('T2.2: Rejects backup import containing an invalid BlunderErrorType', () => {
      const exported = storageAdapter.exportUserData();
      const badPayload = {
        ...exported,
        customBlunders: [
          {
            id: 'custom-bad',
            source: 'custom',
            sourceId: 'custom-bad',
            subject: 'Networks',
            errorType: 'Time Pressure',
            title: 'Invalid error type',
            note: 'Should fail Zod validation',
            resolved: false,
            canDelete: true,
            createdAt: '2026-11-24T00:00:00.000Z',
          },
        ],
      };
      const res = storageAdapter.importUserData(JSON.stringify(badPayload));
      expect(res.success).toBe(false);
    });

    it('T2.3: Rejects backup import containing an invalid SprintTier in sprintTopics', () => {
      const exported = storageAdapter.exportUserData();
      const firstTopic = INITIAL_SPRINT_TOPICS[0];
      expect(firstTopic).toBeDefined();
      if (!firstTopic) return;
      const badPayload = {
        ...exported,
        sprintTopics: [{ ...firstTopic, tier: 'Tier 99' }],
      };
      const res = storageAdapter.importUserData(JSON.stringify(badPayload));
      expect(res.success).toBe(false);
    });

    it('T2.4: Rejects backup import containing an invalid TestSeriesCategory in testSeries', () => {
      const exported = storageAdapter.exportUserData();
      const firstTest = INITIAL_TEST_SERIES[0];
      expect(firstTest).toBeDefined();
      if (!firstTest) return;
      const badPayload = {
        ...exported,
        testSeries: [{ ...firstTest, category: 'Unknown Category' }],
      };
      const res = storageAdapter.importUserData(JSON.stringify(badPayload));
      expect(res.success).toBe(false);
    });

    it('T2.5: Rejects oversized backup import (> 5MB) without mutating current sprint or test series state', () => {
      storageAdapter.updateSprintTopic(2, { note: 'Keep intact' });
      const oversized = ' '.repeat(5 * 1024 * 1024 + 10);
      const res = storageAdapter.importUserData(oversized);
      expect(res.success).toBe(false);
      const day2 = storageAdapter.getSprintTopics().find((t) => t.day === 2);
      expect(day2?.note).toBe('Keep intact');
    });
  });

  // =========================================================================
  // Feature #2: 40-Day Sprint Seeds (Days 1–40)
  // =========================================================================
  describe('Feature #2: 40-Day Sprint Seeds', () => {
    // Tier 1
    it('T1.1: Seeds exactly 40 sprint topics covering contiguous Days 1 through 40', () => {
      expect(INITIAL_SPRINT_TOPICS).toHaveLength(40);
      const days = INITIAL_SPRINT_TOPICS.map((t) => t.day).sort(
        (a, b) => a - b,
      );
      expect(days).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    });

    it('T1.2: Distributes the 40 sprint topics accurately across Tiers 1–4', () => {
      const byTier = (tier: SprintTier) =>
        INITIAL_SPRINT_TOPICS.filter((t) => t.tier === tier);
      expect(byTier('Tier 1')).toHaveLength(14);
      expect(byTier('Tier 2')).toHaveLength(13);
      expect(byTier('Tier 3')).toHaveLength(8);
      expect(byTier('Tier 4')).toHaveLength(5);
    });

    it('T1.3: Sums total lectures to 348 and done lectures to 69 across all 40 topics', () => {
      const totalSum = INITIAL_SPRINT_TOPICS.reduce(
        (acc, t) => acc + t.total,
        0,
      );
      const doneSum = INITIAL_SPRINT_TOPICS.reduce((acc, t) => acc + t.done, 0);
      expect(totalSum).toBe(348);
      expect(doneSum).toBe(69);
    });

    it('T1.4: Includes Day 24 Random Processes & Power Spectral Density under Communications', () => {
      const day24 = INITIAL_SPRINT_TOPICS.find((t) => t.day === 24);
      expect(day24).toBeDefined();
      if (!day24) return;
      expect(day24.tier).toBe('Tier 2');
      expect(day24.subject).toBe('Communications');
      expect(day24.topic).toBe('Random Processes & Power Spectral Density');
      expect(day24.total).toBe(10);
      expect(day24.done).toBe(0);
    });

    it('T1.5: Seeds 11 non-empty blunder notes on Days 1, 3, 4, 7, 8, 11, 12, 15, 16, 39, 40', () => {
      const notedDays = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.note.trim().length > 0,
      )
        .map((t) => t.day)
        .sort((a, b) => a - b);
      expect(notedDays).toHaveLength(11);
      expect(notedDays).toEqual([1, 3, 4, 7, 8, 11, 12, 15, 16, 39, 40]);
    });

    it('T1.6: Seeds exact baseline formula sheet and topic mastery status distributions', () => {
      const formulaUpdated = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.formula === 'Updated',
      );
      const formulaInProgress = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.formula === 'In Progress',
      );
      const formulaPending = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.formula === 'Pending',
      );
      expect(formulaUpdated).toHaveLength(6);
      expect(formulaInProgress).toHaveLength(2);
      expect(formulaPending).toHaveLength(32);

      const mastered = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.status === 'Mastered',
      );
      const inProgress = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.status === 'In Progress',
      );
      const notStarted = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.status === 'Not Started',
      );
      expect(mastered).toHaveLength(7);
      expect(inProgress).toHaveLength(1);
      expect(notStarted).toHaveLength(32);
    });

    // Tier 2
    it('T2.1: Every seeded topic obeys 0 <= done <= total and 0 <= cor <= att', () => {
      for (const t of INITIAL_SPRINT_TOPICS) {
        expect(t.total).toBeGreaterThan(0);
        expect(t.done).toBeGreaterThanOrEqual(0);
        expect(t.done).toBeLessThanOrEqual(t.total);
        expect(t.att).toBeGreaterThanOrEqual(0);
        expect(t.cor).toBeGreaterThanOrEqual(0);
        expect(t.cor).toBeLessThanOrEqual(t.att);
      }
    });

    it('T2.2: Topics with zero attempted PYQs have zero correct PYQs (no >100% accuracy)', () => {
      const unattempted = INITIAL_SPRINT_TOPICS.filter((t) => t.att === 0);
      expect(unattempted.length).toBeGreaterThan(0);
      for (const t of unattempted) {
        expect(t.cor).toBe(0);
      }
    });

    it('T2.3: All seeded day numbers are unique and topic/subject strings are non-empty', () => {
      const uniqueDays = new Set(INITIAL_SPRINT_TOPICS.map((t) => t.day));
      expect(uniqueDays.size).toBe(40);
      for (const t of INITIAL_SPRINT_TOPICS) {
        expect(t.subject.trim().length).toBeGreaterThan(0);
        expect(t.topic.trim().length).toBeGreaterThan(0);
      }
    });

    it('T2.4: COA occupies Days 39 and 40 under Tier 4 with 6 lectures each', () => {
      const coaTopics = INITIAL_SPRINT_TOPICS.filter((t) =>
        /Computer Organisation/i.test(t.subject),
      );
      expect(coaTopics).toHaveLength(2);
      expect(coaTopics.map((t) => t.day).sort((a, b) => a - b)).toEqual([
        39, 40,
      ]);
      for (const t of coaTopics) {
        expect(t.tier).toBe('Tier 4');
        expect(t.total).toBe(6);
        expect(t.done).toBe(0);
      }
    });

    it('T2.5: Every Mastered seeded topic has done === total, pp === true, r1 === true, and att > 0', () => {
      const mastered = INITIAL_SPRINT_TOPICS.filter(
        (t) => t.status === 'Mastered',
      );
      expect(mastered).toHaveLength(7);
      for (const t of mastered) {
        expect(t.done).toBe(t.total);
        expect(t.pp).toBe(true);
        expect(t.r1).toBe(true);
        expect(t.att).toBeGreaterThan(0);
      }
    });
  });

  // =========================================================================
  // Feature #3: 74 Test Series Seeds (49 Made Easy + 25 NPTEL)
  // =========================================================================
  describe('Feature #3: 74 Test Series Seeds', () => {
    // Tier 1
    it('T1.1: Seeds exactly 74 test series entries (49 Made Easy Primary + 25 NPTEL Least Priority)', () => {
      expect(INITIAL_TEST_SERIES).toHaveLength(74);
      const madeEasy = INITIAL_TEST_SERIES.filter(
        (t) => t.series === 'Made Easy',
      );
      const nptel = INITIAL_TEST_SERIES.filter((t) => t.series === 'NPTEL');
      expect(madeEasy).toHaveLength(49);
      expect(nptel).toHaveLength(25);
      for (const t of madeEasy) {
        expect(t.priority).toBe('Primary');
      }
      for (const t of nptel) {
        expect(t.priority).toBe('Least Priority');
      }
    });

    it('T1.2: Made Easy category counts match 1 Demo, 24 Topic-wise, 12 Subject-wise, 8 Full Subject, 4 Mock Test', () => {
      const me = INITIAL_TEST_SERIES.filter((t) => t.series === 'Made Easy');
      const countByCat = (cat: TestSeriesCategory) =>
        me.filter((t) => t.category === cat).length;

      expect(countByCat('Demo Test')).toBe(1);
      expect(countByCat('Topic-wise')).toBe(24);
      expect(countByCat('Subject-wise')).toBe(12);
      expect(countByCat('Full Subject')).toBe(8);
      expect(countByCat('Mock Test')).toBe(4);
    });

    it('T1.3: NPTEL category counts match 14 NPTEL Test and 11 Assigned Test', () => {
      const nptel = INITIAL_TEST_SERIES.filter((t) => t.series === 'NPTEL');
      expect(nptel.filter((t) => t.category === 'NPTEL Test')).toHaveLength(
        14,
      );
      expect(nptel.filter((t) => t.category === 'Assigned Test')).toHaveLength(
        11,
      );
    });

    it('T1.4: Every test category carries its exact contracted duration (mins) and maxMarks', () => {
      const expectedSpecs: Record<
        TestSeriesCategory,
        { mins: number; maxMarks: number }
      > = {
        'Demo Test': { mins: 180, maxMarks: 100 },
        'Topic-wise': { mins: 45, maxMarks: 25 },
        'Subject-wise': { mins: 90, maxMarks: 50 },
        'Full Subject': { mins: 180, maxMarks: 100 },
        'Mock Test': { mins: 180, maxMarks: 100 },
        'NPTEL Test': { mins: 180, maxMarks: 100 },
        'Assigned Test': { mins: 90, maxMarks: 50 },
      };

      for (const entry of INITIAL_TEST_SERIES) {
        const spec = expectedSpecs[entry.category];
        expect(entry.mins).toBe(spec.mins);
        expect(entry.maxMarks).toBe(spec.maxMarks);
      }
    });

    it('T1.5: Made Easy active vs upcoming states match specification (ME-MOCK-01..04 Upcoming, rest Active)', () => {
      const me = INITIAL_TEST_SERIES.filter((t) => t.series === 'Made Easy');
      const upcoming = me.filter((t) => t.state === 'Upcoming');
      const active = me.filter((t) => t.state === 'Active');
      expect(upcoming.map((t) => t.id).sort()).toEqual([
        'ME-MOCK-01',
        'ME-MOCK-02',
        'ME-MOCK-03',
        'ME-MOCK-04',
      ]);
      expect(active).toHaveLength(45);
    });

    it('T1.6: All 74 Test Series IDs are unique and distinct from MT-01..MT-10 in storageAdapter.getMocks()', () => {
      const seriesIds = new Set(INITIAL_TEST_SERIES.map((t) => t.id));
      expect(seriesIds.size).toBe(74);
      const mocks = storageAdapter.getMocks();
      expect(mocks.length).toBeGreaterThanOrEqual(10);
      for (const mock of mocks) {
        expect(seriesIds.has(mock.id)).toBe(false);
        expect(seriesIds.has(mock.label)).toBe(false);
      }
    });

    // Tier 2
    it('T2.1: All 74 seeded tests start unlogged (Not Started, marks null, timeTaken null, 0 errors, empty action)', () => {
      for (const entry of INITIAL_TEST_SERIES) {
        expect(entry.status).toBe('Not Started');
        expect(entry.date).toBe('');
        expect(entry.marks).toBeNull();
        expect(entry.timeTaken).toBeNull();
        expect(entry.silly).toBe(0);
        expect(entry.conceptual).toBe(0);
        expect(entry.action).toBe('');
      }
    });

    it('T2.2: All 74 entries have positive mins and maxMarks and non-empty id/title', () => {
      for (const entry of INITIAL_TEST_SERIES) {
        expect(entry.id.trim().length).toBeGreaterThan(0);
        expect(entry.title.trim().length).toBeGreaterThan(0);
        expect(entry.mins).toBeGreaterThan(0);
        expect(entry.maxMarks).toBeGreaterThan(0);
      }
    });

    it('T2.3: Zero-padded sequence IDs across all Made Easy and NPTEL ranges exist without gaps', () => {
      const ids = new Set(INITIAL_TEST_SERIES.map((t) => t.id));
      expect(ids.has('ME-DEMO-01')).toBe(true);
      for (let i = 1; i <= 24; i++) {
        expect(ids.has(`ME-TW-${String(i).padStart(2, '0')}`)).toBe(true);
      }
      for (let i = 1; i <= 12; i++) {
        expect(ids.has(`ME-SW-${String(i).padStart(2, '0')}`)).toBe(true);
      }
      for (let i = 1; i <= 8; i++) {
        expect(ids.has(`ME-FS-${String(i).padStart(2, '0')}`)).toBe(true);
      }
      for (let i = 1; i <= 4; i++) {
        expect(ids.has(`ME-MOCK-${String(i).padStart(2, '0')}`)).toBe(true);
      }
      for (let i = 1; i <= 14; i++) {
        expect(ids.has(`NPTEL-T-${String(i).padStart(2, '0')}`)).toBe(true);
      }
      for (let i = 1; i <= 11; i++) {
        expect(ids.has(`NPTEL-A-${String(i).padStart(2, '0')}`)).toBe(true);
      }
    });

    it('T2.4: Made Easy entries specify exact question counts while NPTEL handles nullable qs safely', () => {
      const meDemo = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-DEMO-01');
      const meTw1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-TW-01');
      const meSw1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-SW-01');
      const meFs1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-FS-01');
      const meMock1 = INITIAL_TEST_SERIES.find((t) => t.id === 'ME-MOCK-01');
      expect(meDemo?.qs).toBe(65);
      expect(meTw1?.qs).toBe(17);
      expect(meSw1?.qs).toBe(33);
      expect(meFs1?.qs).toBe(65);
      expect(meMock1?.qs).toBe(65);

      const nptel = INITIAL_TEST_SERIES.filter((t) => t.series === 'NPTEL');
      for (const entry of nptel) {
        expect(entry.qs === null || entry.qs > 0).toBe(true);
      }
    });

    it('T2.5: No seeded test series entry contains negative mistake counts or out-of-bounds marks', () => {
      for (const entry of INITIAL_TEST_SERIES) {
        expect(entry.silly).toBeGreaterThanOrEqual(0);
        expect(entry.conceptual).toBeGreaterThanOrEqual(0);
        if (entry.marks !== null) {
          expect(entry.marks).toBeLessThanOrEqual(entry.maxMarks);
          expect(entry.marks).toBeGreaterThanOrEqual(-33);
        }
      }
    });
  });

  // =========================================================================
  // Feature #4: Historical Trajectory (2025–2027) & 11-Subject Weightages
  // =========================================================================
  describe('Feature #4: Historical Trajectory & 11-Subject Weightages', () => {
    // Tier 1
    it('T1.1: HISTORICAL_TRAJECTORY contains 3 records spanning 2025, 2026, and 2027', () => {
      expect(HISTORICAL_TRAJECTORY).toHaveLength(3);
      expect(HISTORICAL_TRAJECTORY.map((r) => r.year)).toEqual([
        2025, 2026, 2027,
      ]);
    });

    it('T1.2: GATE 2025 EC record reflects verified marks 21.33/100, score 307, AIR 14,837, cutoff 25.0', () => {
      const rec2025 = HISTORICAL_TRAJECTORY.find((r) => r.year === 2025);
      expect(rec2025).toBeDefined();
      if (!rec2025) return;
      expect(rec2025.marks).toBeCloseTo(21.33, 2);
      expect(rec2025.maxMarks).toBe(100);
      expect(rec2025.score).toBe(307);
      expect(rec2025.air.replace(/,/g, '')).toContain('14837');
      expect(rec2025.cutoff).toBeCloseTo(25.0, 1);
    });

    it('T1.3: GATE 2026 EC record reflects verified marks 37.33/100, score 483, AIR 5,459 / 95,752, cutoff 26.4', () => {
      const rec2026 = HISTORICAL_TRAJECTORY.find((r) => r.year === 2026);
      expect(rec2026).toBeDefined();
      if (!rec2026) return;
      expect(rec2026.marks).toBeCloseTo(37.33, 2);
      expect(rec2026.maxMarks).toBe(100);
      expect(rec2026.score).toBe(483);
      expect(rec2026.air.replace(/,/g, '')).toContain('5459');
      expect(rec2026.totalCandidates).toBe(95752);
      expect(rec2026.cutoff).toBeCloseTo(26.4, 1);
    });

    it('T1.4: GATE 2027 Target record specifies >= 65 marks out of 100 and AIR < 1000', () => {
      const rec2027 = HISTORICAL_TRAJECTORY.find((r) => r.year === 2027);
      expect(rec2027).toBeDefined();
      if (!rec2027) return;
      expect(rec2027.marks).toBeGreaterThanOrEqual(65);
      expect(rec2027.maxMarks).toBe(100);
      expect(rec2027.air.replace(/,/g, '')).toMatch(/<\s*1000|below\s*1000/i);
    });

    it('T1.5: TRAJECTORY_DELTAS captures exact +16.00 YoY gain and +27.67 gap to target', () => {
      expect(TRAJECTORY_DELTAS.yoyGain).toBeCloseTo(16.0, 2);
      expect(TRAJECTORY_DELTAS.gapToTarget).toBeCloseTo(27.67, 2);
    });

    it('T1.6: SUBJECT_WEIGHTAGES seeds all 11 subjects with exact authoritative 10-yr and 5-yr averages', () => {
      expect(SUBJECT_WEIGHTAGES).toHaveLength(11);
      const expected: Array<{
        id: string;
        pattern: RegExp;
        ten: number;
        five: number;
      }> = [
        { id: 'ga', pattern: /General Aptitude|^GA$/i, ten: 15.0, five: 15.0 },
        {
          id: 'math',
          pattern: /Engineering Mathematics|^Math$/i,
          ten: 13.2,
          five: 12.8,
        },
        { id: 'sig', pattern: /Signals/i, ten: 10.9, five: 11.2 },
        { id: 'edc', pattern: /Electronic Devices|^EDC$/i, ten: 10.1, five: 9.0 },
        { id: 'ana', pattern: /Analog/i, ten: 9.9, five: 11.4 },
        { id: 'dig', pattern: /Digital/i, ten: 9.3, five: 8.6 },
        { id: 'comm', pattern: /Comm/i, ten: 8.8, five: 9.2 },
        { id: 'ctrl', pattern: /Control/i, ten: 8.2, five: 8.4 },
        { id: 'emt', pattern: /Electromagnetics|^EMT$/i, ten: 7.4, five: 6.8 },
        { id: 'net', pattern: /Network/i, ten: 7.3, five: 7.6 },
        {
          id: 'coa',
          pattern: /Computer Organisation|^COA$/i,
          ten: 0.0,
          five: 0.0,
        },
      ];

      for (const spec of expected) {
        const found = findSubjectWeightage(
          SUBJECT_WEIGHTAGES,
          spec.id,
          spec.pattern,
        );
        expect(found).toBeDefined();
        if (!found) return;
        expect(found.tenYearAvg).toBeCloseTo(spec.ten, 1);
        expect(found.fiveYearAvg).toBeCloseTo(spec.five, 1);
      }
    });

    // Tier 2
    it('T2.1: Trajectory arithmetic holds across 2025->2026 YoY gain and 2026->2027 target gap', () => {
      const rec2025 = HISTORICAL_TRAJECTORY.find((r) => r.year === 2025);
      const rec2026 = HISTORICAL_TRAJECTORY.find((r) => r.year === 2026);
      const rec2027 = HISTORICAL_TRAJECTORY.find((r) => r.year === 2027);
      expect(rec2025 && rec2026 && rec2027).toBeTruthy();
      if (!rec2025 || !rec2026 || !rec2027) return;

      expect(rec2026.marks - rec2025.marks).toBeCloseTo(
        TRAJECTORY_DELTAS.yoyGain,
        2,
      );
      expect(rec2027.marks - rec2026.marks).toBeCloseTo(
        TRAJECTORY_DELTAS.gapToTarget,
        2,
      );
    });

    it('T2.2: Subject 10-year and 5-year averages sum to the GATE 100-mark scale', () => {
      const tenYrSum = SUBJECT_WEIGHTAGES.reduce(
        (sum, s) => sum + s.tenYearAvg,
        0,
      );
      const fiveYrSum = SUBJECT_WEIGHTAGES.reduce(
        (sum, s) => sum + s.fiveYearAvg,
        0,
      );
      expect(tenYrSum).toBeCloseTo(100.1, 1);
      expect(fiveYrSum).toBeCloseTo(100.0, 1);
    });

    it('T2.3: COA 0.0M weightage and 0-lecture division boundary avoid NaN or Infinity', () => {
      const coa = findSubjectWeightage(
        SUBJECT_WEIGHTAGES,
        'coa',
        /Computer Organisation|^COA$/i,
      );
      expect(coa).toBeDefined();
      if (!coa) return;
      expect(coa.tenYearAvg).toBe(0);
      expect(coa.fiveYearAvg).toBe(0);

      const safePct = (done: number, total: number) =>
        total > 0 ? Math.round((done / total) * 100) : 0;
      expect(safePct(0, coa.tenYearAvg)).toBe(0);
      expect(Number.isFinite(safePct(0, coa.fiveYearAvg))).toBe(true);
    });

    it('T2.4: 5-yr minus 10-yr weightage shifts capture Analog (+1.5M), EDC (-1.1M), and GA (0.0M)', () => {
      const analog = findSubjectWeightage(
        SUBJECT_WEIGHTAGES,
        'ana',
        /Analog/i,
      );
      const edc = findSubjectWeightage(
        SUBJECT_WEIGHTAGES,
        'edc',
        /Electronic Devices|^EDC$/i,
      );
      const ga = findSubjectWeightage(
        SUBJECT_WEIGHTAGES,
        'ga',
        /General Aptitude|^GA$/i,
      );
      expect(analog && edc && ga).toBeTruthy();
      if (!analog || !edc || !ga) return;

      expect(analog.fiveYearAvg - analog.tenYearAvg).toBeCloseTo(1.5, 1);
      expect(edc.fiveYearAvg - edc.tenYearAvg).toBeCloseTo(-1.1, 1);
      expect(ga.fiveYearAvg - ga.tenYearAvg).toBeCloseTo(0.0, 1);
    });

    it('T2.5: All 11 SubjectWeightageRecord entries have unique IDs, valid Tiers, and non-negative yearly marks', () => {
      const ids = new Set(SUBJECT_WEIGHTAGES.map((s) => s.id));
      expect(ids.size).toBe(11);
      for (const s of SUBJECT_WEIGHTAGES) {
        expect(['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4']).toContain(s.tier);
        expect(s.tenYearAvg).toBeGreaterThanOrEqual(0);
        expect(s.fiveYearAvg).toBeGreaterThanOrEqual(0);
        expect(s.w23).toBeGreaterThanOrEqual(0);
        expect(s.w24).toBeGreaterThanOrEqual(0);
        expect(s.w25).toBeGreaterThanOrEqual(0);
      }
    });
  });

  // =========================================================================
  // Feature #5: StorageAdapter Persistence, Migration & CRUD
  // =========================================================================
  describe('Feature #5: StorageAdapter Persistence, Migration & CRUD', () => {
    // Tier 1
    it('T1.1: getSprintTopics returns 40 topics and updateSprintTopic persists edits across coldStartReload', async () => {
      expect(storageAdapter.getSprintTopics()).toHaveLength(40);
      storageAdapter.updateSprintTopic(2, {
        pp: true,
        done: 5,
        att: 20,
        cor: 17,
        r1: true,
        formula: 'Updated',
        status: 'Mastered',
        note: 'Watch out for syllogism edge cases',
      });

      const reloaded = await coldStartReload();
      const day2 = reloaded.storageAdapter
        .getSprintTopics()
        .find((t) => t.day === 2);
      expect(day2).toBeDefined();
      if (!day2) return;
      expect(day2.pp).toBe(true);
      expect(day2.done).toBe(5);
      expect(day2.att).toBe(20);
      expect(day2.cor).toBe(17);
      expect(day2.r1).toBe(true);
      expect(day2.formula).toBe('Updated');
      expect(day2.status).toBe('Mastered');
      expect(day2.note).toBe('Watch out for syllogism edge cases');
    });

    it('T1.2: getTestSeries returns 74 entries and updateTestSeriesEntry persists logged scores across coldStartReload', async () => {
      expect(storageAdapter.getTestSeries()).toHaveLength(74);
      storageAdapter.updateTestSeriesEntry('ME-TW-01', {
        status: 'Completed',
        date: '2026-11-24',
        marks: 21.5,
        timeTaken: 40,
        silly: 1,
        conceptual: 2,
        action: 'Revise nodal analysis supernode corner cases',
      });

      const reloaded = await coldStartReload();
      const meTw1 = reloaded.storageAdapter
        .getTestSeries()
        .find((t) => t.id === 'ME-TW-01');
      expect(meTw1).toBeDefined();
      if (!meTw1) return;
      expect(meTw1.status).toBe('Completed');
      expect(meTw1.date).toBe('2026-11-24');
      expect(meTw1.marks).toBe(21.5);
      expect(meTw1.timeTaken).toBe(40);
      expect(meTw1.silly).toBe(1);
      expect(meTw1.conceptual).toBe(2);
      expect(meTw1.action).toBe('Revise nodal analysis supernode corner cases');
    });

    it('T1.3: getBlunders aggregates topic notes, test series actions, and mock actions with canDelete=false', () => {
      storageAdapter.updateTestSeriesEntry('ME-DEMO-01', {
        status: 'Completed',
        marks: 62,
        action: 'Check negative marking on NAT vs MCQ',
      });

      const blunders = storageAdapter.getBlunders();
      const topicBlunders = blunders.filter((b) => b.source === 'topic');
      const testBlunders = blunders.filter((b) => b.source === 'test');
      const mockBlunders = blunders.filter((b) => b.source === 'mock');

      expect(topicBlunders.length).toBeGreaterThanOrEqual(11);
      expect(
        testBlunders.some(
          (b) =>
            b.sourceId === 'ME-DEMO-01' &&
            b.note.includes('Check negative marking'),
        ),
      ).toBe(true);
      expect(mockBlunders.length).toBeGreaterThanOrEqual(10);

      for (const derived of [...topicBlunders, ...testBlunders, ...mockBlunders]) {
        expect(derived.canDelete).toBe(false);
      }
    });

    it('T1.4: addBlunder creates a custom blunder with canDelete=true and persists across coldStartReload', async () => {
      const created = storageAdapter.addBlunder({
        subject: 'Signals and Systems',
        errorType: 'Formula',
        title: 'Parseval theorem factor of 1/2pi',
        note: 'Verify angular frequency vs Hz scaling before squaring',
      });

      expect(created.source).toBe('custom');
      expect(created.canDelete).toBe(true);
      expect(created.resolved).toBe(false);

      const reloaded = await coldStartReload();
      const found = reloaded.storageAdapter
        .getBlunders()
        .find((b) => b.id === created.id);
      expect(found).toBeDefined();
      expect(found?.subject).toBe('Signals and Systems');
      expect(found?.errorType).toBe('Formula');
      expect(found?.title).toBe('Parseval theorem factor of 1/2pi');
    });

    it('T1.5: toggleBlunderResolved toggles resolved state on derived and custom blunders without erasing source note', async () => {
      const initialBlunders = storageAdapter.getBlunders();
      const topicBlunder = initialBlunders.find(
        (b) => b.source === 'topic' && b.note.length > 0,
      );
      expect(topicBlunder).toBeDefined();
      if (!topicBlunder) return;

      const originalNote = topicBlunder.note;
      storageAdapter.toggleBlunderResolved(topicBlunder.id);

      const reloaded = await coldStartReload();
      const afterToggle = reloaded.storageAdapter
        .getBlunders()
        .find((b) => b.id === topicBlunder.id);
      expect(afterToggle?.resolved).toBe(!topicBlunder.resolved);
      expect(afterToggle?.note).toBe(originalNote);

      reloaded.storageAdapter.toggleBlunderResolved(topicBlunder.id);
      const afterSecondToggle = reloaded.storageAdapter
        .getBlunders()
        .find((b) => b.id === topicBlunder.id);
      expect(afterSecondToggle?.resolved).toBe(topicBlunder.resolved);
    });

    it('T1.6: deleteBlunder removes a custom blunder and persists deletion across coldStartReload', async () => {
      const created = storageAdapter.addBlunder({
        subject: 'Electromagnetics',
        errorType: 'Conceptual',
        title: 'Smith chart VSWR circle radius',
        note: 'Double check reflection coefficient magnitude bounds',
      });

      expect(
        storageAdapter.getBlunders().some((b) => b.id === created.id),
      ).toBe(true);

      storageAdapter.deleteBlunder(created.id);
      expect(
        storageAdapter.getBlunders().some((b) => b.id === created.id),
      ).toBe(false);

      const reloaded = await coldStartReload();
      expect(
        reloaded.storageAdapter.getBlunders().some((b) => b.id === created.id),
      ).toBe(false);
    });

    it('T1.7: Legacy v1 storage migration backfills 40 sprintTopics and 74 testSeries while preserving existing progress and mocks', async () => {
      seedLegacyV1Storage();

      const reloaded = await coldStartReload();
      const sa = reloaded.storageAdapter;

      const legacyTopic = sa.getProgress('general-aptitude-numerical-ability');
      expect(legacyTopic?.notes).toBe('Preserved legacy topic note');
      expect(legacyTopic?.status).toBe('mastered');

      const mocks = sa.getMocks();
      expect(mocks.some((m) => m.label === 'MT-01' && m.score === 74.5)).toBe(
        true,
      );

      expect(sa.getSprintTopics()).toHaveLength(40);
      expect(sa.getTestSeries()).toHaveLength(74);
    });

    // Tier 2
    it('T2.1: updateSprintTopic rejects or prevents cor > att', () => {
      assertRejectsOrPreserves(
        () => {
          storageAdapter.updateSprintTopic(2, { att: 10, cor: 15 });
        },
        () => {
          const day2 = storageAdapter
            .getSprintTopics()
            .find((t) => t.day === 2);
          expect(day2).toBeDefined();
          if (!day2) return;
          expect(day2.cor).toBeLessThanOrEqual(day2.att);
        },
      );
    });

    it('T2.2: updateSprintTopic rejects or prevents negative done, total, att, or cor counts', () => {
      assertRejectsOrPreserves(
        () => {
          storageAdapter.updateSprintTopic(2, {
            done: -1,
            total: -5,
            att: -3,
            cor: -2,
          });
        },
        () => {
          const day2 = storageAdapter
            .getSprintTopics()
            .find((t) => t.day === 2);
          expect(day2).toBeDefined();
          if (!day2) return;
          expect(day2.done).toBeGreaterThanOrEqual(0);
          expect(day2.total).toBeGreaterThan(0);
          expect(day2.att).toBeGreaterThanOrEqual(0);
          expect(day2.cor).toBeGreaterThanOrEqual(0);
        },
      );
    });

    it('T2.3: updateTestSeriesEntry accepts boundary marks (-33, 0, maxMarks, and null to clear)', () => {
      storageAdapter.updateTestSeriesEntry('ME-DEMO-01', {
        status: 'Completed',
        marks: -33,
      });
      expect(
        storageAdapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')
          ?.marks,
      ).toBe(-33);

      storageAdapter.updateTestSeriesEntry('ME-DEMO-01', {
        marks: 100,
      });
      expect(
        storageAdapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')
          ?.marks,
      ).toBe(100);

      storageAdapter.updateTestSeriesEntry('ME-TW-01', {
        status: 'Completed',
        marks: 25,
      });
      expect(
        storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01')?.marks,
      ).toBe(25);

      storageAdapter.updateTestSeriesEntry('ME-TW-01', {
        status: 'Not Started',
        marks: null,
      });
      expect(
        storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01')?.marks,
      ).toBeNull();
    });

    it('T2.4: updateTestSeriesEntry rejects or prevents marks > maxMarks (e.g., 26 on 25-mark Topic-wise test)', () => {
      assertRejectsOrPreserves(
        () => {
          storageAdapter.updateTestSeriesEntry('ME-TW-01', {
            status: 'Completed',
            marks: 26,
          });
        },
        () => {
          const entry = storageAdapter
            .getTestSeries()
            .find((t) => t.id === 'ME-TW-01');
          expect(entry).toBeDefined();
          if (!entry) return;
          if (entry.marks !== null) {
            expect(entry.marks).toBeLessThanOrEqual(entry.maxMarks);
          }
        },
      );
    });

    it('T2.5: updateTestSeriesEntry rejects or prevents marks < -33 (below GATE minimum)', () => {
      assertRejectsOrPreserves(
        () => {
          storageAdapter.updateTestSeriesEntry('ME-DEMO-01', {
            status: 'Completed',
            marks: -33.25,
          });
        },
        () => {
          const entry = storageAdapter
            .getTestSeries()
            .find((t) => t.id === 'ME-DEMO-01');
          expect(entry).toBeDefined();
          if (!entry) return;
          if (entry.marks !== null) {
            expect(entry.marks).toBeGreaterThanOrEqual(-33);
          }
        },
      );
    });

    it('T2.6: updateTestSeriesEntry preserves immutable metadata (id, series, category, mins, maxMarks)', () => {
      storageAdapter.updateTestSeriesEntry('ME-SW-01', {
        status: 'In Progress',
        marks: 30,
        ...({
          id: 'HACKED',
          series: 'NPTEL',
          category: 'Demo Test',
          mins: 999,
          maxMarks: 999,
        } as Record<string, unknown>),
      });

      const entry = storageAdapter
        .getTestSeries()
        .find((t) => t.id === 'ME-SW-01');
      expect(entry).toBeDefined();
      if (!entry) return;
      expect(entry.id).toBe('ME-SW-01');
      expect(entry.series).toBe('Made Easy');
      expect(entry.category).toBe('Subject-wise');
      expect(entry.mins).toBe(90);
      expect(entry.maxMarks).toBe(50);
    });

    it('T2.7: deleteBlunder never removes derived topic/test/mock entries, and empty custom blunder inputs are rejected or not stored', () => {
      const derived = storageAdapter
        .getBlunders()
        .find((b) => b.source === 'topic' && !b.canDelete);
      expect(derived).toBeDefined();
      if (!derived) return;

      storageAdapter.deleteBlunder(derived.id);
      expect(
        storageAdapter.getBlunders().some((b) => b.id === derived.id),
      ).toBe(true);

      const beforeCustomCount = storageAdapter
        .getBlunders()
        .filter((b) => b.source === 'custom').length;
      try {
        storageAdapter.addBlunder({
          subject: 'Networks',
          errorType: 'Silly',
          title: '   ',
          note: '   ',
        });
      } catch {
        // Expected when validation throws
      }
      const afterCustomEntries = storageAdapter
        .getBlunders()
        .filter((b) => b.source === 'custom');
      const hasBlankCustom = afterCustomEntries.some(
        (b) => b.title.trim() === '' || b.note.trim() === '',
      );
      expect(hasBlankCustom).toBe(false);
      expect(afterCustomEntries.length).toBe(beforeCustomCount);
    });

    it('T2.8: Corrupt JSON in localStorage falls back safely to defaults, and export/import round-trips new tracker state', async () => {
      window.localStorage.setItem(STORAGE_KEY, '{not valid json!!!');

      const reloaded = await coldStartReload();
      const sa = reloaded.storageAdapter;
      expect(sa.getSprintTopics()).toHaveLength(40);
      expect(sa.getTestSeries()).toHaveLength(74);

      sa.updateSprintTopic(2, { note: 'Round-trip sprint blunder' });
      sa.updateTestSeriesEntry('NPTEL-T-01', {
        status: 'Completed',
        marks: 78,
      });
      const custom = sa.addBlunder({
        subject: 'Digital Electronics',
        errorType: 'Formula',
        title: 'Gray to binary MSB rule',
        note: 'Preserve MSB and XOR sequentially',
      });
      sa.toggleBlunderResolved(custom.id);

      const backupJson = JSON.stringify(sa.exportUserData());
      sa.deleteAccountData();
      resetE2EState();

      const importResult = storageAdapter.importUserData(backupJson);
      expect(importResult.success).toBe(true);

      const reloadedAfterImport = await coldStartReload();
      const restoredSa = reloadedAfterImport.storageAdapter;
      expect(
        restoredSa.getSprintTopics().find((t) => t.day === 2)?.note,
      ).toBe('Round-trip sprint blunder');
      expect(
        restoredSa.getTestSeries().find((t) => t.id === 'NPTEL-T-01')?.marks,
      ).toBe(78);
      const restoredCustom = restoredSa
        .getBlunders()
        .find((b) => b.id === custom.id);
      expect(restoredCustom).toBeDefined();
      expect(restoredCustom?.resolved).toBe(true);
    });
  });
});
