import { beforeEach, describe, expect, it } from 'vitest';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { hasFirebaseConfig } from '@/data/firestore/firebase-client';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { EXAM_TRACK_IDS, getTopicsForTrack } from '@/domain/exam-tracks';
import { computeTodayRecommendation } from '@/domain/study-planner';

describe('Check 6: Full-Study-Session Public Release End-to-End Rehearsal', () => {
  beforeEach(() => {
    localStorage.clear();
    storageAdapter.deleteAccountData();
  });

  it('exercises all 7 tracks end-to-end as a fresh guest through plan confirmation, session completion, topic practice, revision undo, question flagging/retry, backup export/restore x2, and offline privacy guard', () => {
    // 0. Public release defaults safely offline with zero cloud network calls when .env vars are absent
    expect(hasFirebaseConfig()).toBe(false);

    const catalog = getExamTracksCatalog();
    expect(EXAM_TRACK_IDS).toHaveLength(7);

    // 1. Fresh guest activates ALL 7 exam tracks
    for (const trackId of EXAM_TRACK_IDS) {
      storageAdapter.setTrackSelected(trackId, true);
    }
    const wsAfterSelect = storageAdapter.getTrackWorkspaceState();
    expect(wsAfterSelect.selectedTracks).toEqual([...EXAM_TRACK_IDS]);

    // Verify each of the 7 tracks exposes topics cleanly
    for (const trackId of EXAM_TRACK_IDS) {
      expect(getTopicsForTrack(catalog, wsAfterSelect, trackId).length).toBeGreaterThan(0);
    }

    // 2. Configure milestone + availability and confirm a booking
    storageAdapter.saveMilestone({
      exam: 'isro-sc',
      kind: 'mock',
      label: 'ISRO Scientist-B Technical Mock',
      date: '2026-12-20',
    });
    storageAdapter.setWeeklyAvailability({ 0: 0, 1: 60, 2: 60, 3: 60, 4: 60, 5: 60, 6: 90 });

    const rec = computeTodayRecommendation({
      todayLocal: '2026-12-04',
      catalog,
      workspace: storageAdapter.getTrackWorkspaceState(),
    });
    expect(rec.reasonKind).toBe('upcoming-milestone');
    expect(rec.exam).toBe('isro-sc');

    // Start & finish suggested session once (idempotent on runId)
    storageAdapter.completeStudySession({
      date: '2026-12-04',
      minutes: 60,
      label: rec.title,
      topicId: 'boolean',
      exam: 'isro-sc',
      markTopicState: 'Studying',
      runId: 'run-rehearsal-1',
    });
    storageAdapter.completeStudySession({
      date: '2026-12-04',
      minutes: 60,
      label: rec.title,
      topicId: 'boolean',
      exam: 'isro-sc',
      markTopicState: 'Studying',
      runId: 'run-rehearsal-1',
    });

    // 3. Log shared topic practice for RRB JE only + shared revision + undo
    const prac = storageAdapter.addOutsidePracticeLog({
      exam: 'rrb-je',
      stage: 'CBT 2',
      label: 'Rehearsal Boolean Set',
      date: '2026-12-04',
      type: 'Mock',
      count: 10,
      correct: 8,
      topic: 'boolean',
    });
    expect(prac.exam).toBe('rrb-je');

    storageAdapter.incrementSharedTopicRevision('boolean');
    storageAdapter.incrementSharedTopicRevision('boolean');
    storageAdapter.undoLatestSharedTopicRevision('boolean');

    // 4. Flag a question against the RRB mock, mark reviewed (0 added attempts), then log 1 Retry
    const flag = storageAdapter.addQuestionFlag({
      sourceKind: 'outside-practice',
      sourceId: prac.id,
      sourceLabel: prac.label,
      exam: 'rrb-je',
      topic: 'boolean',
      questionRef: 'Q7',
      note: 'Recheck K-map prime implicant wrap',
    });
    storageAdapter.setFlagReviewed(flag.id, true);
    expect(
      storageAdapter
        .getTrackWorkspaceState()
        .practice.filter((p) => p.exam === 'rrb-je')
        .reduce((acc, r) => acc + r.count, 0),
    ).toBe(10);

    const retry = storageAdapter.logFlagRetry({
      flagId: flag.id,
      date: '2026-12-04',
      count: 1,
      correct: 1,
      label: 'Retry: Q7',
    });
    expect(retry.isRetry).toBe(true);
    expect(retry.retryOfFlagId).toBe(flag.id);

    // 5. Export full backup, reset, restore TWICE -> totals, minutes, revisions, links must match
    const exportedJson = JSON.stringify(storageAdapter.exportUserData());
    storageAdapter.deleteAccountData();
    expect(storageAdapter.importUserData(exportedJson).success).toBe(true);
    expect(storageAdapter.importUserData(exportedJson).success).toBe(true);

    const restored = storageAdapter.getTrackWorkspaceState();
    expect(restored.selectedTracks).toEqual([...EXAM_TRACK_IDS]);
    expect(restored.studyStates.get('boolean')).toBe('Studying');
    expect(restored.revisions.get('boolean')).toBe(1);
    expect(restored.studySessions).toHaveLength(1);
    expect(restored.studySessions[0]?.minutes).toBe(60);
    expect(restored.flags.get(flag.id)?.retryRecordIds).toEqual([retry.id]);
    expect(restored.practice.filter((r) => r.exam === 'rrb-je')).toHaveLength(2);
    expect(restored.practice.filter((r) => r.exam === 'gate-ec')).toHaveLength(0);
  });
});
