import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatGuestEventsSummary,
  getPendingGuestMergeEvents,
  getPendingGuestMergeItems,
  mapAuthError,
  resolveGuestPairConsent,
  resolveGuestWorkConsent,
  startStudyEventSync,
  type CloudSyncStatus,
  type FirestoreSyncDriver,
  type StoredRemoteStudyDoc,
} from '@/data/firestore/cloud-sync';
import {
  getFirebaseConfig,
  getFirebaseServices,
  hasFirebaseConfig,
  resetFirebaseServicesForTesting,
} from '@/data/firestore/firebase-client';
import {
  clearUserLocalCaches,
  getStoredDeviceLayout,
  getStoredDeviceTheme,
  setStoredDeviceLayout,
  setStoredDeviceTheme,
} from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { TrackStudyEvent } from '@/domain/types';

describe('cloud-sync & gated Firebase auth client', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    resetFirebaseServicesForTesting();
    storageAdapter.deleteAccountData();
  });

  it('stays disabled offline with zero network services when VITE_FIREBASE_* env vars are absent', async () => {
    expect(hasFirebaseConfig()).toBe(false);
    expect(getFirebaseConfig()).toBeNull();
    await expect(getFirebaseServices()).resolves.toBeNull();
  });

  it('maps Firebase auth error codes to readable user guidance', () => {
    expect(mapAuthError({ code: 'auth/invalid-credential' })).toMatch(/did not match/i);
    expect(mapAuthError({ code: 'auth/email-already-in-use' })).toMatch(/already exists/i);
    expect(mapAuthError({ code: 'auth/weak-password' })).toMatch(/6 characters/i);
    expect(mapAuthError({ code: 'auth/popup-closed-by-user' })).toMatch(/closed before finishing/i);
  });

  it('paginates remote studyEvents incrementally, validates doc ID match, and batches uploads in chunks of 40', async () => {
    // Seed 45 local track events (> 1 Firestore transaction batch)
    for (let i = 0; i < 45; i++) {
      storageAdapter.incrementSharedTopicRevision(`topic-${i}`);
    }

    const remoteEvent: TrackStudyEvent = {
      id: 'remote-study-1',
      at: '2026-11-10T08:00:00.000Z',
      change: { kind: 'study', topic: 'algebra', state: 'Studied' },
    };

    const batchSizes: number[] = [];
    const uploadedIds: string[] = [];
    const seenCursors: unknown[] = [];
    let fetchCount = 0;

    const mockDriver: FirestoreSyncDriver = {
      currentUid: () => 'user-123',
      async fetchRemoteDocsAfter(_uid, cursor) {
        fetchCount += 1;
        seenCursors.push(cursor);
        if (fetchCount === 1) {
          return [
            {
              id: remoteEvent.id,
              body: JSON.stringify(remoteEvent),
              receivedAt: 1001,
            },
          ];
        }
        return [];
      },
      async commitUploadBatch(_uid, events) {
        batchSizes.push(events.length);
        for (const ev of events) {
          uploadedIds.push(ev.id);
        }
      },
    };

    const statuses: CloudSyncStatus[] = [];
    const handle = startStudyEventSync('user-123', (s) => statuses.push(s), {
      driver: mockDriver,
      pollIntervalMs: 60000,
    });

    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Synced to account');
    });

    // 45 local events uploaded as [40, 5] without re-uploading remoteEvent
    expect(batchSizes).toEqual([40, 5]);
    expect(uploadedIds).toHaveLength(45);
    expect(uploadedIds).not.toContain(remoteEvent.id);
    expect(storageAdapter.getTrackWorkspaceState().studyStates.get('algebra')).toBe('Studied');

    // Second sync passes the last receivedAt cursor (1001)
    await handle.triggerSync();
    expect(seenCursors).toEqual([undefined, 1001]);

    handle.stop();
  });

  it('pauses cleanly with Retry message if remote record id fails integrity check', async () => {
    const tamperedDoc: StoredRemoteStudyDoc = {
      id: 'doc-id-a',
      body: JSON.stringify({
        id: 'mismatched-id-b',
        at: '2026-11-10T08:00:00.000Z',
        change: { kind: 'study', topic: 'algebra', state: 'Studied' },
      }),
      receivedAt: 2001,
    };

    const statuses: CloudSyncStatus[] = [];
    const handle = startStudyEventSync(
      'user-tamper',
      (s) => statuses.push(s),
      {
        driver: {
          currentUid: () => 'user-tamper',
          fetchRemoteDocsAfter: async () => [tamperedDoc],
          commitUploadBatch: async () => {},
        },
        pollIntervalMs: 60000,
      },
    );

    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Saved on device · sync paused. Retry in Settings.');
    });

    handle.stop();
  });

  it('handles Guest Work Merge consent (Add to account vs Leave on device) and clears consent keys on cache wipe', async () => {
    setStoredDeviceTheme('swiss-tear-sheet');
    setStoredDeviceLayout('card');

    const guestEv = storageAdapter.setSharedTopicState('algebra', 'Studying');
    const declinedEv = storageAdapter.setSharedTopicState('calculus', 'Studied');

    const pendingBefore = getPendingGuestMergeEvents('acct-1');
    expect(pendingBefore.map((e) => e.id)).toEqual([guestEv.id, declinedEv.id]);
    expect(formatGuestEventsSummary(pendingBefore)).toContain('2 study updates');

    // User approves only guestEv, leaves declinedEv on device
    resolveGuestWorkConsent('acct-1', [guestEv], true);
    resolveGuestWorkConsent('acct-1', [declinedEv], false);
    expect(getPendingGuestMergeEvents('acct-1')).toEqual([]);

    const uploadedIds: string[] = [];
    const statuses: CloudSyncStatus[] = [];
    const handle = startStudyEventSync('acct-1', (s) => statuses.push(s), {
      driver: {
        currentUid: () => 'acct-1',
        fetchRemoteDocsAfter: async () => [],
        commitUploadBatch: async (_uid, events) => {
          uploadedIds.push(...events.map((e) => e.id));
        },
      },
      pollIntervalMs: 60000,
    });

    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Synced to account');
    });

    // Declined guest event MUST NOT be uploaded to Firestore
    expect(uploadedIds).toContain(guestEv.id);
    expect(uploadedIds).not.toContain(declinedEv.id);
    handle.stop();

    // Clearing user local caches removes account consent keys while preserving device theme/layout
    clearUserLocalCaches();
    expect(window.localStorage.getItem('polaris.consent.account.acct-1')).toBeNull();
    expect(getStoredDeviceTheme()).toBe('swiss-tear-sheet');
    expect(getStoredDeviceLayout()).toBe('card');
  });

  it('Check 5: identifies paired (Mock + Flag) guest consent, respects Decline across second device, and uploads ONLY confirmed pair across interrupted sync leaving unrelated guest work on device', async () => {
    // 1. Guest profile creates Mock M1 + Study S1 and declines both at first sign-in
    const m1Rec = storageAdapter.addOutsidePracticeLog({
      exam: 'rrb-je',
      stage: 'CBT 1',
      label: 'Guest RRB Mock M1',
      date: '2026-12-01',
      type: 'Mock',
      count: 100,
      score: 71,
      max: 100,
    });
    const s1Ev = storageAdapter.setSharedTopicState('algebra', 'Studied');
    const m1Ev = storageAdapter.getTrackEvents().find((e) => e.id === m1Rec.id)!;

    resolveGuestWorkConsent('acct-pair-1', getPendingGuestMergeEvents('acct-pair-1'), false);
    expect(getPendingGuestMergeItems('acct-pair-1').pairs).toEqual([]);
    expect(getPendingGuestMergeItems('acct-pair-1').standalone).toEqual([]);

    // 2. Later while signed out, guest flags Q7 on previously-kept M1
    const flagQ7 = storageAdapter.addQuestionFlag({
      sourceKind: 'outside-practice',
      sourceId: m1Ev.id,
      sourceLabel: 'Guest RRB Mock M1',
      exam: 'rrb-je',
      questionRef: 'Q7',
      note: 'Check sign in BJT current mirror',
    });

    // Next sign-in: pair (M1 + Q7) is identified together; unrelated declined S1 stays out
    const pendingDecline = getPendingGuestMergeItems('acct-pair-1');
    expect(pendingDecline.pairs).toHaveLength(1);
    expect(pendingDecline.pairs[0]?.parentEvent.id).toBe(m1Ev.id);
    expect(pendingDecline.pairs[0]?.flagEvent.id).toBe(flagQ7.id);
    expect(pendingDecline.standalone).toEqual([]);

    // Decline the pair -> neither M1, Q7, nor S1 reaches second device
    const remoteStoreDeclined: TrackStudyEvent[] = [];
    resolveGuestPairConsent('acct-pair-1', pendingDecline.pairs[0]!, false);
    const syncDeclined = startStudyEventSync('acct-pair-1', () => {}, {
      driver: {
        currentUid: () => 'acct-pair-1',
        fetchRemoteDocsAfter: async () => [],
        commitUploadBatch: async (_uid, batch) => {
          remoteStoreDeclined.push(...batch);
        },
      },
      pollIntervalMs: 60000,
    });
    await vi.waitFor(() => {
      expect(getPendingGuestMergeItems('acct-pair-1').pairs).toEqual([]);
    });
    await syncDeclined.triggerSync();
    syncDeclined.stop();
    expect(remoteStoreDeclined).toEqual([]);
    expect(remoteStoreDeclined).not.toContainEqual(s1Ev);

    // 3. Repeat on a clean guest profile with CONFIRMATION + interrupted sync -> retry
    storageAdapter.deleteAccountData();
    const m2Rec = storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: 'EC paper',
      label: 'Guest GATE Mock M2',
      date: '2026-12-02',
      type: 'Mock',
      count: 65,
      score: 54,
      max: 100,
    });
    const s2Ev = storageAdapter.setSharedTopicState('calculus', 'Studying');
    const m2Ev = storageAdapter.getTrackEvents().find((e) => e.id === m2Rec.id)!;

    // Leave M2 and S2 on device during sign-in #1
    resolveGuestWorkConsent('acct-pair-2', getPendingGuestMergeEvents('acct-pair-2'), false);

    // Flag Q7 against kept M2 later
    const flag2 = storageAdapter.addQuestionFlag({
      sourceKind: 'outside-practice',
      sourceId: m2Ev.id,
      sourceLabel: 'Guest GATE Mock M2',
      exam: 'gate-ec',
      questionRef: 'Q7',
    });

    const pendingApprove = getPendingGuestMergeItems('acct-pair-2');
    expect(pendingApprove.pairs).toHaveLength(1);

    // Confirm ONLY the pair (M2 + Q7)
    resolveGuestPairConsent('acct-pair-2', pendingApprove.pairs[0]!, true);

    // First sync attempt is interrupted (Firestore commit throws); retry succeeds cleanly
    let failNextCommit = true;
    const remoteDeviceTwoDocs: TrackStudyEvent[] = [];
    const statuses: CloudSyncStatus[] = [];

    const syncApprove = startStudyEventSync('acct-pair-2', (s) => statuses.push(s), {
      driver: {
        currentUid: () => 'acct-pair-2',
        fetchRemoteDocsAfter: async () => [],
        commitUploadBatch: async (_uid, batch) => {
          if (failNextCommit) {
            failNextCommit = false;
            throw new Error('Network interrupted mid-sync');
          }
          remoteDeviceTwoDocs.push(...batch);
        },
      },
      pollIntervalMs: 60000,
    });

    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Saved on device · sync paused. Retry in Settings.');
    });
    expect(remoteDeviceTwoDocs).toEqual([]);

    // Retry sync -> exactly M2 and its flag Q7 arrive; S2 remains local-only on device #1
    await syncApprove.triggerSync();
    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Synced to account');
    });
    syncApprove.stop();

    const arrivedIds = remoteDeviceTwoDocs.map((e) => e.id).sort();
    expect(arrivedIds).toEqual([flag2.id, m2Ev.id].sort());
    expect(arrivedIds).not.toContain(s2Ev.id);
    // S2 still lives locally on device #1
    expect(storageAdapter.getTrackWorkspaceState().studyStates.get('calculus')).toBe('Studying');
  });

  it('Check 6 (Habits sync): declines guest habit transfer without leaking to second device, retries interrupted transfer once, and keeps declined work local', async () => {
    // 1. Device 1 guest creates Habit H1 + Checkin C1 + declined Study S1
    const h1Ev = storageAdapter.createHabit({
      title: 'Read beyond the syllabus',
      habitKind: 'manual',
      templateId: 'read-beyond-syllabus',
      scheduleMode: 'custom',
      customWeekdays: [0, 1, 2, 3, 4, 5, 6],
      startedDate: '2026-12-01',
    });
    const h1Id = h1Ev.change.kind === 'habitCreate' ? h1Ev.change.habitId : '';
    const c1Ev = storageAdapter.setHabitCheckin(h1Id, '2026-12-01', true);
    const localOnlyEv = storageAdapter.setSharedTopicState('algebra', 'Studying');

    const pendingGuest1 = getPendingGuestMergeItems('hab-acct-1');
    expect(formatGuestEventsSummary(pendingGuest1.standalone)).toContain('1 habit update');
    expect(formatGuestEventsSummary(pendingGuest1.standalone)).toContain('1 habit check-in');

    // Decline guest transfer at sign-in
    resolveGuestWorkConsent('hab-acct-1', pendingGuest1.standalone, false);
    const deviceTwoStore: TrackStudyEvent[] = [];
    const syncDeclined = startStudyEventSync('hab-acct-1', () => {}, {
      driver: {
        currentUid: () => 'hab-acct-1',
        fetchRemoteDocsAfter: async () => [],
        commitUploadBatch: async (_uid, batch) => {
          deviceTwoStore.push(...batch);
        },
      },
      pollIntervalMs: 60000,
    });
    await syncDeclined.triggerSync();
    syncDeclined.stop();
    expect(deviceTwoStore).toEqual([]);

    // Later while signed out, check off Tuesday on previously kept H1 -> paired cleanly together
    const c2Ev = storageAdapter.setHabitCheckin(h1Id, '2026-12-02', true);
    const pendingFollowup = getPendingGuestMergeItems('hab-acct-1');
    expect(pendingFollowup.pairs).toHaveLength(1);
    expect(pendingFollowup.pairs[0]?.pairKind).toBe('habit-parent');
    expect(pendingFollowup.pairs[0]?.events.map((e) => e.id).sort()).toEqual(
      [c2Ev.id, h1Ev.id].sort(),
    );

    // 2. Separate clean transfer with approved habit + check-in, declined unrelated work, and interrupted commit retry
    storageAdapter.deleteAccountData();
    const h2Ev = storageAdapter.createHabit({
      title: 'Exam practice',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 5,
      templateId: 'exam-practice',
      scheduleMode: 'study-plan',
      startedDate: '2026-12-01',
    });
    const h2Id = h2Ev.change.kind === 'habitCreate' ? h2Ev.change.habitId : '';
    const manualEv = storageAdapter.createHabit({
      title: 'Recall a concept',
      habitKind: 'manual',
      templateId: 'recall-concept',
      scheduleMode: 'custom',
      customWeekdays: [0, 1, 2, 3, 4, 5, 6],
      startedDate: '2026-12-01',
    });
    const mId = manualEv.change.kind === 'habitCreate' ? manualEv.change.habitId : '';
    const chk2Ev = storageAdapter.setHabitCheckin(mId, '2026-12-01', true);
    const unrelatedDeclinedEv = storageAdapter.setSharedTopicState('calculus', 'Studied');

    resolveGuestWorkConsent('hab-acct-2', [manualEv, chk2Ev], true);
    resolveGuestWorkConsent('hab-acct-2', [h2Ev, unrelatedDeclinedEv], false);
    void h2Id;
    void localOnlyEv;
    void c1Ev;

    let shouldInterrupt = true;
    const remoteAccountDocs: TrackStudyEvent[] = [];
    const statuses: CloudSyncStatus[] = [];

    const syncApprove = startStudyEventSync('hab-acct-2', (s) => statuses.push(s), {
      driver: {
        currentUid: () => 'hab-acct-2',
        fetchRemoteDocsAfter: async () => [],
        commitUploadBatch: async (_uid, batch) => {
          if (shouldInterrupt) {
            shouldInterrupt = false;
            throw new Error('Network dropped mid-upload');
          }
          remoteAccountDocs.push(...batch);
        },
      },
      pollIntervalMs: 60000,
    });

    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Saved on device · sync paused. Retry in Settings.');
    });
    expect(remoteAccountDocs).toEqual([]);

    // Reconnect and trigger retry -> approved habit + check-in arrive exactly once; declined stays local
    await syncApprove.triggerSync();
    await vi.waitFor(() => {
      expect(statuses.at(-1)).toBe('Synced to account');
    });
    await syncApprove.triggerSync();
    syncApprove.stop();

    const arrived = remoteAccountDocs.map((e) => e.id).sort();
    expect(arrived).toEqual([chk2Ev.id, manualEv.id].sort());
    expect(arrived).not.toContain(unrelatedDeclinedEv.id);
    expect(arrived).not.toContain(h2Ev.id);
    expect(storageAdapter.getTrackWorkspaceState().studyStates.get('calculus')).toBe('Studied');
  });
});
