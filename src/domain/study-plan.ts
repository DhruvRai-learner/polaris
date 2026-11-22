import { daysRemaining, getLocalDateString, isValidCalendarDate } from './days-remaining';

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun ... 6 = Sat

export interface SchedulePreset {
  id: 'light' | 'weekday' | 'weekend';
  name: string;
  description: string;
  dailyMinutes: number;
  studyDays: WeekdayIndex[];
}

export const SCHEDULE_PRESETS: readonly SchedulePreset[] = [
  {
    id: 'light',
    name: 'Light rhythm',
    description: '30 minutes on Monday, Wednesday, and Friday',
    dailyMinutes: 30,
    studyDays: [1, 3, 5],
  },
  {
    id: 'weekday',
    name: 'Weekday rhythm',
    description: '60 minutes Monday through Friday',
    dailyMinutes: 60,
    studyDays: [1, 2, 3, 4, 5],
  },
  {
    id: 'weekend',
    name: 'Weekend-friendly',
    description: '45 minutes Tuesday, Thursday, Saturday, and Sunday',
    dailyMinutes: 45,
    studyDays: [2, 4, 6, 0],
  },
];

export interface StudyPlanConfig {
  goal: string;
  examDate: string | null;
  dailyMinutes: number;
  studyDays: WeekdayIndex[];
  notes: string;
}

export interface StudyPlanDayTask {
  date: string;
  plannedMinutes: number;
  topicName: string;
  completed: boolean;
}

export interface SavedStudyPlan {
  config: StudyPlanConfig;
  tasks: StudyPlanDayTask[];
  updatedAt: string;
}

export function clampPlannedMinutes(value: number, fallback: number): number {
  const rounded = Math.round(value);
  if (!Number.isFinite(rounded) || rounded < 1 || rounded > 1440) {
    return Math.max(1, Math.min(1440, Math.round(fallback) || 30));
  }
  return rounded;
}

/**
 * Applies a schedule preset to an existing config, changing ONLY dailyMinutes and studyDays.
 * Preserves goal, examDate, and notes verbatim.
 */
export function applySchedulePreset(
  current: StudyPlanConfig,
  presetId: SchedulePreset['id'],
): StudyPlanConfig {
  const preset = SCHEDULE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return current;
  return {
    ...current,
    dailyMinutes: preset.dailyMinutes,
    studyDays: [...preset.studyDays],
  };
}

/**
 * Generates an editable draft task list starting on todayLocal, covering at most 30 days,
 * and ending before examDate if set.
 */
export function generateStudyPlanDraft(
  config: StudyPlanConfig,
  topicNames: readonly string[],
  now: Date,
): StudyPlanDayTask[] {
  const safeMinutes = clampPlannedMinutes(config.dailyMinutes, 30);
  const todayLocal = getLocalDateString(now);
  const maxSpan =
    config.examDate && isValidCalendarDate(config.examDate)
      ? Math.max(0, Math.min(30, daysRemaining(todayLocal, config.examDate)))
      : 30;

  const daySet = new Set<number>(config.studyDays);
  const pool = topicNames.length > 0 ? topicNames : ['Focused syllabus revision'];
  const tasks: StudyPlanDayTask[] = [];
  let topicIdx = 0;

  for (let offset = 0; offset < maxSpan; offset += 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (daySet.has(d.getDay())) {
      tasks.push({
        date: getLocalDateString(d),
        plannedMinutes: safeMinutes,
        topicName: pool[topicIdx % pool.length] ?? 'Focused syllabus revision',
        completed: false,
      });
      topicIdx += 1;
    }
  }
  return tasks;
}
