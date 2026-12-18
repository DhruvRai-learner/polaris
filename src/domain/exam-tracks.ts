import type {
  AvailabilityScheduleVersion,
  CustomTopicMeta,
  ExamTrackDefinition,
  ExamTrackId,
  ExamTracksCatalog,
  HabitDefinition,
  HabitScheduleVersion,
  HabitTargetVersion,
  LoggedStudySession,
  MilestoneKind,
  QuestionFlag,
  RevisionSheetId,
  RevisionSheetMeta,
  SharedStudyState,
  SharedTopicViewItem,
  StudyMilestone,
  StudySessionBooking,
  TopicProgressStatus,
  TrackPracticeRecord,
  TrackStudyEvent,
  TrackWorkspaceState,
  WeekdayIndex,
} from './types';
import { getRevisionSheetMeta } from './revision-sheets';

export const DEFAULT_WEEKLY_AVAILABILITY: Record<WeekdayIndex, number> = {
  0: 0,
  1: 60,
  2: 60,
  3: 60,
  4: 60,
  5: 60,
  6: 0,
};

export function normalizeWeeklyAvailability(
  raw?: Readonly<Record<string, number>> | null,
): Record<WeekdayIndex, number> {
  const result: Record<WeekdayIndex, number> = { ...DEFAULT_WEEKLY_AVAILABILITY };
  if (!raw) return result;
  for (const key of ['0', '1', '2', '3', '4', '5', '6'] as const) {
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const idx = Number(key) as WeekdayIndex;
      result[idx] = Math.max(0, Math.min(1440, Math.round(val)));
    }
  }
  return result;
}

export const EXAM_TRACK_IDS = [
  'gate-ec',
  'rrb-je',
  'upsc-ese',
  'ssc-telecom',
  'isro-sc',
  'drdo-b',
  'barc',
] as const satisfies readonly ExamTrackId[];

export const SHARED_STUDY_STATES = [
  'Not started',
  'Studying',
  'Studied',
] as const satisfies readonly SharedStudyState[];

export const OUTSIDE_PRACTICE_KINDS = [
  'Questions',
  'Mock',
  'Interview',
  'Attempt',
] as const;

const TRACK_ID_SET = new Set<string>(EXAM_TRACK_IDS);

const LEGACY_EXAM_TO_TRACK: Record<string, ExamTrackId> = {
  'gate-ece': 'gate-ec',
  'gate-ec': 'gate-ec',
  'rrb-je-ece': 'rrb-je',
  'rrb-je': 'rrb-je',
  'ssc-je': 'ssc-telecom',
  'ssc-telecom': 'ssc-telecom',
  'upsc-ese': 'upsc-ese',
  'isro-sc': 'isro-sc',
  'drdo-b': 'drdo-b',
  barc: 'barc',
};

const TRACK_TO_LEGACY_EXAM: Record<ExamTrackId, string> = {
  'gate-ec': 'gate-ece',
  'rrb-je': 'rrb-je-ece',
  'ssc-telecom': 'ssc-je',
  'upsc-ese': 'upsc-ese',
  'isro-sc': 'isro-sc',
  'drdo-b': 'drdo-b',
  barc: 'barc',
};

const SHARED_TOPIC_TO_SHEET_IDS: Record<string, readonly RevisionSheetId[]> = {
  algebra: ['linear-algebra'],
  numerical: ['numerical-methods'],
  complex: ['complex-variables'],
  differential: ['differential-equations'],
  probability: ['probability-random-variables', 'distributions-statistics'],
};

export function isValidExamTrackId(value: unknown): value is ExamTrackId {
  return typeof value === 'string' && TRACK_ID_SET.has(value);
}

export function toTrackId(examId: string | null | undefined): ExamTrackId | null {
  if (!examId) return null;
  const trimmed = examId.trim().toLowerCase();
  return Object.hasOwn(LEGACY_EXAM_TO_TRACK, trimmed) ? LEGACY_EXAM_TO_TRACK[trimmed]! : null;
}

export function toLegacyExamId(trackId: ExamTrackId): string {
  return TRACK_TO_LEGACY_EXAM[trackId];
}

export function getExamTrackMeta(
  catalog: ExamTracksCatalog,
  trackId: ExamTrackId,
): ExamTrackDefinition | undefined {
  return catalog.tracks.find((track) => track.id === trackId);
}

export function getRevisionSheetsForSharedTopic(sharedTopicId: string): RevisionSheetMeta[] {
  if (!Object.hasOwn(SHARED_TOPIC_TO_SHEET_IDS, sharedTopicId)) {
    return [];
  }
  const sheetIds = SHARED_TOPIC_TO_SHEET_IDS[sharedTopicId] ?? [];
  return sheetIds
    .map((id) => getRevisionSheetMeta(id))
    .filter((meta): meta is RevisionSheetMeta => meta !== null);
}

export function getSharedTopicForRevisionSheet(sheetId: RevisionSheetId): string | undefined {
  return Object.entries(SHARED_TOPIC_TO_SHEET_IDS).find(([, sheets]) => sheets.includes(sheetId))?.[0];
}

export function topicStatusToSharedState(status: TopicProgressStatus): SharedStudyState {
  switch (status) {
    case 'mastered':
      return 'Studied';
    case 'in-progress':
      return 'Studying';
    case 'not-started':
    default:
      return 'Not started';
  }
}

export function sharedStateToTopicStatus(state: SharedStudyState): TopicProgressStatus {
  switch (state) {
    case 'Studied':
      return 'in-progress';
    case 'Studying':
      return 'in-progress';
    case 'Not started':
    default:
      return 'not-started';
  }
}

export function getSharedTopicForGateTopic(
  catalog: ExamTracksCatalog,
  gateTopicId: string,
): string | null {
  return Object.hasOwn(catalog.gateTopicCrosswalk, gateTopicId)
    ? catalog.gateTopicCrosswalk[gateTopicId]!
    : null;
}

export function getGateTopicsForSharedTopic(
  catalog: ExamTracksCatalog,
  sharedTopicId: string,
): string[] {
  const matches: string[] = [];
  for (const [gateId, mappedSharedId] of Object.entries(catalog.gateTopicCrosswalk)) {
    if (mappedSharedId === sharedTopicId) {
      matches.push(gateId);
    }
  }
  return matches;
}

function getSplitSeedGroup(
  catalogTopics: Map<string, SharedTopicViewItem>,
  custom: CustomTopicMeta | undefined,
  fallbackId: string,
): { group: string; starter: boolean } {
  const parentId = custom?.parent ?? fallbackId;
  const parent = catalogTopics.get(parentId);
  if (parent) {
    return { group: parent.group, starter: parent.starter };
  }
  return { group: 'Custom topics', starter: false };
}

/**
 * Projects an ordered list of append-only v2 track events onto the canonical catalog.
 */
export function deriveTrackWorkspaceState(
  catalog: ExamTracksCatalog,
  events: readonly TrackStudyEvent[],
  initialSelectedTracks: readonly ExamTrackId[] = ['gate-ec'],
): TrackWorkspaceState {
  const selectedSet = new Set<ExamTrackId>(initialSelectedTracks);
  const topics = new Map<string, SharedTopicViewItem>();
  for (const topic of catalog.topics) {
    topics.set(topic.id, { ...topic, isCustom: false, isHidden: false });
  }

  const customTopics = new Map<string, CustomTopicMeta>();
  const hiddenTopicIds = new Set<string>();
  const studyStates = new Map<string, SharedStudyState>();
  const mastery: NonNullable<TrackWorkspaceState['mastery']> = new Map();
  let primaryExam: ExamTrackId | null = null;
  const revisions = new Map<string, number>();
  const revisionStacks = new Map<string, { id: string; at: string; date?: string }[]>();
  const latestRevisionAt = new Map<string, string>();
  const practiceById = new Map<string, TrackPracticeRecord>();
  const flags = new Map<string, QuestionFlag>();
  const retriesByFlag = new Map<string, string[]>();
  const milestonesById = new Map<string, StudyMilestone>();
  let availability: Record<WeekdayIndex, number> = { ...DEFAULT_WEEKLY_AVAILABILITY };
  const availabilityHistory: AvailabilityScheduleVersion[] = [
    {
      effectiveFrom: '0000-01-01',
      availability: { ...DEFAULT_WEEKLY_AVAILABILITY },
      at: '',
    },
  ];
  const bookingsById = new Map<string, StudySessionBooking>();
  const studySessions: LoggedStudySession[] = [];
  const seenRunSessionIds = new Set<string>();
  const habits = new Map<string, HabitDefinition>();
  const pendingSchedulesByHabit = new Map<string, HabitScheduleVersion[]>();
  const pendingTargetsByHabit = new Map<string, HabitTargetVersion[]>();
  const pendingCheckinsByHabit = new Map<string, Array<{ date: string; checked: boolean; at: string; note?: string }>>();
  const pendingArchivesByHabit = new Map<string, { archived: boolean; date: string }>();
  const legacyChunks = new Map<string, Map<number, string>>();

  const upsertScheduleVersion = (habit: HabitDefinition, version: HabitScheduleVersion) => {
    const idx = habit.scheduleVersions.findIndex((v) => v.effectiveFrom === version.effectiveFrom);
    if (idx !== -1) {
      habit.scheduleVersions[idx] = version;
    } else {
      habit.scheduleVersions.push(version);
      habit.scheduleVersions.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    }
  };

  const upsertTargetVersion = (habit: HabitDefinition, version: HabitTargetVersion) => {
    const idx = habit.targetVersions.findIndex((v) => v.effectiveFrom === version.effectiveFrom);
    if (idx !== -1) {
      habit.targetVersions[idx] = version;
    } else {
      habit.targetVersions.push(version);
      habit.targetVersions.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    }
  };

  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at));

  for (const ev of sorted) {
    const c = ev.change;
    switch (c.kind) {
      case 'primary':
        primaryExam = c.exam;
        break;
      case 'mastery':
        mastery.set(c.exam + '/' + c.topic, c.value);
        break;
      case 'select': {
        if (!c.active && primaryExam === c.exam) primaryExam = null;
        if (c.active) {
          selectedSet.add(c.exam);
        } else {
          selectedSet.delete(c.exam);
        }
        break;
      }
      case 'topic': {
        const meta: CustomTopicMeta = {
          topic: c.topic,
          name: c.name,
          parent: c.parent,
          exam: c.exam,
        };
        customTopics.set(c.topic, meta);
        const existing = topics.get(c.topic);
        const seed = getSplitSeedGroup(topics, meta, c.topic);
        topics.set(c.topic, {
          id: c.topic,
          name: c.name,
          group: existing?.group ?? seed.group,
          starter: existing?.starter ?? seed.starter,
          isCustom: true,
          isHidden: hiddenTopicIds.has(c.topic),
        });
        break;
      }
      case 'hide': {
        if (c.hidden) {
          hiddenTopicIds.add(c.topic);
        } else {
          hiddenTopicIds.delete(c.topic);
        }
        const item = topics.get(c.topic);
        if (item) {
          item.isHidden = c.hidden;
        }
        break;
      }
      case 'study': {
        studyStates.set(c.topic, c.state);
        break;
      }
      case 'revision': {
        const stack = revisionStacks.get(c.topic) ?? [];
        stack.push({ id: ev.id, at: ev.at, ...(c.date?.trim() ? { date: c.date.trim() } : {}) });
        revisionStacks.set(c.topic, stack);
        revisions.set(c.topic, stack.length);
        latestRevisionAt.set(c.topic, ev.at);
        break;
      }
      case 'revisionUndo': {
        const stack = revisionStacks.get(c.topic);
        if (stack && stack.length > 0) {
          if (c.targetEventId) {
            const idx = stack.findIndex((entry) => entry.id === c.targetEventId);
            if (idx !== -1) {
              stack.splice(idx, 1);
            } else {
              stack.pop();
            }
          } else {
            stack.pop();
          }
          revisions.set(c.topic, stack.length);
          const nextLatest = stack.at(-1);
          if (nextLatest) {
            latestRevisionAt.set(c.topic, nextLatest.at);
          } else {
            latestRevisionAt.delete(c.topic);
          }
        }
        break;
      }
      case 'practice': {
        practiceById.set(ev.id, {
          id: ev.id,
          at: ev.at,
          exam: c.exam,
          stage: c.stage,
          label: c.label,
          date: c.date,
          type: c.type,
          count: c.count,
          correct: c.correct,
          scored: c.scored,
          byTopic: c.byTopic,
          source: c.source,
          score: c.score,
          max: c.max,
          topic: c.topic,
          isRetry: c.isRetry,
          retryOfFlagId: c.retryOfFlagId,
        });
        if (c.isRetry && c.retryOfFlagId) {
          const list = retriesByFlag.get(c.retryOfFlagId) ?? [];
          if (!list.includes(ev.id)) {
            list.push(ev.id);
          }
          retriesByFlag.set(c.retryOfFlagId, list);
          const existingFlag = flags.get(c.retryOfFlagId);
          if (existingFlag && !existingFlag.retryRecordIds.includes(ev.id)) {
            existingFlag.retryRecordIds.push(ev.id);
          }
        }
        break;
      }
      case 'assign': {
        const rec = practiceById.get(c.record);
        if (rec) {
          rec.exam = c.exam;
        }
        for (const flag of flags.values()) {
          if (flag.sourceId === c.record && flag.exam === null) {
            flag.exam = c.exam;
          }
        }
        break;
      }
      case 'flag': {
        const linkedPractice =
          c.sourceKind === 'outside-practice' ? practiceById.get(c.sourceId) : undefined;
        const resolvedLabel = c.sourceLabel ?? linkedPractice?.label;
        const resolvedExam = c.exam ?? linkedPractice?.exam ?? null;
        const resolvedTopic = c.topic ?? linkedPractice?.topic;
        flags.set(ev.id, {
          id: ev.id,
          at: ev.at,
          sourceKind: c.sourceKind,
          sourceId: c.sourceId,
          sourceLabel: resolvedLabel,
          exam: resolvedExam,
          topic: resolvedTopic,
          questionRef: c.questionRef,
          note: c.note,
          reviewed: false,
          retryRecordIds: [...(retriesByFlag.get(ev.id) ?? [])],
        });
        break;
      }
      case 'flagReview': {
        const target = flags.get(c.flagId);
        if (target) {
          target.reviewed = c.reviewed;
          target.reviewedAt = c.reviewed ? ev.at : undefined;
        }
        break;
      }
      case 'milestone': {
        milestonesById.set(ev.id, {
          id: ev.id,
          at: ev.at,
          exam: c.exam,
          kind: c.milestoneKind as MilestoneKind,
          label: c.label,
          date: c.date,
        });
        break;
      }
      case 'milestoneRemove': {
        milestonesById.delete(c.milestoneId);
        break;
      }
      case 'availability': {
        const normalized = normalizeWeeklyAvailability(c.availability);
        availability = normalized;
        const effectiveFrom = c.effectiveFrom?.trim() || ev.at.slice(0, 10);
        const entry: AvailabilityScheduleVersion = {
          effectiveFrom,
          availability: normalized,
          at: ev.at,
        };
        const existingIdx = availabilityHistory.findIndex((v) => v.effectiveFrom === effectiveFrom);
        if (existingIdx !== -1) {
          availabilityHistory[existingIdx] = entry;
        } else {
          availabilityHistory.push(entry);
          availabilityHistory.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
        }
        for (const booking of bookingsById.values()) {
          booking.keepConflict = false;
        }
        break;
      }
      case 'booking': {
        const prev = bookingsById.get(c.bookingId);
        bookingsById.set(c.bookingId, {
          id: c.bookingId,
          at: ev.at,
          date: c.date,
          plannedMinutes: c.plannedMinutes,
          loggedMinutes: prev?.loggedMinutes,
          tasks: c.tasks,
          reasonKind: c.reasonKind,
          label: c.label,
          exam: c.exam ?? null,
          topicId: c.topicId,
          flagId: c.flagId,
          milestoneId: c.milestoneId,
          status: c.status,
          movedFromDate: c.movedFromDate ?? prev?.movedFromDate,
          catchUpDeclined: prev?.catchUpDeclined,
          keepConflict: prev?.keepConflict,
        });
        break;
      }
      case 'bookingAction': {
        const target = bookingsById.get(c.bookingId);
        if (!target) break;
        if (c.action === 'accept_catchup' || c.action === 'move_conflict') {
          const nextDate = c.targetDate ?? target.date;
          if (nextDate !== target.date) {
            target.movedFromDate = target.movedFromDate ?? target.date;
            target.date = nextDate;
          }
          if (c.targetMinutes && Number.isFinite(c.targetMinutes)) {
            if (target.plannedMinutes !== c.targetMinutes) delete target.tasks;
            target.plannedMinutes = c.targetMinutes;
          }
          target.status = 'confirmed';
          target.catchUpDeclined = false;
          target.keepConflict = false;
        } else if (c.action === 'decline_catchup') {
          target.status = 'missed';
          target.catchUpDeclined = true;
        } else if (c.action === 'keep_conflict') {
          target.keepConflict = true;
        }
        break;
      }
      case 'studySession': {
        if (c.runId && seenRunSessionIds.has(c.runId)) {
          break;
        }
        if (c.runId) {
          seenRunSessionIds.add(c.runId);
        }
        studySessions.push({
          id: ev.id,
          at: ev.at,
          date: c.date,
          minutes: c.minutes,
          bookingId: c.bookingId,
          topicId: c.topicId,
          exam: c.exam ?? null,
          flagId: c.flagId,
          markTopicState: c.markTopicState,
          label: c.label,
          runId: c.runId,
        });
        if (c.bookingId) {
          const booking = bookingsById.get(c.bookingId);
          if (booking) {
            booking.status = 'completed';
            booking.loggedMinutes = (booking.loggedMinutes ?? 0) + c.minutes;
          }
        }
        break;
      }
      case 'habitCreate': {
        const initialSchedule: HabitScheduleVersion = {
          effectiveFrom: c.startedDate,
          mode: c.scheduleMode,
          ...(c.scheduleMode === 'custom'
            ? { weekdays: [...(c.customWeekdays ?? [0, 1, 2, 3, 4, 5, 6])].sort((a, b) => a - b) }
            : {}),
          at: ev.at,
        };
        const initialTarget: HabitTargetVersion = {
          effectiveFrom: c.startedDate,
          action: 'initial',
          targetValue: Math.max(1, Math.round(c.targetValue)),
          targetStepText: c.targetStepText,
          ...(c.nextStepSuggestion ? { nextStepSuggestion: c.nextStepSuggestion } : {}),
          at: ev.at,
        };
        const habit: HabitDefinition = {
          id: c.habitId,
          title: c.title,
          kind: c.habitKind,
          cue: c.cue ?? '',
          examScope: c.examScope ?? 'all',
          startedDate: c.startedDate,
          ...(c.templateId ? { templateId: c.templateId } : {}),
          scheduleVersions: [initialSchedule],
          targetVersions: [initialTarget],
          checkinsByDate: new Map(),
        };
        for (const sched of pendingSchedulesByHabit.get(c.habitId) ?? []) {
          upsertScheduleVersion(habit, sched);
        }
        pendingSchedulesByHabit.delete(c.habitId);
        for (const tgt of pendingTargetsByHabit.get(c.habitId) ?? []) {
          upsertTargetVersion(habit, tgt);
        }
        pendingTargetsByHabit.delete(c.habitId);
        for (const chk of pendingCheckinsByHabit.get(c.habitId) ?? []) {
          habit.checkinsByDate.set(chk.date, {
            checked: chk.checked,
            at: chk.at,
            ...(chk.note ? { note: chk.note } : {}),
          });
        }
        pendingCheckinsByHabit.delete(c.habitId);
        const pendingArchive = pendingArchivesByHabit.get(c.habitId);
        if (pendingArchive) {
          habit.archivedDate = pendingArchive.archived ? pendingArchive.date : undefined;
          pendingArchivesByHabit.delete(c.habitId);
        }
        habits.set(c.habitId, habit);
        break;
      }
      case 'habitSchedule': {
        const version: HabitScheduleVersion = {
          effectiveFrom: c.effectiveFrom,
          mode: c.mode,
          ...(c.mode === 'custom'
            ? { weekdays: [...(c.weekdays ?? [0, 1, 2, 3, 4, 5, 6])].sort((a, b) => a - b) }
            : {}),
          at: ev.at,
        };
        const habit = habits.get(c.habitId);
        if (habit) {
          upsertScheduleVersion(habit, version);
        } else {
          const list = pendingSchedulesByHabit.get(c.habitId) ?? [];
          list.push(version);
          pendingSchedulesByHabit.set(c.habitId, list);
        }
        break;
      }
      case 'habitTarget': {
        const version: HabitTargetVersion = {
          effectiveFrom: c.effectiveFrom,
          action: c.action,
          targetValue: Math.max(1, Math.round(c.targetValue)),
          targetStepText: c.targetStepText,
          ...(c.nextStepSuggestion ? { nextStepSuggestion: c.nextStepSuggestion } : {}),
          ...(c.evaluatedWindowEnd ? { evaluatedWindowEnd: c.evaluatedWindowEnd } : {}),
          at: ev.at,
        };
        const habit = habits.get(c.habitId);
        if (habit) {
          upsertTargetVersion(habit, version);
        } else {
          const list = pendingTargetsByHabit.get(c.habitId) ?? [];
          list.push(version);
          pendingTargetsByHabit.set(c.habitId, list);
        }
        break;
      }
      case 'habitCheckin': {
        const habit = habits.get(c.habitId);
        if (habit) {
          habit.checkinsByDate.set(c.date, {
            checked: c.checked,
            at: ev.at,
            ...(c.note ? { note: c.note } : {}),
          });
        } else {
          const list = pendingCheckinsByHabit.get(c.habitId) ?? [];
          list.push({ date: c.date, checked: c.checked, at: ev.at, note: c.note });
          pendingCheckinsByHabit.set(c.habitId, list);
        }
        break;
      }
      case 'habitArchive': {
        const habit = habits.get(c.habitId);
        if (habit) {
          habit.archivedDate = c.archived ? c.archivedDate : undefined;
        } else {
          pendingArchivesByHabit.set(c.habitId, { archived: c.archived, date: c.archivedDate });
        }
        break;
      }
      case 'legacy': {
        let fieldMap = legacyChunks.get(c.field);
        if (!fieldMap) {
          fieldMap = new Map<number, string>();
          legacyChunks.set(c.field, fieldMap);
        }
        fieldMap.set(c.part, c.value);
        break;
      }
    }
  }

  const legacyArchives = new Map<string, string>();
  for (const [field, chunks] of legacyChunks.entries()) {
    const joined = [...chunks.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, val]) => val)
      .join('');
    legacyArchives.set(field, joined);
  }

  const orderedSelected = EXAM_TRACK_IDS.filter((id) => selectedSet.has(id));
  for (const flag of flags.values()) {
    const linkedPractice =
      flag.sourceKind === 'outside-practice' ? practiceById.get(flag.sourceId) : undefined;
    if (linkedPractice) {
      if (!flag.sourceLabel) {
        flag.sourceLabel = linkedPractice.label;
      }
      if (flag.exam === null && linkedPractice.exam !== null) {
        flag.exam = linkedPractice.exam;
      }
      if (!flag.topic && linkedPractice.topic) {
        flag.topic = linkedPractice.topic;
      }
    }
    const retryList = retriesByFlag.get(flag.id);
    if (retryList) {
      for (const retryId of retryList) {
        if (!flag.retryRecordIds.includes(retryId)) {
          flag.retryRecordIds.push(retryId);
        }
      }
    }
  }
  const practice = [...practiceById.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at),
  );
  const milestones = [...milestonesById.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at),
  );
  const bookings = [...bookingsById.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );

  return {
    selectedTracks: orderedSelected,
    primaryExam: primaryExam && orderedSelected.includes(primaryExam) ? primaryExam : null,
    mastery,
    topics,
    customTopics,
    hiddenTopicIds,
    studyStates,
    revisions,
    revisionStacks,
    latestRevisionAt,
    practice,
    flags,
    milestones,
    availability,
    availabilityHistory,
    bookings,
    studySessions,
    habits,
    legacyArchives,
  };
}

export function getStageForTopicInTrack(
  catalog: ExamTracksCatalog,
  trackId: ExamTrackId,
  topicId: string,
  customTopics?: ReadonlyMap<string, CustomTopicMeta>,
): string {
  const track = getExamTrackMeta(catalog, trackId);
  if (!track) return '';
  const customParent = customTopics?.get(topicId)?.parent;
  for (const stage of track.stages) {
    if (stage.topics.includes(topicId) || (customParent && stage.topics.includes(customParent))) {
      return stage.name;
    }
  }
  return '';
}

export function getSelectedTracksCoveringTopic(
  catalog: ExamTracksCatalog,
  state: TrackWorkspaceState,
  topicId: string,
): ExamTrackId[] {
  const custom = state.customTopics.get(topicId);
  const parentId = custom?.parent;
  const covering: ExamTrackId[] = [];
  for (const trackId of state.selectedTracks) {
    if (!parentId && custom?.exam === trackId) {
      covering.push(trackId);
      continue;
    }
    const track = getExamTrackMeta(catalog, trackId);
    if (!track) continue;
    const matchesStage = track.stages.some(
      (st) => st.topics.includes(topicId) || (parentId !== undefined && st.topics.includes(parentId)),
    );
    if (matchesStage) {
      covering.push(trackId);
    }
  }
  return covering.length > 0 ? covering : [...state.selectedTracks];
}

interface TopicPracticeStats {
  sessions: number;
  attempted: number;
  scored: number;
  correct: number;
}

export function getTopicPracticeStatsByExam(
  practice: readonly TrackPracticeRecord[],
  topicId: string,
): Map<ExamTrackId, TopicPracticeStats> {
  const stats = new Map<ExamTrackId, TopicPracticeStats>();
  for (const entry of practice) {
    const rec = practiceForTopic(entry,topicId);
    if (!rec?.exam) continue;
    const prev = stats.get(rec.exam) ?? { sessions: 0, attempted: 0, scored: 0, correct: 0 };
    stats.set(rec.exam, {
      sessions: prev.sessions + 1,
      attempted: prev.attempted + rec.count,
      scored: prev.scored + (rec.correct == null ? 0 : rec.scored ?? rec.count),
      correct: prev.correct + (rec.correct ?? 0),
    });
  }
  return stats;
}
export function practiceForTopic(entry:TrackPracticeRecord,topic:string) {
  if (entry.topic===topic) return entry;
  const row=entry.byTopic?.find(r=>r.topic===topic);
  return row ? {...entry,...row} : undefined;
}

/**
 * Resolves the active visible (or optionally including hidden) topics for an exam track and optional stage filter.
 */
export function getTopicsForTrack(
  catalog: ExamTracksCatalog,
  state: TrackWorkspaceState,
  trackId: ExamTrackId,
  stageFilter = '',
  options: { includeHidden?: boolean } = {},
): SharedTopicViewItem[] {
  const track = getExamTrackMeta(catalog, trackId);
  if (!track) return [];

  const includeHidden = Boolean(options.includeHidden);

  const visibleFilter = (item: SharedTopicViewItem | undefined): item is SharedTopicViewItem =>
    item !== undefined && (includeHidden || !state.hiddenTopicIds.has(item.id));

  if (stageFilter === 'shared') {
    const starterIds = new Set<string>(
      catalog.topics.filter((t) => t.starter).map((t) => t.id),
    );
    for (const custom of state.customTopics.values()) {
      if (
        (custom.parent && starterIds.has(custom.parent)) ||
        (!custom.parent && !custom.exam && custom.topic.startsWith('custom-'))
      ) {
        starterIds.add(custom.topic);
      }
    }
    return [...starterIds]
      .map((id) => state.topics.get(id))
      .filter(visibleFilter);
  }

  const stages = stageFilter
    ? track.stages.filter((stage) => stage.name === stageFilter)
    : track.stages;

  const baseIds = new Set<string>();
  for (const stage of stages) {
    for (const id of stage.topics) {
      baseIds.add(id);
    }
  }

  // Include custom children split from a topic in this stage/track, or added directly to this track
  for (const custom of state.customTopics.values()) {
    if (custom.parent && baseIds.has(custom.parent)) {
      baseIds.add(custom.topic);
    } else if (!custom.parent && custom.exam === trackId && stageFilter === '') {
      baseIds.add(custom.topic);
    }
  }

  const out: SharedTopicViewItem[] = [];
  for (const id of baseIds) {
    const item = state.topics.get(id);
    if (visibleFilter(item)) {
      out.push(item);
    }
  }
  return out;
}

export function getTrackProgressSummary(
  catalog: ExamTracksCatalog,
  state: TrackWorkspaceState,
  trackId: ExamTrackId,
): { studiedCount: number; totalCount: number } {
  const topics = getTopicsForTrack(catalog, state, trackId);
  const studiedCount = topics.filter(
    (topic) => state.studyStates.get(topic.id) === 'Studied',
  ).length;
  return { studiedCount, totalCount: topics.length };
}
