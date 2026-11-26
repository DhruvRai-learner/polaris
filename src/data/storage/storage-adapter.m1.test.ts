import { beforeEach, describe, expect, it } from 'vitest';
import { validateBackupJson } from '@/domain/backup';
import { TRACKER_CACHE_KEYS, USER_CACHE_KEYS } from '../firestore/local-cache';
import { StorageAdapter } from './storage-adapter';

describe('StorageAdapter Milestone M1', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('seeds 40 sprint topics, 74 test series, and derived blunders on fresh storage', () => {
    const adapter = new StorageAdapter();

    const topics = adapter.getSprintTopics();
    expect(topics).toHaveLength(40);
    expect(topics.reduce((sum, t) => sum + t.done, 0)).toBe(69);
    expect(topics.reduce((sum, t) => sum + t.total, 0)).toBe(348);

    const tests = adapter.getTestSeries();
    expect(tests).toHaveLength(74);
    expect(tests.filter((t) => t.series === 'Made Easy')).toHaveLength(49);
    expect(tests.filter((t) => t.series === 'NPTEL')).toHaveLength(25);

    // 11 seeded sprint notes + 10 seeded MT-01..MT-10 actions = 21 derived blunders
    const blunders = adapter.getBlunders();
    expect(blunders).toHaveLength(21);
    expect(blunders.filter((b) => b.source === 'topic')).toHaveLength(11);
    expect(blunders.filter((b) => b.source === 'mock')).toHaveLength(10);
  });

  it('migrates legacy polaris_user_data_v1 without wiping existing progress and refreshes static test metadata', () => {
    const legacyState = {
      profile: {
        displayName: 'Dhruv',
        createdAt: '2026-01-01T00:00:00.000Z',
        theme: 'dark',
        activeExamIds: ['gate-ece'],
        schemaVersion: 1,
      },
      targets: {
        'gate-ece': {
          examId: 'gate-ece',
          date: '2027-02-06',
          label: 'Exam day',
          source: 'official',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
      topicProgress: {
        'ga-num': {
          topicId: 'ga-num',
          lecturesDone: 5,
          revisions: { r1: true, r2: false, r3: false },
          formulaStatus: 'Updated',
          confidence: 4,
          status: 'mastered',
          notes: 'Keep practicing',
          externalPyqAttempted: 15,
          externalPyqCorrect: 13,
          updatedAt: '2026-05-01T00:00:00.000Z',
        },
      },
      mocks: [
        {
          id: 'mock-custom-1',
          label: 'MT-99',
          date: '2026-10-01',
          score: 55,
          maxScore: 100,
          minutes: 180,
          sillyMistakes: 1,
          conceptMistakes: 2,
          action: 'Review Bode phase margin',
        },
      ],
      runs: [],
      attempts: [],
      events: [],
      // Simulate partial/outdated testSeries in storage
      testSeries: [
        {
          id: 'ME-TW-01',
          title: 'Old Stale Title',
          series: 'Made Easy',
          priority: 'Primary',
          category: 'Topic-wise',
          mins: 45,
          qs: 17,
          maxMarks: 25,
          availability: 'Old dates',
          state: 'Upcoming',
          status: 'Completed',
          date: '2026-06-01',
          marks: 21.5,
          timeTaken: 38,
          silly: 1,
          conceptual: 1,
          action: 'Check mesh sign convention',
        },
      ],
    };

    localStorage.setItem('polaris_user_data_v1', JSON.stringify(legacyState));
    const adapter = new StorageAdapter();

    expect(adapter.getProfile().displayName).toBe('Dhruv');
    expect(adapter.getProgress('ga-num')?.status).toBe('mastered');
    expect(adapter.getMocks()).toHaveLength(1);
    expect(adapter.getSprintTopics()).toHaveLength(40);

    const tests = adapter.getTestSeries();
    expect(tests).toHaveLength(74);
    const meTw1 = tests.find((t) => t.id === 'ME-TW-01');
    expect(meTw1).toMatchObject({
      title: 'Network Test 1',
      state: 'Active',
      status: 'Completed',
      marks: 21.5,
      timeTaken: 38,
      action: 'Check mesh sign convention',
    });
  });

  it('validates and persists sprint topic updates', () => {
    const adapter = new StorageAdapter();

    const updated = adapter.updateSprintTopic(2, {
      pp: true,
      done: 4,
      att: 20,
      cor: 18,
      r1: true,
      formula: 'Updated',
      status: 'In Progress',
      note: 'Watch verbal inference traps',
    });

    const day2 = updated.find((t) => t.day === 2);
    expect(day2).toMatchObject({
      day: 2,
      pp: true,
      done: 4,
      att: 20,
      cor: 18,
      status: 'In Progress',
      note: 'Watch verbal inference traps',
    });

    expect(() => adapter.updateSprintTopic(2, { att: 10, cor: 12 })).toThrow();
    expect(() => adapter.updateSprintTopic(2, { done: -1 })).toThrow();
    expect(() => adapter.updateSprintTopic(2, { total: Number.NaN })).toThrow();
    expect(() => adapter.updateSprintTopic(99, { done: 1 })).toThrow();

    // State must remain unchanged after failed validation
    const reloaded = new StorageAdapter();
    expect(reloaded.getSprintTopics().find((t) => t.day === 2)?.cor).toBe(18);
    expect(localStorage.getItem('polaris.sprintTopics.v1')).toBeTruthy();
  });

  it('validates and persists test series score logging', () => {
    const adapter = new StorageAdapter();

    const updated = adapter.updateTestSeriesEntry('ME-TW-01', {
      status: 'Completed',
      date: '2026-07-01',
      marks: 25,
      timeTaken: 40,
      silly: 0,
      conceptual: 0,
      action: 'Clean sweep',
    });
    expect(updated.find((t) => t.id === 'ME-TW-01')?.marks).toBe(25);

    // Clearing marks with null and setting -33 lower bound are allowed
    adapter.updateTestSeriesEntry('ME-TW-01', { marks: null });
    expect(adapter.getTestSeries().find((t) => t.id === 'ME-TW-01')?.marks).toBeNull();
    adapter.updateTestSeriesEntry('ME-DEMO-01', { marks: -33 });
    expect(adapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')?.marks).toBe(-33);

    // Invalid bounds throw without mutating state
    expect(() => adapter.updateTestSeriesEntry('ME-TW-01', { marks: 25.5 })).toThrow();
    expect(() => adapter.updateTestSeriesEntry('ME-TW-01', { marks: -34 })).toThrow();
    expect(() => adapter.updateTestSeriesEntry('ME-TW-01', { timeTaken: -5 })).toThrow();
    expect(() => adapter.updateTestSeriesEntry('ME-TW-01', { silly: -1 })).toThrow();
    expect(() => adapter.updateTestSeriesEntry('ME-TW-01', { conceptual: -1 })).toThrow();
    expect(() => adapter.updateTestSeriesEntry('UNKNOWN-ID', { marks: 10 })).toThrow();

    const reloaded = new StorageAdapter();
    expect(reloaded.getTestSeries().find((t) => t.id === 'ME-DEMO-01')?.marks).toBe(-33);
    expect(localStorage.getItem('polaris.testSeries.v1')).toBeTruthy();
  });

  it('manages custom and derived Blunder Book entries, resolve toggling, and deletion', () => {
    const adapter = new StorageAdapter();

    expect(() =>
      adapter.addBlunder({ subject: 'Networks', errorType: 'Silly', title: '   ', note: 'Some note' }),
    ).toThrow();
    expect(() =>
      adapter.addBlunder({ subject: 'Networks', errorType: 'Silly', title: 'Title', note: '   ' }),
    ).toThrow();

    const created = adapter.addBlunder({
      subject: 'Control Systems',
      errorType: 'Formula',
      title: '  Gain Margin dB  ',
      note: '  Forgot 20*log10(1/|GH|) sign  ',
    });
    expect(created.title).toBe('Gain Margin dB');
    expect(created.note).toBe('Forgot 20*log10(1/|GH|) sign');
    expect(created.canDelete).toBe(true);
    expect(created.resolved).toBe(false);

    // Derived test blunder appears when action is added
    adapter.updateTestSeriesEntry('ME-SW-01', { action: 'Review Two-Port ABCD matrix', silly: 2 });
    const allBlunders = adapter.getBlunders();
    expect(allBlunders[0]?.id).toBe(created.id);
    expect(allBlunders.some((b) => b.id === 'test-ME-SW-01')).toBe(true);

    // Toggle resolved on both custom and derived entries
    adapter.toggleBlunderResolved(created.id);
    adapter.toggleBlunderResolved('topic-1');
    expect(adapter.getBlunders().find((b) => b.id === created.id)?.resolved).toBe(true);
    expect(adapter.getBlunders().find((b) => b.id === 'topic-1')?.resolved).toBe(true);

    adapter.toggleBlunderResolved('topic-1');
    expect(adapter.getBlunders().find((b) => b.id === 'topic-1')?.resolved).toBe(false);

    // Deleting derived entry is a no-op; deleting custom removes it
    adapter.deleteBlunder('topic-1');
    expect(adapter.getBlunders().some((b) => b.id === 'topic-1')).toBe(true);

    adapter.deleteBlunder(created.id);
    expect(adapter.getBlunders().some((b) => b.id === created.id)).toBe(false);
  });

  it('supports legacy v1 backup import, enriched v1 round-trip, and full account cache cleanup', () => {
    const adapter = new StorageAdapter();

    // Legacy v1 backup without M1 collections
    const legacyBackup = {
      schemaVersion: 1,
      exportedAt: '2026-04-01T00:00:00.000Z',
      profile: {
        displayName: 'Legacy User',
        createdAt: '2026-01-01T00:00:00.000Z',
        theme: 'light',
        activeExamIds: ['gate-ece'],
        schemaVersion: 1,
      },
      targets: {},
      topicProgress: {},
      mocks: [],
      runs: [],
      attempts: [],
      events: [],
    };
    const legacyJson = JSON.stringify(legacyBackup);
    const validatedLegacy = validateBackupJson(legacyJson);
    expect(validatedLegacy.ok).toBe(true);
    if (validatedLegacy.ok) {
      expect(Object.keys(validatedLegacy.summary).sort()).toEqual([
        'attempts',
        'events',
        'mocks',
        'runs',
        'targets',
        'topics',
      ]);
    }

    const legacyImport = adapter.importUserData(legacyJson);
    expect(legacyImport.success).toBe(true);
    expect(adapter.getProfile().displayName).toBe('Legacy User');
    expect(adapter.getSprintTopics()).toHaveLength(40);
    expect(adapter.getTestSeries()).toHaveLength(74);

    // Enriched v1 round-trip
    adapter.updateSprintTopic(1, { note: 'Updated Day 1 note' });
    adapter.updateTestSeriesEntry('ME-TW-02', { status: 'Completed', marks: 22 });
    const custom = adapter.addBlunder({
      subject: 'Networks',
      errorType: 'Silly',
      title: 'Node voltage sign',
      note: 'Missed reference node',
    });
    adapter.toggleBlunderResolved('topic-3');

    const exportedJson = JSON.stringify(adapter.exportUserData());
    const validatedEnriched = validateBackupJson(exportedJson);
    expect(validatedEnriched.ok).toBe(true);

    adapter.deleteAccountData();
    for (const key of [...USER_CACHE_KEYS, ...TRACKER_CACHE_KEYS]) {
      expect(localStorage.getItem(key)).toBeNull();
    }

    const reimported = adapter.importUserData(exportedJson);
    expect(reimported.success).toBe(true);
    expect(adapter.getSprintTopics().find((t) => t.day === 1)?.note).toBe('Updated Day 1 note');
    expect(adapter.getTestSeries().find((t) => t.id === 'ME-TW-02')?.marks).toBe(22);
    expect(adapter.getBlunders().some((b) => b.id === custom.id)).toBe(true);
    expect(adapter.getBlunders().find((b) => b.id === 'topic-3')?.resolved).toBe(true);
  });

  it('rejects fractional integer-count fields without mutating state while accepting fractional marks', () => {
    const adapter = new StorageAdapter();

    // Baseline Day 2 and ME-DEMO-01 values
    const beforeDay2 = adapter.getSprintTopics().find((t) => t.day === 2)!;
    expect(() => adapter.updateSprintTopic(2, { done: 2.5 })).toThrow(/integer/i);
    expect(() => adapter.updateSprintTopic(2, { total: 5.2 })).toThrow(/integer/i);
    expect(() => adapter.updateSprintTopic(2, { att: 10.5 })).toThrow(/integer/i);
    expect(() => adapter.updateSprintTopic(2, { att: 10, cor: 5.5 })).toThrow(/integer/i);
    expect(adapter.getSprintTopics().find((t) => t.day === 2)).toEqual(beforeDay2);

    // Fractional marks (e.g. 62.25) and timeTaken are allowed on TestSeriesEntry
    adapter.updateTestSeriesEntry('ME-DEMO-01', {
      status: 'Completed',
      marks: 62.25,
      timeTaken: 165.5,
      silly: 2,
      conceptual: 3,
    });
    const demoBeforeInvalid = adapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')!;
    expect(demoBeforeInvalid.marks).toBe(62.25);
    expect(demoBeforeInvalid.timeTaken).toBe(165.5);

    // Fractional silly or conceptual error counts are rejected without mutating state
    expect(() => adapter.updateTestSeriesEntry('ME-DEMO-01', { silly: 1.5 })).toThrow(/integer/i);
    expect(() => adapter.updateTestSeriesEntry('ME-DEMO-01', { conceptual: 2.25 })).toThrow(/integer/i);
    expect(adapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')).toEqual(demoBeforeInvalid);

    // Export -> import roundtrip succeeds cleanly
    const roundtrip = adapter.importUserData(JSON.stringify(adapter.exportUserData()));
    expect(roundtrip.success).toBe(true);
    expect(adapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')?.marks).toBe(62.25);
  });

  it('sanitizes corrupt or fractional integer counts from localStorage so export/import roundtrip succeeds', () => {
    const corruptState = {
      profile: {
        displayName: 'Dhruv',
        createdAt: '2026-01-01T00:00:00.000Z',
        theme: 'dark',
        activeExamIds: ['gate-ece'],
        schemaVersion: 1,
      },
      targets: {},
      topicProgress: {},
      mocks: [],
      runs: [],
      attempts: [],
      events: [],
      sprintTopics: [
        {
          day: 3,
          tier: 'Tier 1',
          subject: 'Engineering Mathematics',
          topic: 'Linear Algebra',
          pp: true,
          done: 4.5,
          total: 10.2,
          att: 12.7,
          cor: 8.3,
          r1: true,
          r2: false,
          r3: false,
          formula: 'Updated',
          status: 'In Progress',
          note: 'Sanitize fractional counts',
        },
      ],
      testSeries: [
        {
          id: 'ME-TW-01',
          status: 'Completed',
          date: '2026-07-01',
          marks: 19.75,
          timeTaken: 42,
          silly: 1.5,
          conceptual: 2.8,
          action: 'Sanitize test error counts',
        },
      ],
    };

    localStorage.setItem('polaris_user_data_v1', JSON.stringify(corruptState));
    const adapter = new StorageAdapter();

    const day3 = adapter.getSprintTopics().find((t) => t.day === 3)!;
    // All 4 fractional fields fall back to Day 3 integer seed values (10, 10, 30, 27)
    expect(Number.isInteger(day3.done)).toBe(true);
    expect(Number.isInteger(day3.total)).toBe(true);
    expect(Number.isInteger(day3.att)).toBe(true);
    expect(Number.isInteger(day3.cor)).toBe(true);
    expect(day3).toMatchObject({
      done: 10,
      total: 10,
      att: 30,
      cor: 27,
      note: 'Sanitize fractional counts',
    });

    const meTw1 = adapter.getTestSeries().find((t) => t.id === 'ME-TW-01')!;
    expect(meTw1.silly).toBe(0);
    expect(meTw1.conceptual).toBe(0);
    expect(meTw1.marks).toBe(19.75);

    const roundtrip = adapter.importUserData(JSON.stringify(adapter.exportUserData()));
    expect(roundtrip.success).toBe(true);
  });

  it('rejects invalid runtime enum values on updateSprintTopic and updateTestSeriesEntry without mutating state', () => {
    const adapter = new StorageAdapter();

    const beforeDay2 = adapter.getSprintTopics().find((t) => t.day === 2)!;
    expect(() =>
      adapter.updateSprintTopic(2, { tier: 'Tier 99' as unknown as typeof beforeDay2.tier }),
    ).toThrow(/tier/i);
    expect(() =>
      adapter.updateSprintTopic(2, { formula: 'Done' as unknown as typeof beforeDay2.formula }),
    ).toThrow(/formula/i);
    expect(() =>
      adapter.updateSprintTopic(2, { status: 'BOGUS_STATUS' as unknown as typeof beforeDay2.status }),
    ).toThrow(/status/i);
    expect(adapter.getSprintTopics().find((t) => t.day === 2)).toEqual(beforeDay2);

    const beforeTest = adapter.getTestSeries().find((t) => t.id === 'ME-TW-01')!;
    expect(() =>
      adapter.updateTestSeriesEntry('ME-TW-01', {
        status: 'InvalidStatus' as unknown as typeof beforeTest.status,
      }),
    ).toThrow(/status/i);
    expect(() =>
      adapter.updateTestSeriesEntry('ME-TW-01', {
        state: 'Archived' as unknown as typeof beforeTest.state,
      }),
    ).toThrow(/state/i);
    expect(() =>
      adapter.updateTestSeriesEntry('ME-TW-01', {
        priority: 'Medium' as unknown as typeof beforeTest.priority,
      }),
    ).toThrow(/priority/i);
    expect(adapter.getTestSeries().find((t) => t.id === 'ME-TW-01')).toEqual(beforeTest);
  });
});
