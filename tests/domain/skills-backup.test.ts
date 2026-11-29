import { describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  mergeEventsById,
  validateBackupJson,
} from '@/domain/backup';
import type { SkillEvent } from '@/domain/types';

describe('backup validation and event merge', () => {
  it('rejects wrong schemaVersion and invalid JSON', () => {
    expect(validateBackupJson('not json').ok).toBe(false);
    expect(validateBackupJson(JSON.stringify({ schemaVersion: 99 })).ok).toBe(false);
  });

  it('rejects oversized backups exceeding 5MB limit', () => {
    const huge = 'a'.repeat(5 * 1024 * 1024 + 1);
    const res = validateBackupJson(huge);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('5 MB');
    }
  });

  it('validates a complete bundle and merges events by id without duplicates', () => {
    const payload = JSON.stringify({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: '2026-11-22T00:00:00Z',
      targets: {},
      topicProgress: {},
      mocks: [],
      attempts: [],
      runs: [],
      events: [{ id: 'ev1', kind: 'study_day', at: '2026-11-22T00:00:00Z', payload: {} }],
    });
    const res = validateBackupJson(payload);
    expect(res.ok).toBe(true);

    const merged = mergeEventsById(
      [{ id: 'ev1', kind: 'study_day', at: '2026-11-22T00:00:00Z', payload: {} }] as SkillEvent[],
      [
        { id: 'ev1', kind: 'study_day', at: '2026-11-22T00:00:00Z', payload: {} },
        { id: 'ev2', kind: 'study_day', at: '2026-11-23T00:00:00Z', payload: {} },
      ] as SkillEvent[],
    );
    expect(merged.map((e: SkillEvent) => e.id)).toEqual(['ev1', 'ev2']);
  });
});
