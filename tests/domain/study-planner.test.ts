import { describe, expect, it } from 'vitest';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import {
  deriveTrackWorkspaceState,
  getSelectedTracksCoveringTopic,
  getTopicsForTrack,
} from '@/domain/exam-tracks';
import {
  buildScheduleDraft,
  computeTodayRecommendation,
} from '@/domain/study-planner';
import type { TrackStudyEvent } from '@/domain/types';

const catalog = getExamTracksCatalog();

function makeBaseEvents(): TrackStudyEvent[] {
  return [
    {
      id: 'sel-gate',
      at: '2026-12-01T08:00:00.000Z',
      change: { kind: 'select', exam: 'gate-ec', active: true },
    },
    {
      id: 'sel-rrb',
      at: '2026-12-01T08:00:01.000Z',
      change: { kind: 'select', exam: 'rrb-je', active: true },
    },
  ];
}

function getAllSharedTopicIds(events: readonly TrackStudyEvent[]): string[] {
  const ws = deriveTrackWorkspaceState(catalog, events, ['gate-ec', 'rrb-je']);
  const out: string[] = [];
  for (const topic of ws.topics.values()) {
    if (!topic.isHidden && getSelectedTracksCoveringTopic(catalog, ws, topic.id).length >= 2) {
      out.push(topic.id);
    }
  }
  return out;
}

describe('study-planner 4-tier open-slot decision engine (Check 3)', () => {
  it('evaluates the 4 versions of the same student open slot in strict priority order', () => {
    const todayLocal = '2026-12-04'; // Friday

    // Version 1: Upcoming RRB mock (Saturday 2026-12-05) ahead of GATE exam (2027-02-06)
    const withMilestones: TrackStudyEvent[] = [
      ...makeBaseEvents(),
      {
        id: 'ms-gate',
        at: '2026-12-01T09:00:00.000Z',
        change: {
          kind: 'milestone',
          exam: 'gate-ec',
          milestoneKind: 'exam',
          label: 'GATE EC 2027 Exam',
          date: '2027-02-06',
        },
      },
      {
        id: 'ms-rrb',
        at: '2026-12-01T09:01:00.000Z',
        change: {
          kind: 'milestone',
          exam: 'rrb-je',
          milestoneKind: 'mock',
          label: 'RRB JE Saturday Full Mock',
          date: '2026-12-05',
        },
      },
      {
        id: 'flag-pending',
        at: '2026-12-01T09:02:00.000Z',
        change: {
          kind: 'flag',
          sourceKind: 'outside-practice',
          sourceId: 'prac-1',
          sourceLabel: 'Digital WB',
          exam: 'gate-ec',
          questionRef: 'Q7',
        },
      },
    ];

    const ws1 = deriveTrackWorkspaceState(catalog, withMilestones, ['gate-ec', 'rrb-je']);
    const rec1 = computeTodayRecommendation({ todayLocal, catalog, workspace: ws1 });
    expect(rec1.reasonKind).toBe('upcoming-milestone');
    expect(rec1.exam).toBe('rrb-je');
    expect(rec1.title).toMatch(/RRB JE/i);

    // Version 2: No upcoming dates -> suggests an unfinished shared topic across GATE EC & RRB JE
    const sharedTopicIds = getAllSharedTopicIds(makeBaseEvents());
    expect(sharedTopicIds).toContain('boolean');

    // Study every shared topic EXCEPT 'boolean' so we prove 'boolean' is picked reliably
    const studyOtherShared: TrackStudyEvent[] = sharedTopicIds
      .filter((id) => id !== 'boolean')
      .map((id, idx) => ({
        id: `st-shared-${idx}`,
        at: `2026-12-02T10:00:${String(idx % 60).padStart(2, '0')}.000Z`,
        change: { kind: 'study', topic: id, state: 'Studied' },
      }));

    const noMilestoneEvents: TrackStudyEvent[] = [
      ...makeBaseEvents(),
      ...studyOtherShared,
      {
        id: 'flag-q7',
        at: '2026-12-02T12:00:00.000Z',
        change: {
          kind: 'flag',
          sourceKind: 'mock-log',
          sourceId: 'mock-rrb-1',
          sourceLabel: 'RRB JE Mock 01',
          exam: 'rrb-je',
          questionRef: 'Q7',
        },
      },
    ];

    const ws2 = deriveTrackWorkspaceState(catalog, noMilestoneEvents, ['gate-ec', 'rrb-je']);
    const rec2 = computeTodayRecommendation({ todayLocal, catalog, workspace: ws2 });
    expect(rec2.reasonKind).toBe('shared-topic');
    expect(rec2.topicId).toBe('boolean');

    // Version 3: All shared topics studied -> suggests an unreviewed flagged question first
    const allSharedStudiedEvents: TrackStudyEvent[] = [
      ...noMilestoneEvents,
      {
        id: 'st-boolean',
        at: '2026-12-03T10:00:00.000Z',
        change: { kind: 'study', topic: 'boolean', state: 'Studied' },
      },
    ];

    const ws3 = deriveTrackWorkspaceState(catalog, allSharedStudiedEvents, ['gate-ec', 'rrb-je']);
    const rec3 = computeTodayRecommendation({ todayLocal, catalog, workspace: ws3 });
    expect(rec3.reasonKind).toBe('flagged-question');
    expect(rec3.flagId).toBe('flag-q7');
    expect(rec3.title).toMatch(/Q7/);

    // Version 4: Flag reviewed + all shared studied + no date -> unfinished topic from one exam
    const allFlagsReviewedEvents: TrackStudyEvent[] = [
      ...allSharedStudiedEvents,
      {
        id: 'frev-q7',
        at: '2026-12-03T11:00:00.000Z',
        change: { kind: 'flagReview', flagId: 'flag-q7', reviewed: true },
      },
    ];

    const ws4 = deriveTrackWorkspaceState(catalog, allFlagsReviewedEvents, ['gate-ec', 'rrb-je']);
    const rec4 = computeTodayRecommendation({ todayLocal, catalog, workspace: ws4 });
    expect(rec4.reasonKind).toBe('single-exam-topic');
    expect(rec4.topicId).toBeDefined();
    expect(getSelectedTracksCoveringTopic(catalog, ws4, rec4.topicId!).length).toBe(1);
    const trackTopics = getTopicsForTrack(catalog, ws4, rec4.exam!);
    expect(trackTopics.some((t) => t.id === rec4.topicId)).toBe(true);
  });

  it('builds a draft schedule preserving existing confirmed bookings and respecting zero-minute free days', () => {
    const events: TrackStudyEvent[] = [
      ...makeBaseEvents(),
      {
        id: 'avail-1',
        at: '2026-12-01T08:05:00.000Z',
        change: {
          kind: 'availability',
          availability: {
            '0': 0, // Sun off
            '1': 60, // Mon 60
            '2': 90, // Tue 90
            '3': 0, // Wed off
            '4': 60, // Thu 60
            '5': 60, // Fri 60
            '6': 120, // Sat 120
          },
        },
      },
      {
        id: 'bk-tue',
        at: '2026-12-01T08:10:00.000Z',
        change: {
          kind: 'booking',
          bookingId: 'bk-tue-mock',
          date: '2026-12-08', // Tuesday
          plannedMinutes: 90,
          reasonKind: 'upcoming-milestone',
          label: 'Confirmed RRB Mock Prep',
          exam: 'rrb-je',
          status: 'confirmed',
        },
      },
    ];

    const ws = deriveTrackWorkspaceState(catalog, events, ['gate-ec', 'rrb-je']);
    const draft = buildScheduleDraft({
      todayLocal: '2026-12-07', // Monday
      horizonDays: 7,
      availability: ws.availability,
      milestones: ws.milestones,
      existingBookings: ws.bookings,
      catalog,
      workspace: ws,
    });

    // Sun & Wed have 0 minutes -> not scheduled
    expect(draft.some((b) => b.date === '2026-12-09')).toBe(false); // Wed
    expect(draft.some((b) => b.date === '2026-12-13')).toBe(false); // Sun

    // Tuesday confirmed booking stays intact
    const tue = draft.find((b) => b.date === '2026-12-08');
    expect(tue?.id).toBe('bk-tue-mock');
    expect(tue?.status).toBe('confirmed');
    expect(tue?.label).toBe('Confirmed RRB Mock Prep');

    // Monday open slot becomes a draft
    const mon = draft.find((b) => b.date === '2026-12-07');
    expect(mon?.status).toBe('draft');
    expect(mon?.plannedMinutes).toBe(60);
  });
});
