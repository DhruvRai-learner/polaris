import { beforeEach, describe, expect, it } from 'vitest';
import {
  convertV1ToTrackEvents,
  mergeTrackEventsById,
  validateBackupJson,
} from '@/domain/backup';
import { deriveTrackWorkspaceState } from '@/domain/exam-tracks';
import { contentLoader } from '@/data/content/loader';
import { getStoredDeviceLayout, getStoredDeviceTheme, setStoredDeviceLayout, setStoredDeviceTheme } from '@/data/firestore/local-cache';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { PolarisExportData, PolarisV2BackupData, TrackStudyEvent } from '@/domain/types';

describe('schemaVersion 2 backup migration & multi-track storage adapter', () => {
  beforeEach(() => {
    storageAdapter.deleteAccountData();
  });

  it('validates schemaVersion 2 backups and rejects malformed v2 payloads', () => {
    const validV2: PolarisV2BackupData = {
      schemaVersion: 2,
      events: [
        {
          id: 'ev-1',
          at: '2026-10-01T10:00:00.000Z',
          change: { kind: 'select', exam: 'isro-sc', active: true },
        },
        {
          id: 'ev-2',
          at: '2026-10-01T10:05:00.000Z',
          change: { kind: 'study', topic: 'algebra', state: 'Studied' },
        },
        {
          id: 'ev-3',
          at: '2026-10-01T10:10:00.000Z',
          change: {
            kind: 'practice',
            exam: 'isro-sc',
            stage: 'Written Test',
            label: 'ISRO SC 2022 Set',
            date: '2026-10-01',
            type: 'Questions',
            count: 25,
            correct: 20,
            topic: 'algebra',
          },
        },
      ],
    };

    const okRes = validateBackupJson(JSON.stringify(validV2));
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.schemaVersion).toBe(2);
      if (okRes.schemaVersion === 2) {
        expect(okRes.v2Bundle.events).toHaveLength(3);
      }
      expect(okRes.summary.topics).toBe(1);
      expect(okRes.summary.mocks).toBe(1);
      expect(okRes.summary.trackEvents).toBe(3);
    }

    const badV2 = validateBackupJson(
      JSON.stringify({
        schemaVersion: 2,
        events: [
          {
            id: 'bad-1',
            at: '2026-10-01T10:00:00.000Z',
            change: { kind: 'select', exam: 'unknown-exam', active: true },
          },
        ],
      }),
    );
    expect(badV2.ok).toBe(false);
    if (!badV2.ok) {
      expect(badV2.error).toContain('Unsupported or invalid backup schema version 2');
    }
  });

  it('validates v1 backups with optional selectedTrackIds and trackEvents', () => {
    const exported = storageAdapter.exportUserData();
    exported.selectedTrackIds = ['gate-ec', 'barc'];
    exported.trackEvents = [
      {
        id: 'ev-select-barc',
        at: '2026-10-02T09:00:00.000Z',
        change: { kind: 'select', exam: 'barc', active: true },
      },
    ];

    const okRes = validateBackupJson(JSON.stringify(exported));
    expect(okRes.ok).toBe(true);
    if (okRes.ok && okRes.schemaVersion === 1) {
      expect(okRes.summary.trackEvents).toBe(1);
    }

    const badTrack = validateBackupJson(
      JSON.stringify({
        ...exported,
        selectedTrackIds: ['gate-ec', 'bogus-track'],
      }),
    );
    expect(badTrack.ok).toBe(false);
    if (!badTrack.ok) {
      expect(badTrack.error).toContain('selectedTrackIds');
    }
  });

  it('converts v1 data to deterministic v2 events with chunked legacy archives', () => {
    const catalog = contentLoader.getExamTracksCatalog();
    const base = storageAdapter.exportUserData();
    const longNote = 'N'.repeat(45000);
    const v1: PolarisExportData = {
      ...base,
      profile: {
        ...base.profile,
        activeExamIds: ['gate-ece', 'rrb-je-ece', 'ssc-je'],
      },
      topicProgress: {
        'eng-math-linear-algebra': {
          topicId: 'eng-math-linear-algebra',
          lecturesDone: 4,
          revisions: { r1: true, r2: false, r3: false },
          formulaStatus: 'Updated',
          confidence: 5,
          status: 'mastered',
          notes: longNote,
          externalPyqAttempted: 30,
          externalPyqCorrect: 24,
          updatedAt: '2026-10-03T12:00:00.000Z',
        },
      },
    };
    delete v1.trackEvents;

    const converted = convertV1ToTrackEvents(v1, catalog);
    const convertedAgain = convertV1ToTrackEvents(v1, catalog);
    expect(converted.map((e) => e.id)).toEqual(convertedAgain.map((e) => e.id));

    const workspace = deriveTrackWorkspaceState(catalog, converted, ['gate-ec']);
    expect(workspace.selectedTracks).toEqual(['gate-ec', 'rrb-je', 'ssc-telecom']);
    expect(workspace.studyStates.get('algebra')).toBe('Studied');
    expect(workspace.practice.length).toBeGreaterThanOrEqual(1);
    expect(workspace.practice[0]?.count).toBe(30);
    expect(workspace.practice[0]?.correct).toBe(24);

    // Multi-chunk legacy archive reassembles back to exact serialized topicProgress JSON
    const topicProgressEntry = [...workspace.legacyArchives.entries()].find(([k]) =>
      k.startsWith('topicProgress / '),
    );
    expect(topicProgressEntry).toBeDefined();
    expect(JSON.parse(topicProgressEntry![1])).toEqual(v1.topicProgress);
    const legacyEvents = converted.filter((e) => e.change.kind === 'legacy');
    expect(legacyEvents.some((e) => e.change.kind === 'legacy' && e.change.part === 1)).toBe(true);
    for (const ev of legacyEvents) {
      if (ev.change.kind === 'legacy') {
        expect(ev.change.value.length).toBeLessThanOrEqual(40000);
      }
    }
  });

  it('syncs selected tracks with legacy activeExamIds and keeps crosswalk study states bidirectional', () => {
    storageAdapter.setTrackSelected('drdo-b', true);
    expect(storageAdapter.getSelectedTrackIds()).toEqual(['gate-ec', 'drdo-b']);
    expect(storageAdapter.getProfile().activeExamIds).toContain('drdo-b');

    storageAdapter.setTrackSelected('rrb-je', true);
    expect(storageAdapter.getProfile().activeExamIds).toContain('rrb-je-ece');

    // GATE -> Shared crosswalk sync
    storageAdapter.updateProgress('eng-math-linear-algebra', { status: 'mastered' });
    expect(storageAdapter.getTrackWorkspaceState().studyStates.get('algebra')).toBe('Studied');

    // Shared study changes must not revoke an explicit exam mastery decision.
    storageAdapter.setSharedTopicState('algebra', 'Studying');
    expect(storageAdapter.getProgress('eng-math-linear-algebra')?.status).toBe('mastered');
    storageAdapter.decideMastery('gate-ec','algebra','auto');
    expect(storageAdapter.getProgress('eng-math-linear-algebra')?.status).toBe('in-progress');

    // v2 import merges without deleting existing events and updates GATE topicProgress
    const v2Incoming: PolarisV2BackupData = {
      schemaVersion: 2,
      events: [
        {
          id: 'import-ev-1',
          at: '2026-11-01T10:00:00.000Z',
          change: { kind: 'select', exam: 'barc', active: true },
        },
        {
          id: 'import-ev-2',
          at: '2026-11-01T10:05:00.000Z',
          change: { kind: 'study', topic: 'probability', state: 'Studied' },
        },
      ],
    };

    const res = storageAdapter.importUserData(JSON.stringify(v2Incoming));
    expect(res.success).toBe(true);
    expect(storageAdapter.getSelectedTrackIds()).toContain('barc');
    expect(storageAdapter.getProgress('eng-math-probability-statistics')?.status).toBe('in-progress');

    const exportedV2 = storageAdapter.exportV2EventsBackup();
    expect(exportedV2.schemaVersion).toBe(2);
    expect(exportedV2.events.some((e) => e.id === 'import-ev-1')).toBe(true);
  });

  it('supports checklist customization (add, rename, split, hide/restore) and revision bumps', () => {
    const addEvents = storageAdapter.customizeSharedTopic({
      action: 'add',
      exam: 'upsc-ese',
      name: 'Satellite Microwave Links',
    });
    expect(addEvents).toHaveLength(1);
    const addedChange = addEvents[0]!.change;
    expect(addedChange.kind).toBe('topic');
    if (addedChange.kind !== 'topic') return;

    const customId = addedChange.topic;
    storageAdapter.setSharedTopicState(customId, 'Studying');
    storageAdapter.incrementSharedTopicRevision(customId);
    storageAdapter.customizeSharedTopic({
      action: 'rename',
      topicId: customId,
      name: 'Satellite & Radar Links',
    });

    let ws = storageAdapter.getTrackWorkspaceState();
    expect(ws.topics.get(customId)?.name).toBe('Satellite & Radar Links');
    expect(ws.studyStates.get(customId)).toBe('Studying');
    expect(ws.revisions.get(customId)).toBe(1);

    const splitEvents = storageAdapter.customizeSharedTopic({
      action: 'split',
      topicId: customId,
      firstName: 'Uplink Budget',
      secondName: 'Downlink Budget',
    });
    expect(splitEvents).toHaveLength(3); // 2 topics + 1 hide

    ws = storageAdapter.getTrackWorkspaceState();
    expect(ws.hiddenTopicIds.has(customId)).toBe(true);
    const childNames = [...ws.topics.values()]
      .filter((t) => ws.customTopics.get(t.id)?.parent === customId)
      .map((t) => t.name);
    expect(childNames).toEqual(['Uplink Budget', 'Downlink Budget']);

    // Restore hidden parent
    storageAdapter.customizeSharedTopic({ action: 'toggleHide', topicId: customId });
    ws = storageAdapter.getTrackWorkspaceState();
    expect(ws.hiddenTopicIds.has(customId)).toBe(false);
  });

  it('logs outside practice with validation and repairs exam-unassigned records', () => {
    expect(() =>
      storageAdapter.addOutsidePracticeLog({
        exam: null,
        stage: '',
        label: '   ',
        date: '2026-10-05',
        type: 'Questions',
        count: 10,
      }),
    ).toThrow(/source or session name/i);

    expect(() =>
      storageAdapter.addOutsidePracticeLog({
        exam: 'gate-ec',
        stage: '',
        label: 'Invalid accuracy',
        date: '2026-10-05',
        type: 'Questions',
        count: 5,
        correct: 6,
      }),
    ).toThrow(/exceed attempted/i);

    const unassigned = storageAdapter.addOutsidePracticeLog({
      exam: null,
      stage: 'Written Test',
      label: 'NPTEL Signal Set 3',
      date: '2026-10-06',
      type: 'Questions',
      count: 20,
      correct: 17,
      topic: 'algebra',
    });
    expect(unassigned.exam).toBeNull();
    expect(storageAdapter.getTrackWorkspaceState().practice[0]?.exam).toBeNull();

    storageAdapter.assignPracticeExam(unassigned.id, 'isro-sc');
    const ws = storageAdapter.getTrackWorkspaceState();
    expect(ws.selectedTracks).toContain('isro-sc');
    expect(ws.practice.find((r) => r.id === unassigned.id)?.exam).toBe('isro-sc');
  });

  it('preserves device theme/layout across deleteAccountData and merges track events idempotently', () => {
    setStoredDeviceTheme('carbon-obsidian');
    setStoredDeviceLayout('card');
    storageAdapter.setTrackSelected('barc', true);
    storageAdapter.deleteAccountData();

    expect(storageAdapter.getSelectedTrackIds()).toEqual(['gate-ec']);
    expect(storageAdapter.getTrackEvents()).toEqual([]);
    expect(getStoredDeviceTheme()).toBe('carbon-obsidian');
    expect(getStoredDeviceLayout()).toBe('card');

    const a: TrackStudyEvent = {
      id: 'same-id',
      at: '2026-10-01T00:00:00.000Z',
      change: { kind: 'revision', topic: 'algebra' },
    };
    const b: TrackStudyEvent = {
      id: 'same-id',
      at: '2026-10-02T00:00:00.000Z',
      change: { kind: 'revision', topic: 'calculus' },
    };
    const merged = mergeTrackEventsById([a], [b]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.change).toEqual({ kind: 'revision', topic: 'algebra' });
  });

  it('Check 5: restores older backup without practice.topic or mock.exam, upgrades with full-session data, and restores twice identically', () => {
    // 1. Seed older v1 backup lacking `topic` on practice & lacking `exam` on mock
    const olderBackup = {
      schemaVersion: 1,
      exportedAt: '2026-10-01T10:00:00.000Z',
      profile: {
        displayName: 'Legacy Student',
        createdAt: '2026-09-01T00:00:00.000Z',
        activeExamIds: ['gate-ece'],
        theme: 'swiss-tear-sheet',
        schemaVersion: 1,
      },
      targets: {
        'gate-ece': {
          examId: 'gate-ece',
          label: 'GATE EC 2027',
          date: '2027-02-06',
          source: 'student',
          updatedAt: '2026-09-01T00:00:00.000Z',
        },
      },
      topicProgress: {},
      mocks: [
        {
          id: 'old-mock-1',
          label: 'Old Mock Without Exam',
          date: '2026-09-25',
          score: 64,
          maxScore: 100,
          minutes: 180,
          sillyMistakes: 2,
          conceptMistakes: 4,
          action: 'Revise network theorems',
        },
      ],
      runs: [],
      attempts: [],
      events: [],
      trackEvents: [
        {
          id: 'old-prac-no-topic',
          at: '2026-09-26T09:00:00.000Z',
          change: {
            kind: 'practice',
            exam: 'rrb-je',
            stage: 'CBT 2',
            label: 'Old Workbook Set (no topic)',
            date: '2026-09-26',
            type: 'Questions',
            count: 25,
          },
        },
      ],
    };

    const resOld = storageAdapter.importUserData(JSON.stringify(olderBackup));
    if (!resOld.success) {
      throw new Error(`Older backup import rejected: ${resOld.message}`);
    }
    expect(resOld.success).toBe(true);
    expect(storageAdapter.getMocks()[0]?.exam).toBeUndefined();
    expect(
      storageAdapter.getTrackWorkspaceState().practice.find((p) => p.id === 'old-prac-no-topic')?.topic,
    ).toBeUndefined();

    // 2. Upgrade tracker with full-session records: milestone, availability, booking, studySession, rev+undo, flag+review+retry
    storageAdapter.saveMilestone({
      exam: 'rrb-je',
      kind: 'mock',
      label: 'RRB Mock Dec',
      date: '2026-12-20',
    });
    storageAdapter.setWeeklyAvailability({ 0: 0, 1: 75, 2: 75, 3: 60, 4: 75, 5: 60, 6: 90 });
    storageAdapter.confirmStudyScheduleDraft([
      {
        id: 'bk-upg-1',
        at: '2026-12-04T08:00:00.000Z',
        date: '2026-12-07',
        plannedMinutes: 75,
        reasonKind: 'shared-topic',
        label: 'Study shared topic: Number systems and Boolean algebra',
        topicId: 'boolean',
        status: 'confirmed',
      },
    ]);
    storageAdapter.completeStudySession({
      date: '2026-12-07',
      minutes: 75,
      label: 'Study shared topic: Number systems and Boolean algebra',
      bookingId: 'bk-upg-1',
      topicId: 'boolean',
      markTopicState: 'Studying',
      runId: 'run-upg-1',
    });
    storageAdapter.incrementSharedTopicRevision('boolean');
    storageAdapter.incrementSharedTopicRevision('boolean');
    storageAdapter.undoLatestSharedTopicRevision('boolean');

    const flag = storageAdapter.addQuestionFlag({
      sourceKind: 'mock-log',
      sourceId: 'old-mock-1',
      sourceLabel: 'Old Mock Without Exam',
      exam: 'rrb-je',
      topic: 'boolean',
      questionRef: 'Q7',
      note: 'Careful with signed overflow',
    });
    storageAdapter.setFlagReviewed(flag.id, true);
    const retry = storageAdapter.logFlagRetry({
      flagId: flag.id,
      date: '2026-12-04',
      count: 1,
      correct: 1,
      label: 'Retry Q7 (Old Mock)',
    });

    const exportedJson = JSON.stringify(storageAdapter.exportUserData());
    const exportedV2Json = JSON.stringify(storageAdapter.exportV2EventsBackup());

    const expectedSnapshot = () => {
      const ws = storageAdapter.getTrackWorkspaceState();
      const mocks = storageAdapter.getMocks();
      return {
        mockCount: mocks.length,
        mockScore: mocks[0]?.score,
        mockDate: mocks[0]?.date,
        milestoneCount: ws.milestones.length,
        bookingStatus: ws.bookings.find((b) => b.id === 'bk-upg-1')?.status,
        bookingLoggedMins: ws.bookings.find((b) => b.id === 'bk-upg-1')?.loggedMinutes,
        sessionMinutes: ws.studySessions.reduce((acc, s) => acc + s.minutes, 0),
        booleanRevs: ws.revisions.get('boolean'),
        flagSourceId: ws.flags.get(flag.id)?.sourceId,
        flagReviewed: ws.flags.get(flag.id)?.reviewed,
        retryIds: ws.flags.get(flag.id)?.retryRecordIds,
        retryLink: ws.practice.find((p) => p.id === retry.id)?.retryOfFlagId,
        practiceCount: ws.practice.length,
      };
    };

    const before = expectedSnapshot();

    // 3. Wipe and restore twice cleanly -> all counts, dates, minutes, and links MUST agree
    storageAdapter.deleteAccountData();
    expect(storageAdapter.importUserData(exportedJson).success).toBe(true);
    expect(expectedSnapshot()).toEqual(before);

    expect(storageAdapter.importUserData(exportedJson).success).toBe(true);
    expect(storageAdapter.importUserData(exportedV2Json).success).toBe(true);
    expect(expectedSnapshot()).toEqual(before);
  });

  it('Check 6 (Habits): accepts older backups and restores habit schedules, targets, check-ins, and counts idempotently when imported twice', () => {
    // Restore older schema v2 backup lacking any habit events first
    const legacyV2: PolarisV2BackupData = {
      schemaVersion: 2,
      events: [
        {
          id: 'old-avail-1',
          at: '2026-11-20T09:00:00.000Z',
          change: { kind: 'availability', availability: { '1': 60, '2': 60, '3': 60, '4': 60, '5': 60, '0': 0, '6': 0 } },
        },
        {
          id: 'old-rev-1',
          at: '2026-11-20T10:00:00.000Z',
          change: { kind: 'revision', topic: 'algebra' },
        },
      ],
    };
    const oldValidation = validateBackupJson(JSON.stringify(legacyV2));
    expect(oldValidation.ok).toBe(true);
    expect(storageAdapter.importUserData(JSON.stringify(legacyV2)).success).toBe(true);

    // Create habits with schedule overrides, progressive overload target, check-ins, and practice
    const readEv = storageAdapter.createHabit({
      title: 'Read beyond the syllabus',
      habitKind: 'manual',
      templateId: 'read-beyond-syllabus',
      scheduleMode: 'custom',
      customWeekdays: [0, 1, 2, 3, 4, 5, 6],
      startedDate: '2026-12-01',
    });
    const qEv = storageAdapter.createHabit({
      title: 'Exam practice',
      habitKind: 'practice',
      examScope: 'all',
      targetValue: 5,
      templateId: 'exam-practice',
      scheduleMode: 'study-plan',
      startedDate: '2026-12-01',
    });
    const readId = readEv.change.kind === 'habitCreate' ? readEv.change.habitId : '';
    const qId = qEv.change.kind === 'habitCreate' ? qEv.change.habitId : '';

    storageAdapter.setHabitCheckin(readId, '2026-12-02', true);
    storageAdapter.applyHabitTargetDecision(qId, {
      action: 'accept-step',
      targetValue: 6,
      targetStepText: 'Try 6 at the same difficulty.',
      effectiveFrom: '2026-12-04',
    });
    storageAdapter.addOutsidePracticeLog({
      exam: 'gate-ec',
      stage: '',
      label: 'Set 1',
      date: '2026-12-02',
      type: 'Questions',
      count: 5,
    });

    const v1ExportJson = JSON.stringify(storageAdapter.exportUserData());
    const v2ExportJson = JSON.stringify(storageAdapter.exportV2EventsBackup());

    const checkValidation = validateBackupJson(v2ExportJson);
    expect(checkValidation.ok).toBe(true);
    if (checkValidation.ok) {
      expect(checkValidation.summary.habits).toBe(2);
    }

    const captureHabitSnapshot = () => {
      const ws = storageAdapter.getTrackWorkspaceState();
      const rh = ws.habits.get(readId)!;
      const qh = ws.habits.get(qId)!;
      return {
        habitCount: ws.habits.size,
        readCheckins: [...rh.checkinsByDate.entries()],
        qTargets: qh.targetVersions.map((v) => ({
          effectiveFrom: v.effectiveFrom,
          targetValue: v.targetValue,
          action: v.action,
        })),
        practiceTotal: ws.practice.reduce((acc, r) => acc + r.count, 0),
        revCount: ws.revisions.get('algebra'),
      };
    };

    const expected = captureHabitSnapshot();

    // Wipe and restore the habit backup TWICE
    storageAdapter.deleteAccountData();
    expect(storageAdapter.importUserData(v1ExportJson).success).toBe(true);
    expect(captureHabitSnapshot()).toEqual(expected);

    expect(storageAdapter.importUserData(v2ExportJson).success).toBe(true);
    expect(storageAdapter.importUserData(v1ExportJson).success).toBe(true);
    expect(captureHabitSnapshot()).toEqual(expected);
  });
});
