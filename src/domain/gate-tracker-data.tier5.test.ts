// @vitest-environment-options {"storageQuota":20971520}
// Leave room for the primary data, migrated archive and legacy caches in the success case.
import { beforeEach, describe, expect, it } from 'vitest';
import { StorageAdapter, storageAdapter } from '@/data/storage/storage-adapter';
import { validateBackupJson } from './backup';
import {
  createInitialSprintTopics,
  createInitialTestSeries,
  inferBlunderErrorType,
  inferTestSubject,
} from './gate-tracker-data';

describe('Tier 5 Domain & Backup Parity', () => {
  beforeEach(() => {
    localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('T5-BACKUP-01: aligns 5 MiB size limit and collection item validation with importUserData', () => {
    const baseBundle = storageAdapter.exportUserData();
    const padLength = 5_100_000 - JSON.stringify(baseBundle).length;
    const largeValidBundle = {
      ...baseBundle,
      events: [
        {
          id: 'ev-large-pad',
          kind: 'study_day' as const,
          at: '2026-11-22T00:00:00Z',
          payload: { pad: 'x'.repeat(Math.max(0, padLength)) },
        },
      ],
    };
    const largeValidJson = JSON.stringify(largeValidBundle);
    expect(largeValidJson.length).toBeGreaterThan(5_000_000);
    expect(largeValidJson.length).toBeLessThanOrEqual(5 * 1024 * 1024);

    // (a) Parity at 5.1M chars (<= 5 * 1024 * 1024)
    expect(validateBackupJson(largeValidJson).ok).toBe(true);
    // A valid file still needs space on this device. A failed write must preserve the old data.
    storageAdapter.updateSprintTopic(1, { note: 'Local notes' });
    localStorage.setItem('other-app-data', 'z'.repeat(16 * 1024 * 1024));
    expect(storageAdapter.importUserData(largeValidJson)).toMatchObject({
      success: false,
      message: expect.stringContaining('Could not persist'),
    });
    expect(storageAdapter.getSprintTopics()[0]?.note).toBe('Local notes');
    expect(new StorageAdapter().getSprintTopics()[0]?.note).toBe('Local notes');

    localStorage.removeItem('other-app-data');
    expect(storageAdapter.importUserData(largeValidJson).success).toBe(true);
    expect(new StorageAdapter().exportUserData().events).toEqual(largeValidBundle.events);

    // Rejects > 5 * 1024 * 1024
    const oversized = 'a'.repeat(5 * 1024 * 1024 + 1);
    expect(validateBackupJson(oversized).ok).toBe(false);
    expect(storageAdapter.importUserData(oversized).success).toBe(false);

    // (b) Rejects non-object / malformed sprintTopics, testSeries, customBlunders, resolvedBlunderIds
    const badSprintPrimitives = JSON.stringify({
      ...baseBundle,
      sprintTopics: ['bad', null],
    });
    expect(validateBackupJson(badSprintPrimitives).ok).toBe(false);
    expect(storageAdapter.importUserData(badSprintPrimitives).success).toBe(false);

    const badSprintCounts = createInitialSprintTopics();
    badSprintCounts[1] = { ...badSprintCounts[1]!, att: 5, cor: 6 };
    const badSprintJson = JSON.stringify({
      ...baseBundle,
      sprintTopics: badSprintCounts,
    });
    expect(validateBackupJson(badSprintJson).ok).toBe(false);
    expect(storageAdapter.importUserData(badSprintJson).success).toBe(false);

    const badTestPrimitives = JSON.stringify({
      ...baseBundle,
      testSeries: ['garbage'],
    });
    expect(validateBackupJson(badTestPrimitives).ok).toBe(false);
    expect(storageAdapter.importUserData(badTestPrimitives).success).toBe(false);

    const badTestMarks = createInitialTestSeries();
    badTestMarks[1] = { ...badTestMarks[1]!, marks: 999 };
    const badTestJson = JSON.stringify({
      ...baseBundle,
      testSeries: badTestMarks,
    });
    expect(validateBackupJson(badTestJson).ok).toBe(false);
    expect(storageAdapter.importUserData(badTestJson).success).toBe(false);

    const badCustomBlunder = JSON.stringify({
      ...baseBundle,
      customBlunders: [
        {
          id: 'topic-1',
          source: 'custom',
          sourceId: 'topic-1',
          subject: 'Networks',
          errorType: 'Conceptual',
          title: 'Prefix collision',
          note: 'Should fail validation',
          resolved: false,
          canDelete: true,
          createdAt: '2026-11-22T00:00:00Z',
        },
      ],
    });
    expect(validateBackupJson(badCustomBlunder).ok).toBe(false);
    expect(storageAdapter.importUserData(badCustomBlunder).success).toBe(false);

    const badResolvedIds = JSON.stringify({
      ...baseBundle,
      resolvedBlunderIds: [123, null],
    });
    expect(validateBackupJson(badResolvedIds).ok).toBe(false);
    expect(storageAdapter.importUserData(badResolvedIds).success).toBe(false);
  });

  it('T5-DOM-01: verifies inferTestSubject and inferBlunderErrorType edge cases', () => {
    expect(inferTestSubject('EC - DEMO TEST', 'Demo Test')).toBe('Demo Test');
    expect(inferTestSubject('Full Syllabus Test 1 (Basic Level)', 'Full Subject')).toBe(
      'Full Subject',
    );
    expect(inferTestSubject('Analog Communication Systems', 'Subject-wise')).toBe(
      'Communications',
    );
    expect(inferTestSubject('Digital Communication Systems', 'Subject-wise')).toBe(
      'Communications',
    );
    expect(inferTestSubject('Computer Organisation', 'Subject-wise')).toBe(
      'Computer Organisation and Architecture',
    );
    expect(inferTestSubject('MT-03 | Subject Test', 'Milestone Mocks')).toBe(
      'Milestone Mocks',
    );

    // Formula keywords take precedence over Silly keywords
    expect(inferBlunderErrorType('Duality property sign')).toBe('Formula');
    expect(inferBlunderErrorType('Arithmetic sign slip in KVL')).toBe('Silly');
    expect(inferBlunderErrorType('Unrecognized concept gap', 3, 1)).toBe('Silly');
    expect(inferBlunderErrorType('Unrecognized concept gap', 1, 3)).toBe('Conceptual');
  });
});
