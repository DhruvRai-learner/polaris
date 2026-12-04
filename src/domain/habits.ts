import { getLocalTodayDate } from './days-remaining';
import { DEFAULT_WEEKLY_AVAILABILITY } from './exam-tracks';
import { addDaysToIsoDate, weekdayOfIsoDate } from './study-planner';
import type {
  AvailabilityScheduleVersion,
  HabitDefinition,
  HabitExamScope,
  HabitKind,
  HabitScheduleVersion,
  HabitTargetVersion,
  StarterHabitId,
  TrackWorkspaceState,
  WeekdayIndex,
} from './types';

export const RETRIEVAL_STUDY_URL =
  'https://learninglab.psych.purdue.edu/downloads/2007/2007_Karpicke_Roediger_JML.pdf';

export interface StarterHabitTemplate {
  id: StarterHabitId;
  title: string;
  habitKind: HabitKind;
  defaultExamScope?: HabitExamScope;
  defaultTargetValue: number;
  startSmall: string;
  nextStep: string;
  howToRecordLabel: string;
  researchCitation?: {
    label: string;
    note: string;
    url: string;
  };
}

export const STARTER_HABIT_TEMPLATES: readonly StarterHabitTemplate[] = [
  {
    id: 'exam-practice',
    title: 'Exam practice',
    habitKind: 'practice',
    defaultExamScope: 'all',
    defaultTargetValue: 5,
    startSmall: 'After tea, solve 5 questions for one exam or across exams.',
    nextStep: 'Try 6 at the same difficulty.',
    howToRecordLabel: 'Logged question attempts',
  },
  {
    id: 'recall-concept',
    title: 'Recall a concept',
    habitKind: 'manual',
    defaultTargetValue: 1,
    startSmall: 'After a lecture, close the notes, recall one formula, then check it.',
    nextStep: 'Also explain when the formula applies.',
    howToRecordLabel: 'Manual check-off',
    researchCitation: {
      label: "Karpicke and Roediger's retrieval study",
      note: 'Repeated active recall strengthens later memory compared with re-reading.',
      url: RETRIEVAL_STUDY_URL,
    },
  },
  {
    id: 'learn-mistake',
    title: 'Learn from a mistake',
    habitKind: 'manual',
    defaultTargetValue: 1,
    startSmall: 'After a practice set, write why one answer was wrong.',
    nextStep: 'Also write a quick check that would catch that mistake next time.',
    howToRecordLabel: 'Manual check-off',
  },
  {
    id: 'read-beyond-syllabus',
    title: 'Read beyond the syllabus',
    habitKind: 'manual',
    defaultTargetValue: 1,
    startSmall: 'After lunch, read 2 pages of a book you chose.',
    nextStep: 'Keep the 2 pages and summarize one idea in your own words.',
    howToRecordLabel: 'Manual check-off',
  },
  {
    id: 'listen-attention',
    title: 'Listen with attention',
    habitKind: 'manual',
    defaultTargetValue: 1,
    startSmall: 'In one conversation, ask a follow-up question.',
    nextStep: 'Reflect back what you understood and let the other person clarify.',
    howToRecordLabel: 'Manual check-off',
  },
  {
    id: 'follow-through',
    title: 'Follow through',
    habitKind: 'manual',
    defaultTargetValue: 1,
    startSmall: 'Before closing the day, write down one promise and when it is due.',
    nextStep: 'Set aside a specific time to act on that promise.',
    howToRecordLabel: 'Manual check-off',
  },
];

export const AUTOMATIC_HABIT_DEFAULTS = {
  practice: {
    title: 'Practice questions',
    targetValue: 10,
    unitLabel: 'questions',
    stepDelta: 1,
    minEasier: 1,
  },
  'study-minutes': {
    title: 'Focused study time',
    targetValue: 30,
    unitLabel: 'min',
    stepDelta: 5,
    minEasier: 5,
  },
  revisions: {
    title: 'Topic revisions',
    targetValue: 1,
    unitLabel: 'revisions',
    stepDelta: 1,
    minEasier: 1,
  },
  manual: {
    title: 'Daily routine',
    targetValue: 1,
    unitLabel: 'check-in',
    stepDelta: 0,
    minEasier: 1,
  },
} as const;

export const EVERY_DAY_WEEKDAYS: readonly WeekdayIndex[] = [0, 1, 2, 3, 4, 5, 6];

export const WEEKDAY_SHORT_LABELS: Readonly<Record<WeekdayIndex, string>> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export function getStarterTemplate(id?: StarterHabitId): StarterHabitTemplate | undefined {
  return id ? STARTER_HABIT_TEMPLATES.find((item) => item.id === id) : undefined;
}

export function toLocalDateKeyFromIso(iso: string): string {
  const parsed = new Date(iso);
  if (!Number.isNaN(parsed.getTime())) {
    return getLocalTodayDate(parsed);
  }
  return iso.slice(0, 10);
}

export function getEffectiveAvailabilityOnDate(
  availabilityHistory: readonly AvailabilityScheduleVersion[],
  date: string,
): Record<WeekdayIndex, number> {
  for (let i = availabilityHistory.length - 1; i >= 0; i--) {
    const entry = availabilityHistory[i]!;
    if (entry.effectiveFrom <= date) {
      return entry.availability;
    }
  }
  return DEFAULT_WEEKLY_AVAILABILITY;
}

export function getEffectiveScheduleOnDate(
  habit: HabitDefinition,
  date: string,
): HabitScheduleVersion {
  for (let i = habit.scheduleVersions.length - 1; i >= 0; i--) {
    const entry = habit.scheduleVersions[i]!;
    if (entry.effectiveFrom <= date) {
      return entry;
    }
  }
  return (
    habit.scheduleVersions[0] ?? {
      effectiveFrom: habit.startedDate,
      mode: 'study-plan',
      at: '',
    }
  );
}

export function getEffectiveTargetOnDate(
  habit: HabitDefinition,
  date: string,
): HabitTargetVersion {
  for (let i = habit.targetVersions.length - 1; i >= 0; i--) {
    const entry = habit.targetVersions[i]!;
    if (entry.effectiveFrom <= date) {
      return entry;
    }
  }
  return (
    habit.targetVersions[0] ?? {
      effectiveFrom: habit.startedDate,
      action: 'initial',
      targetValue: 1,
      targetStepText: habit.cue || habit.title,
      at: '',
    }
  );
}

export function isHabitActiveOnDate(habit: HabitDefinition, date: string): boolean {
  if (date < habit.startedDate) {
    return false;
  }
  if (habit.archivedDate && date >= habit.archivedDate) {
    return false;
  }
  return true;
}

export function isHabitDueOnDate(
  habit: HabitDefinition,
  availabilityHistory: readonly AvailabilityScheduleVersion[],
  date: string,
): boolean {
  if (!isHabitActiveOnDate(habit, date)) {
    return false;
  }
  const weekday = weekdayOfIsoDate(date);
  const schedule = getEffectiveScheduleOnDate(habit, date);
  if (schedule.mode === 'custom') {
    return (schedule.weekdays ?? []).includes(weekday);
  }
  const availability = getEffectiveAvailabilityOnDate(availabilityHistory, date);
  return (availability[weekday] ?? 0) > 0;
}

export function findNextScheduledDueDate(
  habit: HabitDefinition,
  availabilityHistory: readonly AvailabilityScheduleVersion[],
  afterDate: string,
): string {
  for (let offset = 1; offset <= 60; offset += 1) {
    const candidate = addDaysToIsoDate(afterDate, offset);
    if (isHabitDueOnDate(habit, availabilityHistory, candidate)) {
      return candidate;
    }
  }
  return addDaysToIsoDate(afterDate, 1);
}

export function getHabitRecordedForDate(
  habit: HabitDefinition,
  workspace: TrackWorkspaceState,
  date: string,
): number {
  if (habit.kind === 'manual') {
    return habit.checkinsByDate.get(date)?.checked ? 1 : 0;
  }
  if (habit.kind === 'practice') {
    let total = 0;
    for (const rec of workspace.practice) {
      if (rec.date !== date || rec.type === 'Interview') {
        continue;
      }
      if (habit.examScope !== 'all' && rec.exam !== habit.examScope) {
        continue;
      }
      total += rec.count;
    }
    return total;
  }
  if (habit.kind === 'study-minutes') {
    let total = 0;
    for (const sess of workspace.studySessions) {
      if (sess.date === date) {
        total += sess.minutes;
      }
    }
    return total;
  }
  // Revisions: each non-undone topic revision counts once across all exam checklists.
  let total = 0;
  for (const stack of workspace.revisionStacks.values()) {
    for (const entry of stack) {
      const entryDate = entry.date || toLocalDateKeyFromIso(entry.at);
      if (entryDate === date) {
        total += 1;
      }
    }
  }
  return total;
}

export type HabitDayStatusKind =
  | 'not-started'
  | 'rest-day'
  | 'complete'
  | 'partial'
  | 'no-activity'
  | 'checked-off'
  | 'no-checkin';

export interface HabitDayEvaluation {
  habitId: string;
  date: string;
  active: boolean;
  due: boolean;
  schedule: HabitScheduleVersion;
  targetValue: number;
  targetStepText: string;
  nextStepSuggestion?: string;
  recorded: number;
  completed: boolean;
  statusKind: HabitDayStatusKind;
  statusLabel: string;
  summaryText: string;
}

export function evaluateHabitDay(
  habit: HabitDefinition,
  workspace: TrackWorkspaceState,
  date: string,
): HabitDayEvaluation {
  const active = isHabitActiveOnDate(habit, date);
  const schedule = getEffectiveScheduleOnDate(habit, date);
  const target = getEffectiveTargetOnDate(habit, date);
  const targetValue = Math.max(1, target.targetValue);
  const recorded = getHabitRecordedForDate(habit, workspace, date);

  if (!active) {
    return {
      habitId: habit.id,
      date,
      active: false,
      due: false,
      schedule,
      targetValue,
      targetStepText: target.targetStepText,
      nextStepSuggestion: target.nextStepSuggestion,
      recorded,
      completed: false,
      statusKind: 'not-started',
      statusLabel: date < habit.startedDate ? 'Before habit start' : 'Archived',
      summaryText: date < habit.startedDate ? 'Not started yet' : 'Archived',
    };
  }

  const due = isHabitDueOnDate(habit, workspace.availabilityHistory, date);
  if (!due) {
    return {
      habitId: habit.id,
      date,
      active: true,
      due: false,
      schedule,
      targetValue,
      targetStepText: target.targetStepText,
      nextStepSuggestion: target.nextStepSuggestion,
      recorded,
      completed: false,
      statusKind: 'rest-day',
      statusLabel: 'Rest day',
      summaryText: recorded > 0 ? `Rest day · ${recorded} logged` : 'Rest day',
    };
  }

  if (habit.kind === 'manual') {
    const completed = recorded >= 1;
    const statusLabel = completed ? '1/1 · Checked off' : 'No check-in';
    return {
      habitId: habit.id,
      date,
      active: true,
      due: true,
      schedule,
      targetValue: 1,
      targetStepText: target.targetStepText,
      nextStepSuggestion: target.nextStepSuggestion,
      recorded,
      completed,
      statusKind: completed ? 'checked-off' : 'no-checkin',
      statusLabel,
      summaryText: statusLabel,
    };
  }

  const completed = recorded >= targetValue;
  if (completed) {
    const label = `${recorded}/${targetValue} · Complete`;
    return {
      habitId: habit.id,
      date,
      active: true,
      due: true,
      schedule,
      targetValue,
      targetStepText: target.targetStepText,
      nextStepSuggestion: target.nextStepSuggestion,
      recorded,
      completed: true,
      statusKind: 'complete',
      statusLabel: label,
      summaryText: label,
    };
  }
  if (recorded > 0) {
    const label = `${recorded}/${targetValue} · Partial`;
    return {
      habitId: habit.id,
      date,
      active: true,
      due: true,
      schedule,
      targetValue,
      targetStepText: target.targetStepText,
      nextStepSuggestion: target.nextStepSuggestion,
      recorded,
      completed: false,
      statusKind: 'partial',
      statusLabel: label,
      summaryText: label,
    };
  }
  const label = `0/${targetValue} · No activity logged`;
  return {
    habitId: habit.id,
    date,
    active: true,
    due: true,
    schedule,
    targetValue,
    targetStepText: target.targetStepText,
    nextStepSuggestion: target.nextStepSuggestion,
    recorded: 0,
    completed: false,
    statusKind: 'no-activity',
    statusLabel: label,
    summaryText: label,
  };
}

export function listScheduledDueDates(
  habit: HabitDefinition,
  availabilityHistory: readonly AvailabilityScheduleVersion[],
  endDate: string,
): string[] {
  if (endDate < habit.startedDate) {
    return [];
  }
  const minScanStart = addDaysToIsoDate(endDate, -365);
  const scanStart = habit.startedDate > minScanStart ? habit.startedDate : minScanStart;
  const dueDates: string[] = [];
  let cursor = scanStart;
  for (let i = 0; i <= 366 && cursor <= endDate; i += 1) {
    if (isHabitDueOnDate(habit, availabilityHistory, cursor)) {
      dueDates.push(cursor);
    }
    cursor = addDaysToIsoDate(cursor, 1);
  }
  return dueDates;
}

export interface ProgressiveOverloadSuggestion {
  habitId: string;
  windowDays: HabitDayEvaluation[];
  metCount: number;
  nextDueDate: string;
  currentTargetValue: number;
  currentStepText: string;
  suggestedTargetValue: number;
  suggestedStepText: string;
  easierTargetValue: number;
  easierStepText: string;
  evaluatedWindowEnd: string;
}

function buildNextNumericStepText(
  habit: HabitDefinition,
  nextValue: number,
  currentStepText: string,
): string {
  if (habit.kind === 'practice') {
    if (habit.templateId === 'exam-practice' && habit.targetVersions.length <= 1 && nextValue === 6) {
      return 'Try 6 at the same difficulty.';
    }
    return `Solve ${nextValue} questions at the same difficulty.`;
  }
  if (habit.kind === 'study-minutes') {
    return `Complete ${nextValue} focused study minutes on scheduled study days.`;
  }
  if (habit.kind === 'revisions') {
    return `Log ${nextValue} topic revision${nextValue === 1 ? '' : 's'} on scheduled study days.`;
  }
  return currentStepText;
}

export function evaluateProgressiveOverload(
  habit: HabitDefinition,
  workspace: TrackWorkspaceState,
  todayLocal: string = getLocalTodayDate(),
): ProgressiveOverloadSuggestion | null {
  if (habit.archivedDate && todayLocal >= habit.archivedDate) {
    return null;
  }
  const dueDates = listScheduledDueDates(habit, workspace.availabilityHistory, todayLocal);
  if (dueDates.length < 5) {
    return null;
  }

  const windowDates = dueDates.slice(-5);
  const windowDays = windowDates.map((d) => evaluateHabitDay(habit, workspace, d));
  const metCount = windowDays.filter((d) => d.completed).length;
  if (metCount < 4) {
    return null;
  }

  const latestTarget = habit.targetVersions.at(-1);
  if (latestTarget && latestTarget.action !== 'initial') {
    // Already scheduled a change for a future date.
    if (latestTarget.effectiveFrom > todayLocal) {
      return null;
    }
    // Accepted/eased/customized target: wait until all 5 due days are under the new target.
    if (
      (latestTarget.action === 'accept-step' ||
        latestTarget.action === 'easier' ||
        latestTarget.action === 'custom') &&
      windowDates[0]! < latestTarget.effectiveFrom
    ) {
      return null;
    }
    // Student explicitly kept current target: suppress prompt for 5 scheduled days.
    if (
      latestTarget.action === 'keep' &&
      latestTarget.evaluatedWindowEnd &&
      windowDates[0]! <= latestTarget.evaluatedWindowEnd
    ) {
      return null;
    }
  }

  const currentTarget = getEffectiveTargetOnDate(habit, todayLocal);
  const nextDueDate = findNextScheduledDueDate(habit, workspace.availabilityHistory, todayLocal);
  const defaults = AUTOMATIC_HABIT_DEFAULTS[habit.kind];
  const suggestedTargetValue =
    habit.kind === 'manual' ? 1 : currentTarget.targetValue + defaults.stepDelta;
  const easierTargetValue =
    habit.kind === 'manual'
      ? 1
      : Math.max(defaults.minEasier, currentTarget.targetValue - defaults.stepDelta);

  const template = getStarterTemplate(habit.templateId);
  const suggestedStepText =
    habit.kind === 'manual'
      ? currentTarget.nextStepSuggestion ||
        template?.nextStep ||
        'Keep the core step and explain or summarize one key point in your own words.'
      : buildNextNumericStepText(habit, suggestedTargetValue, currentTarget.targetStepText);

  const easierStepText =
    habit.kind === 'manual'
      ? template?.startSmall || currentTarget.targetStepText
      : buildNextNumericStepText(habit, easierTargetValue, currentTarget.targetStepText);

  return {
    habitId: habit.id,
    windowDays,
    metCount,
    nextDueDate,
    currentTargetValue: currentTarget.targetValue,
    currentStepText: currentTarget.targetStepText,
    suggestedTargetValue,
    suggestedStepText,
    easierTargetValue,
    easierStepText,
    evaluatedWindowEnd: windowDates[windowDates.length - 1]!,
  };
}

export function formatScheduleSummary(
  schedule: HabitScheduleVersion,
  availabilityHistory: readonly AvailabilityScheduleVersion[],
  referenceDate: string,
): string {
  const activeDays =
    schedule.mode === 'custom'
      ? (schedule.weekdays ?? [])
      : ([0, 1, 2, 3, 4, 5, 6] as WeekdayIndex[]).filter(
          (day) => (getEffectiveAvailabilityOnDate(availabilityHistory, referenceDate)[day] ?? 0) > 0,
        );

  const prefix = schedule.mode === 'study-plan' ? 'Study plan' : 'Custom days';
  if (activeDays.length === 7) {
    return `${prefix} (Every day)`;
  }
  if (activeDays.length === 0) {
    return `${prefix} (No active days)`;
  }
  const names = activeDays.map((d) => WEEKDAY_SHORT_LABELS[d]).join(', ');
  return `${prefix} (${names})`;
}
