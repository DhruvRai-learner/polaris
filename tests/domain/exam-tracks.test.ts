import { describe, expect, it } from 'vitest';
import { contentLoader } from '@/data/content/loader';
import {
  EXAM_TRACK_IDS,
  deriveTrackWorkspaceState,
  getExamTrackMeta,
  getGateTopicsForSharedTopic,
  getRevisionSheetsForSharedTopic,
  getSelectedTracksCoveringTopic,
  getSharedTopicForGateTopic,
  getTopicPracticeStatsByExam,
  getTopicsForTrack,
  getTrackProgressSummary,
  sharedStateToTopicStatus,
  toLegacyExamId,
  toTrackId,
  topicStatusToSharedState,
} from '@/domain/exam-tracks';
import type { TrackStudyEvent } from '@/domain/types';

describe('Multi-Exam 7-Track Catalog & Projection Engine', () => {
  const catalog = contentLoader.getExamTracksCatalog();
  const syllabus = contentLoader.getSyllabus('gate-ece')!;

  it('loads all 7 electronics exam tracks and 55 Shared ECE starter topics', () => {
    expect(catalog.tracks.map((t) => t.id)).toEqual(EXAM_TRACK_IDS);
    const starterCount = catalog.topics.filter((t) => t.starter).length;
    expect(starterCount).toBe(55);
    expect(catalog.topics.length).toBe(83);

    // Every GATE syllabus topic maps cleanly in gateTopicCrosswalk
    for (const gateTopic of syllabus.topics) {
      const sharedId = getSharedTopicForGateTopic(catalog, gateTopic.id);
      expect(sharedId, `Missing crosswalk for ${gateTopic.id}`).toBeTruthy();
      expect(getGateTopicsForSharedTopic(catalog, sharedId!)).toContain(gateTopic.id);
    }
  });

  it('crosswalks legacy exam IDs and Engineering Mathematics shared topics to Revision Sheets', () => {
    expect(toTrackId('gate-ece')).toBe('gate-ec');
    expect(toTrackId('rrb-je-ece')).toBe('rrb-je');
    expect(toTrackId('ssc-je')).toBe('ssc-telecom');
    expect(toTrackId('unknown')).toBeNull();
    expect(toLegacyExamId('gate-ec')).toBe('gate-ece');

    expect(getRevisionSheetsForSharedTopic('algebra').map((s) => s.id)).toEqual(['linear-algebra']);
    expect(getRevisionSheetsForSharedTopic('probability').map((s) => s.id)).toEqual([
      'probability-random-variables',
      'distributions-statistics',
    ]);
    expect(getRevisionSheetsForSharedTopic('constructor')).toEqual([]);

    expect(topicStatusToSharedState('mastered')).toBe('Studied');
    expect(sharedStateToTopicStatus('Studied')).toBe('in-progress');
  });

  it('projects track selection, shared study state, revisions, custom add/rename/split/hide, practice, assign, and legacy chunks', () => {
    const events: TrackStudyEvent[] = [
      { id: 'e1', at: '2026-12-01T10:00:00.000Z', change: { kind: 'select', exam: 'barc', active: true } },
      { id: 'e2', at: '2026-12-01T10:01:00.000Z', change: { kind: 'study', topic: 'algebra', state: 'Studied' } },
      { id: 'e3', at: '2026-12-01T10:02:00.000Z', change: { kind: 'revision', topic: 'algebra' } },
      { id: 'e4', at: '2026-12-01T10:03:00.000Z', change: { kind: 'revision', topic: 'algebra' } },
      { id: 'e5', at: '2026-12-01T10:04:00.000Z', change: { kind: 'topic', topic: 'custom-1', name: 'VLSI Timing', exam: 'barc' } },
      { id: 'e6', at: '2026-12-01T10:05:00.000Z', change: { kind: 'topic', topic: 'bode', name: 'Bode & Nyquist Frequency Plots' } },
      { id: 'e7', at: '2026-12-01T10:06:00.000Z', change: { kind: 'hide', topic: 'special', hidden: true } },
      { id: 'e8', at: '2026-12-01T10:07:00.000Z', change: { kind: 'topic', topic: 'custom-split-a', name: 'MOS Capacitors', parent: 'mosfet' } },
      { id: 'e9', at: '2026-12-01T10:08:00.000Z', change: { kind: 'topic', topic: 'custom-split-b', name: 'MOSFET I-V & Channel', parent: 'mosfet' } },
      {
        id: 'p1',
        at: '2026-12-01T11:00:00.000Z',
        change: {
          kind: 'practice',
          exam: null,
          stage: '',
          label: 'Outside workbook set',
          date: '2026-12-01',
          type: 'Questions',
          count: 25,
          correct: 20,
        },
      },
      { id: 'a1', at: '2026-12-01T11:05:00.000Z', change: { kind: 'assign', record: 'p1', exam: 'isro-sc' } },
      { id: 'l1', at: '2026-12-01T12:00:00.000Z', change: { kind: 'legacy', field: 'notes / abc', part: 1, value: 'world' } },
      { id: 'l0', at: '2026-12-01T12:00:00.000Z', change: { kind: 'legacy', field: 'notes / abc', part: 0, value: 'hello ' } },
    ];

    const state = deriveTrackWorkspaceState(catalog, events, ['gate-ec']);
    expect(state.selectedTracks).toEqual(['gate-ec', 'barc']);
    expect(state.studyStates.get('algebra')).toBe('Studied');
    expect(state.revisions.get('algebra')).toBe(2);
    expect(state.topics.get('bode')?.name).toBe('Bode & Nyquist Frequency Plots');

    const barcAll = getTopicsForTrack(catalog, state, 'barc');
    expect(barcAll.some((t) => t.id === 'custom-1' && t.name === 'VLSI Timing')).toBe(true);
    expect(barcAll.some((t) => t.id === 'special')).toBe(false);
    expect(barcAll.some((t) => t.id === 'custom-split-a')).toBe(true);

    const sharedStarter = getTopicsForTrack(catalog, state, 'gate-ec', 'shared');
    expect(sharedStarter.some((t) => t.id === 'custom-split-b')).toBe(true);

    const summary = getTrackProgressSummary(catalog, state, 'gate-ec');
    expect(summary.studiedCount).toBe(1);
    expect(summary.totalCount).toBeGreaterThan(50);

    expect(state.practice).toHaveLength(1);
    expect(state.practice[0]?.exam).toBe('isro-sc');
    expect(state.legacyArchives.get('notes / abc')).toBe('hello world');
    expect(getExamTrackMeta(catalog, 'upsc-ese')?.stages).toHaveLength(5);
  });

  it('tracks revision LIFO stacks with append-only revisionUndo and isolates topic practice stats per exam', () => {
    const events: TrackStudyEvent[] = [
      { id: 's1', at: '2026-12-01T09:00:00.000Z', change: { kind: 'select', exam: 'rrb-je', active: true } },
      { id: 'r1', at: '2026-12-01T09:10:00.000Z', change: { kind: 'revision', topic: 'boolean' } },
      { id: 'r2', at: '2026-12-02T10:20:00.000Z', change: { kind: 'revision', topic: 'boolean' } },
      { id: 'u1', at: '2026-12-02T10:25:00.000Z', change: { kind: 'revisionUndo', topic: 'boolean', targetEventId: 'r2' } },
      {
        id: 'pr1',
        at: '2026-12-02T11:00:00.000Z',
        change: {
          kind: 'practice',
          exam: 'rrb-je',
          stage: 'CBT 2',
          label: 'RRB Boolean Set',
          date: '2026-12-02',
          type: 'Questions',
          count: 10,
          correct: 7,
          topic: 'boolean',
        },
      },
    ];

    const state = deriveTrackWorkspaceState(catalog, events, ['gate-ec']);
    expect(state.revisions.get('boolean')).toBe(1);
    expect(state.latestRevisionAt.get('boolean')).toBe('2026-12-01T09:10:00.000Z');
    expect(getSelectedTracksCoveringTopic(catalog, state, 'boolean')).toEqual(['gate-ec', 'rrb-je']);

    const byExam = getTopicPracticeStatsByExam(state.practice, 'boolean');
    expect(byExam.get('rrb-je')).toEqual({ sessions: 1, attempted: 10, scored: 10, correct: 7 });
    const record = state.practice.find((item) => item.exam === 'rrb-je')!;
    const mixed = getTopicPracticeStatsByExam([
      record, { ...record, count: 2, correct: undefined }, { ...record, count: 1, correct: 0 },
    ], 'boolean');
    expect(mixed.get('rrb-je')).toEqual({ sessions: 3, attempted: 13, scored: 11, correct: 7 });
    expect(byExam.get('gate-ec')).toBeUndefined();
  });
});
