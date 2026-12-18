import type { QuestionFlag, StudySlotTask, TodaySessionRecommendation } from '@/domain/types';

function splitMinutes(
  total: number,
  weightedTasks: Array<Omit<StudySlotTask, 'minutes'> & { weight: number }>,
): StudySlotTask[] {
  const tasks = weightedTasks.filter((task) => task.weight > 0);
  if (tasks.length === 0) return [];

  const remaining = total - tasks.length;
  const allocations = tasks.map((task) => {
    const exact = remaining * task.weight;
    return { task, minutes: Math.floor(exact), remainder: exact - Math.floor(exact) };
  });
  const unassigned = total - tasks.length - allocations.reduce((sum, item) => sum + item.minutes, 0);
  const byRemainder = [...allocations].sort((a, b) => b.remainder - a.remainder);
  for (let index = 0; index < unassigned; index += 1) {
    byRemainder[index % byRemainder.length]!.minutes += 1;
  }
  return allocations.map(({ task, minutes }) => ({
    label: task.label,
    kind: task.kind,
    minutes: minutes + 1,
  }));
}

export function buildLocalStudyPlan(
  requestedMinutes: number,
  recommendation: TodaySessionRecommendation,
  openFlag?: QuestionFlag,
): StudySlotTask[] {
  const total = Math.max(1, Math.min(1440, Math.round(requestedMinutes)));
  const studyLabel = recommendation.title;
  if (total < 3) return [{ label: studyLabel, kind: 'study', minutes: total }];

  const tasks = openFlag
    ? splitMinutes(total, [
        {
          label: `Retry ${openFlag.sourceLabel || openFlag.topic || 'one flagged question'}`,
          kind: 'review',
          weight: 0.25,
        },
        { label: studyLabel, kind: 'study', weight: 0.6 },
        { label: 'Recall the key ideas from memory', kind: 'recall', weight: 0.15 },
      ])
    : splitMinutes(total, [
        { label: studyLabel, kind: 'study', weight: 0.65 },
        { label: 'Solve practice questions on this topic', kind: 'practice', weight: 0.25 },
        { label: 'Recall the key ideas from memory', kind: 'recall', weight: 0.1 },
      ]);

  return tasks;
}
