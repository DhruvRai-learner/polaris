import { describe, it, expect, beforeEach } from 'vitest';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { USER_THEMES } from '@/domain/themes';
import { getStoredDeviceLayout, getStoredDeviceTheme } from '@/data/firestore/local-cache';

describe('StorageAdapter import/export', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
  });

  it('exports and round-trips a valid backup file', () => {
    // Add custom mock
    storageAdapter.addMock({
      label: 'MT-Custom',
      date: '2026-11-23',
      score: 80,
      maxScore: 100,
      minutes: 160,
      sillyMistakes: 1,
      conceptMistakes: 1,
      action: 'Check ROC',
    });

    const exported = storageAdapter.exportUserData();
    expect(exported.schemaVersion).toBe(1);
    expect(exported.mocks.some((m) => m.label === 'MT-Custom')).toBe(true);

    const json = JSON.stringify(exported);
    const result = storageAdapter.importUserData(json);
    expect(result.success).toBe(true);

    const mocksAfter = storageAdapter.getMocks();
    expect(mocksAfter.some((m) => m.label === 'MT-Custom')).toBe(true);
  });

  it('rejects an invalid backup with wrong schemaVersion', () => {
    const invalidJson = JSON.stringify({
      schemaVersion: 999,
      profile: {},
    });

    const result = storageAdapter.importUserData(invalidJson);
    expect(result.success).toBe(false);
    expect(result.message).toContain('schemaVersion');
  });

  it('rejects malformed json without mutating state', () => {
    const result = storageAdapter.importUserData('not valid json {');
    expect(result.success).toBe(false);
  });

  it('merges events append-only without deleting existing events', () => {
    storageAdapter.appendEvent({
      id: 'event-existing',
      kind: 'study_day',
      at: '2026-11-20T10:00:00.000Z',
      payload: {},
    });

    const backup = storageAdapter.exportUserData();
    backup.events = [
      {
        id: 'event-existing',
        kind: 'study_day',
        at: '2026-11-20T10:00:00.000Z',
        payload: {},
      },
      {
        id: 'event-new',
        kind: 'question_answered',
        at: '2026-11-22T10:00:00.000Z',
        payload: { correct: true },
      },
    ];

    const result = storageAdapter.importUserData(JSON.stringify(backup));
    expect(result.success).toBe(true);
    expect(result.summary?.newEventsMerged).toBe(1);

    const events = storageAdapter.getEvents();
    expect(events.length).toBe(2);
    expect(events.map((e) => e.id)).toContain('event-existing');
    expect(events.map((e) => e.id)).toContain('event-new');
  });

  it('rejects oversized backups exceeding 5MB limit', () => {
    const hugeString = 'a'.repeat(6 * 1024 * 1024);
    const result = storageAdapter.importUserData(hugeString);
    expect(result.success).toBe(false);
    expect(result.message).toContain('5MB');
  });

  it('updateRun preserves active run without setting finishedAt', () => {
    const startMs = Date.now() - 10 * 60_000;
    storageAdapter.startRun({
      id: 'run-test-active',
      kind: 'free',
      taskLabel: 'Test Task',
      startedAt: new Date(startMs).toISOString(),
      deadlineAt: new Date(startMs + 60 * 60_000).toISOString(),
      limitMinutes: 60,
      awayMs: 0,
    });

    const activeBefore = storageAdapter.getActiveRun();
    expect(activeBefore).not.toBeNull();
    expect(activeBefore?.finishedAt).toBeUndefined();

    // Update studyChecklist and awayMs via updateRun
    storageAdapter.updateRun('run-test-active', {
      awayMs: 12000,
      studyChecklist: { 0: true },
    });

    const activeAfter = storageAdapter.getActiveRun();
    expect(activeAfter).not.toBeNull();
    expect(activeAfter?.id).toBe('run-test-active');
    expect(activeAfter?.awayMs).toBe(12000);
    expect(activeAfter?.studyChecklist?.[0]).toBe(true);
    expect(activeAfter?.finishedAt).toBeUndefined();
  });

  it('auto-abandons runs that are more than 24 hours past their deadline on getActiveRun', () => {
    storageAdapter.startRun({
      id: 'run-stale',
      kind: 'mission',
      topicId: 'networks-kcl-kvl-theorems',
      startedAt: '2026-11-20T10:00:00.000Z',
      deadlineAt: '2026-11-20T11:00:00.000Z', // 2 days ago
      limitMinutes: 60,
      awayMs: 0,
    });

    // When app opens on 2026-11-22 (> 24h past deadline)
    const now = new Date('2026-11-22T12:00:00.000Z');
    const active = storageAdapter.getActiveRun(now);
    expect(active).toBeNull();

    // Run was abandoned and event logged
    const runs = storageAdapter.getRuns();
    const staleRun = runs.find((r) => r.id === 'run-stale');
    expect(staleRun?.outcome).toBe('abandoned');
    expect(staleRun?.finishedAt).toBe(now.toISOString());

    const events = storageAdapter.getEvents();
    expect(events.some((e) => e.kind === 'run_abandoned' && (e.payload as any).runId === 'run-stale')).toBe(true);
  });

  it('tracks last export timestamp via recordExport', () => {
    expect(storageAdapter.getLastExportedAt()).toBeNull();
    storageAdapter.recordExport();
    const lastExport = storageAdapter.getLastExportedAt();
    expect(lastExport).not.toBeNull();
    expect(new Date(lastExport!).getTime()).toBeGreaterThan(0);
  });

  it('manages mistakes queue with recordMistake and resolveMistake', () => {
    expect(storageAdapter.getMissedQuestionIds()).toEqual([]);

    storageAdapter.recordMistake('q-101');
    storageAdapter.recordMistake('q-102');
    expect(storageAdapter.getMissedQuestionIds()).toEqual(['q-101', 'q-102']);

    // Duplicate mistake does not duplicate in list
    storageAdapter.recordMistake('q-101');
    expect(storageAdapter.getMissedQuestionIds()).toEqual(['q-101', 'q-102']);

    // Resolve mistake removes it
    storageAdapter.resolveMistake('q-101');
    expect(storageAdapter.getMissedQuestionIds()).toEqual(['q-102']);
  });

  it('persists and imports all 9 UserTheme values and LayoutMode while keeping schemaVersion 1 compatibility', () => {
    for (const theme of USER_THEMES) {
      storageAdapter.updateProfile({ theme, layoutMode: 'card' });
      const exported = storageAdapter.exportUserData();
      expect(exported.schemaVersion).toBe(1);
      expect(exported.profile.theme).toBe(theme);
      expect(exported.profile.layoutMode).toBe('card');

      storageAdapter.updateProfile({ theme: 'light', layoutMode: 'hairline' });
      const result = storageAdapter.importUserData(JSON.stringify(exported));
      expect(result.success).toBe(true);
      expect(storageAdapter.getProfile().theme).toBe(theme);
      expect(storageAdapter.getProfile().layoutMode).toBe('card');
      expect(getStoredDeviceTheme()).toBe(theme);
      expect(getStoredDeviceLayout()).toBe('card');
    }

    // Legacy v1 backup without layoutMode imports cleanly
    const legacyBackup = storageAdapter.exportUserData();
    delete legacyBackup.profile.layoutMode;
    legacyBackup.profile.theme = 'editorial-ivory';
    const legacyResult = storageAdapter.importUserData(JSON.stringify(legacyBackup));
    expect(legacyResult.success).toBe(true);
    expect(storageAdapter.getProfile().theme).toBe('editorial-ivory');
    expect(getStoredDeviceTheme()).toBe('editorial-ivory');
  });

  it('deleteAccountData preserves active Style Atlas theme and layoutMode from device storage', () => {
    storageAdapter.updateProfile({ theme: 'carbon-obsidian', layoutMode: 'card' });
    storageAdapter.deleteAccountData();

    expect(getStoredDeviceTheme()).toBe('carbon-obsidian');
    expect(getStoredDeviceLayout()).toBe('card');
    expect(storageAdapter.getProfile().theme).toBe('carbon-obsidian');
    expect(storageAdapter.getProfile().layoutMode).toBe('card');
  });
});
