import type {
  AvailabilityConflictItem,
  AvailabilityConflictPreview,
  CatchUpSuggestion,
  ExamTrackId,
  ExamTracksCatalog,
  QuestionFlag,
  StudyMilestone,
  StudySessionBooking,
  TodaySessionRecommendation,
  TrackWorkspaceState,
  WeekdayIndex,
} from './types';
import {
  DEFAULT_WEEKLY_AVAILABILITY,
  getExamTrackMeta,
  getSelectedTracksCoveringTopic,
  getTopicsForTrack,
  normalizeWeeklyAvailability,
} from './exam-tracks';

export { DEFAULT_WEEKLY_AVAILABILITY, normalizeWeeklyAvailability };

/**
 * Computes day of week (0 = Sun .. 6 = Sat) for YYYY-MM-DD in UTC so local timezones
 * never shift calendar dates across midnight boundaries.
 */
export function weekdayOfIsoDate(dateStr: string): WeekdayIndex {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return 1;
  }
  const dt = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!));
  return dt.getUTCDay() as WeekdayIndex;
}

export function addDaysToIsoDate(dateStr: string, offsetDays: number): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateStr;
  }
  const dt = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]! + offsetDays));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pickBestTopicForExam(
  catalog: ExamTracksCatalog,
  workspace: TrackWorkspaceState,
  examId: ExamTrackId,
  excludedTopicIds: ReadonlySet<string>,
): { id: string; name: string } | undefined {
  const candidates = getTopicsForTrack(catalog, workspace, examId).filter(
    (t) =>
      !t.isHidden &&
      workspace.studyStates.get(t.id) !== 'Studied' &&
      !excludedTopicIds.has(t.id),
  );
  if (candidates.length === 0) return undefined;
  const studyingFirst = candidates.find((t) => workspace.studyStates.get(t.id) === 'Studying');
  const chosen = studyingFirst ?? candidates[0]!;
  return { id: chosen.id, name: chosen.name };
}

function findNextUnfinishedSharedTopic(
  catalog: ExamTracksCatalog,
  workspace: TrackWorkspaceState,
  excludedTopicIds: ReadonlySet<string>,
): { id: string; name: string; coveringExams: ExamTrackId[] } | undefined {
  if (workspace.selectedTracks.length < 2) {
    return undefined;
  }
  const candidates: Array<{
    id: string;
    name: string;
    coveringExams: ExamTrackId[];
    studying: boolean;
  }> = [];

  for (const topic of workspace.topics.values()) {
    if (topic.isHidden || excludedTopicIds.has(topic.id)) continue;
    if (workspace.studyStates.get(topic.id) === 'Studied') continue;
    const covering = getSelectedTracksCoveringTopic(catalog, workspace, topic.id);
    if (covering.length >= 2) {
      candidates.push({
        id: topic.id,
        name: topic.name,
        coveringExams: covering,
        studying: workspace.studyStates.get(topic.id) === 'Studying',
      });
    }
  }

  if (candidates.length === 0) return undefined;
  const studyingPick = candidates.find((c) => c.studying);
  return studyingPick ?? candidates[0];
}

function findNextUnreviewedFlag(
  workspace: TrackWorkspaceState,
  excludedFlagIds: ReadonlySet<string>,
): QuestionFlag | undefined {
  const unreviewed = [...workspace.flags.values()]
    .filter((flag) => !flag.reviewed && !excludedFlagIds.has(flag.id))
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
  return unreviewed[0];
}

function findNextSingleExamTopic(
  catalog: ExamTracksCatalog,
  workspace: TrackWorkspaceState,
  excludedTopicIds: ReadonlySet<string>,
): { exam: ExamTrackId; id: string; name: string } | undefined {
  for (const exam of workspace.selectedTracks) {
    const topics = getTopicsForTrack(catalog, workspace, exam).filter(
      (t) =>
        !t.isHidden &&
        workspace.studyStates.get(t.id) !== 'Studied' &&
        !excludedTopicIds.has(t.id),
    );
    const studyingPick = topics.find((t) => workspace.studyStates.get(t.id) === 'Studying');
    const chosen = studyingPick ?? topics[0];
    if (chosen) {
      return { exam, id: chosen.id, name: chosen.name };
    }
  }
  return undefined;
}

/**
 * Computes the single best study session recommendation for `targetDate` (defaults to `todayLocal`)
 * following Polaris's 4-tier priority waterfall:
 *   0. Existing confirmed booking on `targetDate`
 *   1. Nearest upcoming exam or mock milestone (`m.date >= targetDate`)
 *   2. Unfinished shared topic covered by >= 2 active tracks
 *   3. Unreviewed flagged question
 *   4. Unfinished topic from one selected exam
 */
export function computeTodayRecommendation(input: {
  todayLocal: string;
  catalog: ExamTracksCatalog;
  workspace: TrackWorkspaceState;
  targetDate?: string;
  excludedTopicIds?: ReadonlySet<string>;
  excludedFlagIds?: ReadonlySet<string>;
}): TodaySessionRecommendation {
  const targetDate = input.targetDate ?? input.todayLocal;
  const weekday = weekdayOfIsoDate(targetDate);
  const availMinutes = input.workspace.availability[weekday];
  const plannedMinutes = availMinutes > 0 ? availMinutes : 60;
  const excludedTopics = input.excludedTopicIds ?? new Set<string>();
  const excludedFlags = input.excludedFlagIds ?? new Set<string>();

  // 0. Confirmed booking already on targetDate (not completed/declined/missed)
  const confirmedToday = input.workspace.bookings.find(
    (b) => b.date === targetDate && b.status === 'confirmed',
  );
  if (confirmedToday) {
    const examName = confirmedToday.exam
      ? getExamTrackMeta(input.catalog, confirmedToday.exam)?.name ?? confirmedToday.exam
      : null;
    return {
      date: targetDate,
      plannedMinutes: confirmedToday.plannedMinutes,
      reasonKind: 'confirmed-booking',
      title: confirmedToday.label,
      subtitle: examName
        ? `Confirmed booking for ${examName} on ${targetDate}`
        : `Confirmed study booking for ${targetDate}`,
      ctaLabel: 'Start Session',
      exam: confirmedToday.exam,
      topicId: confirmedToday.topicId,
      flagId: confirmedToday.flagId,
      milestoneId: confirmedToday.milestoneId,
      bookingId: confirmedToday.id,
    };
  }

  // 1. Nearest upcoming exam or mock milestone on/after targetDate
  const upcomingMilestones = [...input.workspace.milestones]
    .filter((m) => m.date >= targetDate && input.workspace.selectedTracks.includes(m.exam))
    .sort((a, b) => {
      const byDate = a.date.localeCompare(b.date);
      if (byDate !== 0) return byDate;
      if (a.kind !== b.kind) return a.kind === 'mock' ? -1 : 1;
      return a.at.localeCompare(b.at);
    });

  if (upcomingMilestones.length > 0) {
    const nearest = upcomingMilestones[0]!;
    const examMeta = getExamTrackMeta(input.catalog, nearest.exam);
    const examName = examMeta?.name ?? nearest.exam;
    const topicPick = pickBestTopicForExam(
      input.catalog,
      input.workspace,
      nearest.exam,
      excludedTopics,
    );
    return {
      date: targetDate,
      plannedMinutes,
      reasonKind: 'upcoming-milestone',
      title: `${examName} prep: ${nearest.label}`,
      subtitle: topicPick
        ? `Nearest upcoming ${nearest.kind} on ${nearest.date} · Focus topic: ${topicPick.name}`
        : `Nearest upcoming ${nearest.kind} on ${nearest.date}`,
      ctaLabel: 'Start Session',
      exam: nearest.exam,
      milestoneId: nearest.id,
      topicId: topicPick?.id,
    };
  }

  // 2. Unfinished shared topic across >= 2 selected exams
  const sharedTopic = findNextUnfinishedSharedTopic(
    input.catalog,
    input.workspace,
    excludedTopics,
  );
  if (sharedTopic) {
    const examNames = sharedTopic.coveringExams
      .map((id) => getExamTrackMeta(input.catalog, id)?.name ?? id)
      .join(' + ');
    return {
      date: targetDate,
      plannedMinutes,
      reasonKind: 'shared-topic',
      title: `Study shared topic: ${sharedTopic.name}`,
      subtitle: `Shared across ${examNames} — progress carries into all covering checklists`,
      ctaLabel: 'Start Session',
      exam: null,
      topicId: sharedTopic.id,
    };
  }

  // 3. Unreviewed flagged question
  const flagged = findNextUnreviewedFlag(input.workspace, excludedFlags);
  if (flagged) {
    const examName = flagged.exam
      ? getExamTrackMeta(input.catalog, flagged.exam)?.name ?? flagged.exam
      : 'Review';
    return {
      date: targetDate,
      plannedMinutes,
      reasonKind: 'flagged-question',
      title: `Revisit flagged question ${flagged.questionRef}${flagged.sourceLabel ? ` (${flagged.sourceLabel})` : ''}`,
      subtitle: `${examName} · ${flagged.note || 'Review solution and retry if needed'}`,
      ctaLabel: 'Start Session',
      exam: flagged.exam,
      topicId: flagged.topic,
      flagId: flagged.id,
    };
  }

  // 4. Unfinished topic from one selected exam
  const singlePick = findNextSingleExamTopic(
    input.catalog,
    input.workspace,
    excludedTopics,
  );
  if (singlePick) {
    const examName = getExamTrackMeta(input.catalog, singlePick.exam)?.name ?? singlePick.exam;
    return {
      date: targetDate,
      plannedMinutes,
      reasonKind: 'single-exam-topic',
      title: `${examName}: ${singlePick.name}`,
      subtitle: `Next unfinished topic in ${examName}`,
      ctaLabel: 'Start Session',
      exam: singlePick.exam,
      topicId: singlePick.id,
    };
  }

  // Fallback when every syllabus topic & flag is finished
  return {
    date: targetDate,
    plannedMinutes,
    reasonKind: 'single-exam-topic',
    title: 'Mixed Timed Revision Block',
    subtitle: 'All active syllabus topics are studied and flagged items reviewed.',
    ctaLabel: 'Start Session',
    exam: input.workspace.selectedTracks[0] ?? 'gate-ec',
  };
}

/**
 * Builds an editable draft schedule across `horizonDays` from `todayLocal`, preserving
 * completed & confirmed bookings untouched while filling open available weekdays.
 */
export function buildScheduleDraft(input: {
  todayLocal: string;
  horizonDays?: number;
  availability: Record<WeekdayIndex, number>;
  milestones: readonly StudyMilestone[];
  existingBookings: readonly StudySessionBooking[];
  catalog: ExamTracksCatalog;
  workspace: TrackWorkspaceState;
}): StudySessionBooking[] {
  const horizon = Math.max(1, Math.min(60, input.horizonDays ?? 14));
  const simWorkspace: TrackWorkspaceState = {
    ...input.workspace,
    availability: input.availability,
    milestones: [...input.milestones],
    bookings: [...input.existingBookings],
  };

  const occupiedByDate = new Map<string, StudySessionBooking>();
  for (const booking of input.existingBookings) {
    if (booking.status === 'confirmed' || booking.status === 'completed') {
      occupiedByDate.set(booking.date, booking);
    }
  }

  const excludedTopicIds = new Set<string>();
  const excludedFlagIds = new Set<string>();
  for (const booking of occupiedByDate.values()) {
    if (booking.topicId && booking.reasonKind !== 'upcoming-milestone') {
      excludedTopicIds.add(booking.topicId);
    }
    if (booking.flagId) {
      excludedFlagIds.add(booking.flagId);
    }
  }

  const draft: StudySessionBooking[] = [];
  for (let i = 0; i < horizon; i++) {
    const dateStr = addDaysToIsoDate(input.todayLocal, i);
    const existing = occupiedByDate.get(dateStr);
    if (existing) {
      draft.push(existing);
      continue;
    }

    const weekday = weekdayOfIsoDate(dateStr);
    const mins = input.availability[weekday];
    if (mins <= 0) {
      continue;
    }

    const rec = computeTodayRecommendation({
      todayLocal: input.todayLocal,
      targetDate: dateStr,
      catalog: input.catalog,
      workspace: simWorkspace,
      excludedTopicIds,
      excludedFlagIds,
    });

    if (rec.topicId) {
      excludedTopicIds.add(rec.topicId);
    }
    if (rec.flagId) {
      excludedFlagIds.add(rec.flagId);
    }

    draft.push({
      id: `bk-${dateStr}-${i}`,
      at: `${dateStr}T08:00:00.000Z`,
      date: dateStr,
      plannedMinutes: mins,
      reasonKind: rec.reasonKind,
      label: rec.title,
      exam: rec.exam ?? null,
      topicId: rec.topicId,
      flagId: rec.flagId,
      milestoneId: rec.milestoneId,
      status: 'draft',
    });
  }

  return draft;
}

/**
 * Finds the nearest free day starting from `startDate` where available minutes >= `minMinutes`
 * and no confirmed or completed booking already occupies that date.
 */
export function findNextFreeSlot(input: {
  startDate: string;
  minMinutes: number;
  availability: Record<WeekdayIndex, number>;
  occupiedDates: ReadonlySet<string>;
  maxLookaheadDays?: number;
}): { date: string; minutes: number } | undefined {
  const maxDays = input.maxLookaheadDays ?? 28;
  for (let i = 0; i < maxDays; i++) {
    const candidate = addDaysToIsoDate(input.startDate, i);
    if (input.occupiedDates.has(candidate)) {
      continue;
    }
    const avail = input.availability[weekdayOfIsoDate(candidate)];
    if (avail >= input.minMinutes) {
      return { date: candidate, minutes: avail };
    }
  }
  return undefined;
}

/**
 * Identifies overdue uncompleted bookings (`date < todayLocal`) that have not been declined
 * and pairs each with the next free slot that fits its `plannedMinutes` without disturbing
 * any existing confirmed or completed booking.
 */
export function findMissedBookingsAndCatchUpSlots(input: {
  todayLocal: string;
  availability: Record<WeekdayIndex, number>;
  bookings: readonly StudySessionBooking[];
}): CatchUpSuggestion[] {
  const occupiedDates = new Set<string>();
  for (const bk of input.bookings) {
    if (
      (bk.status === 'confirmed' || bk.status === 'completed') &&
      bk.date >= input.todayLocal
    ) {
      occupiedDates.add(bk.date);
    }
  }

  const missed = input.bookings
    .filter(
      (bk) =>
        bk.date < input.todayLocal &&
        (bk.status === 'confirmed' || bk.status === 'missed') &&
        !bk.catchUpDeclined,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const suggestions: CatchUpSuggestion[] = [];
  for (const booking of missed) {
    const slot = findNextFreeSlot({
      startDate: input.todayLocal,
      minMinutes: booking.plannedMinutes,
      availability: input.availability,
      occupiedDates,
    });
    if (slot) {
      occupiedDates.add(slot.date);
      suggestions.push({
        booking,
        suggestedDate: slot.date,
        suggestedMinutes: slot.minutes,
      });
    }
  }

  return suggestions;
}

/**
 * Evaluates a candidate or saved weekly availability map against existing bookings:
 *  - Completed sessions & their logged minutes are ALWAYS preserved
 *  - Confirmed bookings that still fit stay in place
 *  - Confirmed bookings that no longer fit surface explicit conflict details & suggested moves
 *    WITHOUT mutating any confirmed booking until the user explicitly confirms.
 */
export function evaluateAvailabilityChange(input: {
  todayLocal: string;
  nextAvailability: Record<WeekdayIndex, number>;
  bookings: readonly StudySessionBooking[];
}): AvailabilityConflictPreview {
  const completedPreserved: StudySessionBooking[] = [];
  const stillFitting: StudySessionBooking[] = [];
  const conflicts: AvailabilityConflictItem[] = [];

  const occupiedDates = new Set<string>();
  for (const bk of input.bookings) {
    if (bk.status === 'completed' || (bk.status === 'confirmed' && bk.date >= input.todayLocal)) {
      occupiedDates.add(bk.date);
    }
  }

  for (const bk of input.bookings) {
    if (bk.status === 'completed') {
      completedPreserved.push(bk);
      continue;
    }
    if (bk.status !== 'confirmed' || bk.date < input.todayLocal) {
      continue;
    }
    const avail = input.nextAvailability[weekdayOfIsoDate(bk.date)];
    if (avail >= bk.plannedMinutes || bk.keepConflict) {
      stillFitting.push(bk);
    } else {
      const slot = findNextFreeSlot({
        startDate: input.todayLocal,
        minMinutes: bk.plannedMinutes,
        availability: input.nextAvailability,
        occupiedDates,
      });
      if (slot) {
        occupiedDates.add(slot.date);
      }
      conflicts.push({
        booking: bk,
        availableMinutes: avail,
        suggestedDate: slot?.date,
        suggestedMinutes: slot?.minutes,
      });
    }
  }

  return {
    completedPreserved,
    stillFitting,
    conflicts,
  };
}

