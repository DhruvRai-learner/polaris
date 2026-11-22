import type { RunCredit, RunOutcome } from './types';

/**
 * Computes the par time for a mission in minutes, rounded up to the nearest 5 minutes.
 * Par time = sum of step estimates + practice duration + test duration.
 */
export function calculateParMinutes(
  studySteps: readonly { estimateMinutes: number }[],
  practice: { questionCount: number; secondsPerQuestion: number },
  test: { questionCount: number; secondsPerQuestion: number }
): number {
  const stepsMinutes = studySteps.reduce((sum, step) => sum + Math.max(0, step.estimateMinutes), 0);
  const practiceMinutes = (Math.max(0, practice.questionCount) * Math.max(0, practice.secondsPerQuestion)) / 60;
  const testMinutes = (Math.max(0, test.questionCount) * Math.max(0, test.secondsPerQuestion)) / 60;

  const rawMinutes = stepsMinutes + practiceMinutes + testMinutes;
  if (rawMinutes <= 0) {
    return 5;
  }

  return Math.ceil(rawMinutes / 5) * 5;
}

/**
 * Evaluates whether a completed run was beat, met, or missed.
 * - 'beat': finished before deadline with at least creditShareThreshold (default 10%) of the time limit remaining.
 * - 'met': finished before deadline with less than creditShareThreshold remaining.
 * - 'missed': finished after the deadline.
 */
export function evaluateRunOutcome(
  startedAt: string,
  deadlineAt: string,
  finishedAt: string,
  limitMinutes: number,
  creditShareThreshold = 0.1
): RunOutcome {
  const deadlineMs = new Date(deadlineAt).getTime();
  const finishedMs = new Date(finishedAt).getTime();
  const startedMs = new Date(startedAt).getTime();

  if (finishedMs > deadlineMs) {
    return 'missed';
  }

  const totalAllottedMs = limitMinutes > 0
    ? limitMinutes * 60_000
    : Math.max(1, deadlineMs - startedMs);

  const remainingMs = deadlineMs - finishedMs;
  const remainingFraction = remainingMs / totalAllottedMs;

  if (remainingFraction >= creditShareThreshold) {
    return 'beat';
  }

  return 'met';
}

/**
 * Evaluates whether a completed run earns full skill credit.
 * - For a mission: requires the study checklist to be complete and the short test passed.
 * - For a free task: full credit upon intentional completion.
 */
export function evaluateRunCredit(
  kind: 'mission' | 'free',
  checklistComplete: boolean,
  testPassed: boolean
): RunCredit {
  if (kind === 'free') {
    return 'full';
  }

  return checklistComplete && testPassed ? 'full' : 'none';
}

/**
 * Computes seconds remaining until deadlineAt relative to the injected now.
 * Positive = remaining, negative = overdue.
 */
export function getRemainingSeconds(deadlineAt: string, now: Date): number {
  const deadlineMs = new Date(deadlineAt).getTime();
  return Math.round((deadlineMs - now.getTime()) / 1000);
}

/**
 * Checks if the current time is within the last configured fraction (e.g. 10%) of the total limit.
 */
export function isNearDeadline(
  startedAt: string,
  deadlineAt: string,
  now: Date,
  warningFraction = 0.1
): boolean {
  const startMs = new Date(startedAt).getTime();
  const deadlineMs = new Date(deadlineAt).getTime();
  const nowMs = now.getTime();

  if (nowMs >= deadlineMs) {
    return true;
  }

  const totalDuration = Math.max(1000, deadlineMs - startMs);
  const remaining = deadlineMs - nowMs;

  return remaining / totalDuration <= warningFraction;
}
