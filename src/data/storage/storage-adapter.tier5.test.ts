import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PolarisExportDataSchema } from '@/data/content/schemas';
import {
  clearUserLocalCaches,
  TRACKER_CACHE_KEYS,
} from '@/data/firestore/local-cache';
import type { BlunderErrorType } from '@/domain/types';
import { StorageAdapter, storageAdapter } from './storage-adapter';

describe('Tier 5 StorageAdapter & Schema Hardening', () => {
  beforeEach(() => {
    localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('T5-SCHEMA-01: rejects out-of-range TestSeriesEntry.marks (> maxMarks and < -33) on schema & import', () => {
    storageAdapter.updateTestSeriesEntry('ME-TW-01', { status: 'Completed', marks: 18 });
    const baseExport = storageAdapter.exportUserData();

    const overMaxBundle = {
      ...baseExport,
      testSeries: baseExport.testSeries?.map((t) =>
        t.id === 'ME-TW-01' ? { ...t, marks: 25.01 } : t,
      ),
    };
    expect(PolarisExportDataSchema.safeParse(overMaxBundle).success).toBe(false);
    const overMaxRes = storageAdapter.importUserData(JSON.stringify(overMaxBundle));
    expect(overMaxRes.success).toBe(false);
    expect(storageAdapter.getTestSeries().find((t) => t.id === 'ME-TW-01')?.marks).toBe(18);

    const underMinBundle = {
      ...baseExport,
      testSeries: baseExport.testSeries?.map((t) =>
        t.id === 'ME-DEMO-01' ? { ...t, marks: -33.01 } : t,
      ),
    };
    expect(PolarisExportDataSchema.safeParse(underMinBundle).success).toBe(false);
    const underMinRes = storageAdapter.importUserData(JSON.stringify(underMinBundle));
    expect(underMinRes.success).toBe(false);
    expect(storageAdapter.getTestSeries().find((t) => t.id === 'ME-DEMO-01')?.marks).toBeNull();
  });

  it('T5-SCHEMA-02: rejects SprintTopic with cor > att, duplicate day, day > 40, or empty subject/topic', () => {
    storageAdapter.updateSprintTopic(2, { done: 3 });
    const baseExport = storageAdapter.exportUserData();

    const corExceedsAtt = {
      ...baseExport,
      sprintTopics: baseExport.sprintTopics?.map((t) =>
        t.day === 2 ? { ...t, att: 5, cor: 6 } : t,
      ),
    };
    expect(storageAdapter.importUserData(JSON.stringify(corExceedsAtt)).success).toBe(false);

    const duplicateDay = {
      ...baseExport,
      sprintTopics: [baseExport.sprintTopics![0]!, { ...baseExport.sprintTopics![0]! }],
    };
    expect(storageAdapter.importUserData(JSON.stringify(duplicateDay)).success).toBe(false);

    const dayOver40 = {
      ...baseExport,
      sprintTopics: baseExport.sprintTopics?.map((t) =>
        t.day === 2 ? { ...t, day: 41 } : t,
      ),
    };
    expect(storageAdapter.importUserData(JSON.stringify(dayOver40)).success).toBe(false);

    const emptyTopic = {
      ...baseExport,
      sprintTopics: baseExport.sprintTopics?.map((t) =>
        t.day === 2 ? { ...t, topic: '   ' } : t,
      ),
    };
    expect(storageAdapter.importUserData(JSON.stringify(emptyTopic)).success).toBe(false);

    const emptySubject = {
      ...baseExport,
      sprintTopics: baseExport.sprintTopics?.map((t) =>
        t.day === 2 ? { ...t, subject: '  ' } : t,
      ),
    };
    expect(storageAdapter.importUserData(JSON.stringify(emptySubject)).success).toBe(false);

    // Prior state preserved
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 2)?.done).toBe(3);
  });

  it('T5-SCHEMA-03: rejects malformed customBlunders and deduplicates/re-keys legacy storage collisions', () => {
    const baseExport = storageAdapter.exportUserData();
    const validCustom = {
      id: 'custom-1',
      source: 'custom' as const,
      sourceId: 'custom-1',
      subject: 'Networks',
      errorType: 'Conceptual' as const,
      title: 'KVL sign',
      note: 'Check passive sign convention',
      resolved: false,
      canDelete: true,
      createdAt: '2026-11-22T00:00:00Z',
    };

    // 1. Derived prefix collision
    expect(
      storageAdapter.importUserData(
        JSON.stringify({
          ...baseExport,
          customBlunders: [{ ...validCustom, id: 'topic-1', sourceId: 'topic-1' }],
        }),
      ).success,
    ).toBe(false);

    // 2. Duplicate ID
    expect(
      storageAdapter.importUserData(
        JSON.stringify({
          ...baseExport,
          customBlunders: [validCustom, { ...validCustom }],
        }),
      ).success,
    ).toBe(false);

    // 3. Non-'custom' source
    expect(
      storageAdapter.importUserData(
        JSON.stringify({
          ...baseExport,
          customBlunders: [{ ...validCustom, source: 'topic' }],
        }),
      ).success,
    ).toBe(false);

    // 4. Blank title
    expect(
      storageAdapter.importUserData(
        JSON.stringify({
          ...baseExport,
          customBlunders: [{ ...validCustom, title: '   ' }],
        }),
      ).success,
    ).toBe(false);

    // Legacy localStorage with duplicate custom IDs & derived prefix collision recovers with unique IDs
    localStorage.setItem(
      'polaris_user_data_v1',
      JSON.stringify({
        ...baseExport,
        customBlunders: [
          { ...validCustom, id: 'custom-dup', sourceId: 'custom-dup' },
          { ...validCustom, id: 'custom-dup', sourceId: 'custom-dup', title: 'Duplicate' },
          { ...validCustom, id: 'topic-1', sourceId: 'topic-1', title: 'Legacy prefix collision' },
        ],
      }),
    );

    const legacyAdapter = new StorageAdapter();
    const blunders = legacyAdapter.getBlunders();
    const ids = blunders.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('T5-CACHE-01: syncs TRACKER_CACHE_KEYS on mutation and wipes them while preserving polaris.theme.v1', () => {
    localStorage.setItem('polaris.theme.v1', 'dark');

    storageAdapter.updateSprintTopic(2, { done: 2 });
    storageAdapter.updateTestSeriesEntry('ME-TW-01', { status: 'In Progress' });
    const created = storageAdapter.addBlunder({
      subject: 'Signals and Systems',
      errorType: 'Formula',
      title: 'Parseval factor',
      note: 'Check 1/(2*pi) factor in CTFT',
    });
    storageAdapter.toggleBlunderResolved(created.id);

    for (const key of TRACKER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).not.toBeNull();
    }
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');

    clearUserLocalCaches();
    for (const key of TRACKER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');

    // Re-populate and verify deleteAccountData wipes all 4 keys while preserving theme
    storageAdapter.updateSprintTopic(2, { done: 3 });
    for (const key of TRACKER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).not.toBeNull();
    }
    storageAdapter.deleteAccountData();
    for (const key of TRACKER_CACHE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('polaris.theme.v1')).toBe('dark');
  });

  it('T5-STOR-01: recovers safely from corrupted localStorage with null and wrong-type collections', () => {
    localStorage.setItem(
      'polaris_user_data_v1',
      JSON.stringify({
        profile: {
          displayName: 'Test',
          createdAt: '2026-01-01T00:00:00.000Z',
          theme: 'dark',
          activeExamIds: ['gate-ece'],
          schemaVersion: 1,
        },
        targets: null,
        topicProgress: null,
        mocks: null,
        runs: null,
        attempts: null,
        events: null,
        missedQuestionIds: null,
        mistakeRootCauses: null,
        sprintTopics: 'bad',
        testSeries: 42,
        customBlunders: null,
        resolvedBlunderIds: null,
      }),
    );

    const recovered = new StorageAdapter();
    expect(Array.isArray(recovered.getMocks())).toBe(true);
    expect(Array.isArray(recovered.getRuns())).toBe(true);
    expect(Array.isArray(recovered.getAttempts())).toBe(true);
    expect(Array.isArray(recovered.getEvents())).toBe(true);
    expect(typeof recovered.getAllProgress()).toBe('object');
    expect(recovered.getTarget('gate-ece')).not.toBeNull();
    expect(Array.isArray(recovered.getBlunders())).toBe(true);
    expect(recovered.getSprintTopics()).toHaveLength(40);
    expect(recovered.getTestSeries()).toHaveLength(74);
  });

  it('T5-STOR-02: updateSprintTopic and updateTestSeriesEntry reject invalid runtime types', () => {
    expect(() =>
      storageAdapter.updateSprintTopic(2, { note: 123 as unknown as string }),
    ).toThrow();
    expect(() =>
      storageAdapter.updateSprintTopic(2, { pp: 'yes' as unknown as boolean }),
    ).toThrow();
    expect(() =>
      storageAdapter.updateSprintTopic(2, { topic: '   ' }),
    ).toThrow();
    expect(() =>
      storageAdapter.updateTestSeriesEntry('ME-TW-01', { action: 123 as unknown as string }),
    ).toThrow();
    expect(() =>
      storageAdapter.updateTestSeriesEntry('ME-TW-01', { marks: Number.POSITIVE_INFINITY }),
    ).toThrow();
    expect(() =>
      storageAdapter.updateTestSeriesEntry('ME-TW-01', { timeTaken: Number.NaN }),
    ).toThrow();

    expect(() => storageAdapter.getBlunders()).not.toThrow();
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 2)?.note).toBe('');
  });

  it('T5-STOR-03: addBlunder rejects invalid errorType and addMock avoids same-millisecond ID collision', () => {
    expect(() =>
      storageAdapter.addBlunder({
        subject: 'Networks',
        errorType: 'InvalidType' as BlunderErrorType,
        title: 'Invalid type',
        note: 'Should throw',
      }),
    ).toThrow();

    vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
    const m1 = storageAdapter.addMock({
      label: 'MT-SameMs-1',
      date: '2026-11-23',
      score: 60,
      maxScore: 100,
      minutes: 180,
      sillyMistakes: 1,
      conceptMistakes: 1,
      action: '',
    });
    const m2 = storageAdapter.addMock({
      label: 'MT-SameMs-2',
      date: '2026-11-23',
      score: 65,
      maxScore: 100,
      minutes: 180,
      sillyMistakes: 1,
      conceptMistakes: 1,
      action: '',
    });

    expect(m1.id).not.toBe(m2.id);
  });

  it('T5-STOR-04: prunes stale resolvedBlunderIds when source note/action is cleared or mock deleted', () => {
    // 1. Sprint topic
    storageAdapter.updateSprintTopic(2, { note: 'First mistake' });
    storageAdapter.toggleBlunderResolved('topic-2');
    expect(storageAdapter.getBlunders().find((b) => b.id === 'topic-2')?.resolved).toBe(true);

    storageAdapter.updateSprintTopic(2, { note: '   ' });
    storageAdapter.updateSprintTopic(2, { note: 'Fresh error' });
    expect(storageAdapter.getBlunders().find((b) => b.id === 'topic-2')?.resolved).toBe(false);

    // 2. Test series
    storageAdapter.updateTestSeriesEntry('ME-TW-01', { action: 'Check Thevenin' });
    storageAdapter.toggleBlunderResolved('test-ME-TW-01');
    expect(storageAdapter.getBlunders().find((b) => b.id === 'test-ME-TW-01')?.resolved).toBe(true);

    storageAdapter.updateTestSeriesEntry('ME-TW-01', { action: '' });
    storageAdapter.updateTestSeriesEntry('ME-TW-01', { action: 'New mesh error' });
    expect(storageAdapter.getBlunders().find((b) => b.id === 'test-ME-TW-01')?.resolved).toBe(false);

    // 3. Mock log clear action & deleteMock
    const mock = storageAdapter.addMock({
      label: 'MT-Prune',
      date: '2026-11-24',
      score: 50,
      maxScore: 100,
      minutes: 180,
      sillyMistakes: 1,
      conceptMistakes: 1,
      action: 'Check Nyquist',
    });
    const mockBlunderId = `mock-${mock.id}`;
    storageAdapter.toggleBlunderResolved(mockBlunderId);
    expect(storageAdapter.exportUserData().resolvedBlunderIds).toContain(mockBlunderId);

    storageAdapter.updateMock(mock.id, { action: '  ' });
    expect(storageAdapter.exportUserData().resolvedBlunderIds).not.toContain(mockBlunderId);

    storageAdapter.updateMock(mock.id, { action: 'Second Nyquist note' });
    storageAdapter.toggleBlunderResolved(mockBlunderId);
    expect(storageAdapter.exportUserData().resolvedBlunderIds).toContain(mockBlunderId);

    storageAdapter.deleteMock(mock.id);
    expect(storageAdapter.exportUserData().resolvedBlunderIds).not.toContain(mockBlunderId);
  });

  it('T5-STOR-05: QuotaExceededError during saveToStorage degrades gracefully to Offline (will sync)', () => {
    const statuses: string[] = [];
    const unsub = storageAdapter.subscribeSync((s) => statuses.push(s));

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    expect(() => storageAdapter.updateSprintTopic(2, { done: 3 })).not.toThrow();
    expect(statuses).toContain('Offline (will sync)');
    expect(storageAdapter.getSprintTopics().find((t) => t.day === 2)?.done).toBe(3);

    unsub();
  });
});
