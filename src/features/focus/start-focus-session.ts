import { storageAdapter } from '@/data/storage/storage-adapter';
import type { TodaySessionRecommendation } from '@/domain/types';

/** Starts the same Today recommendation from any route and ties it to its booking. */
export function startFocusSession(
  recommendation: TodaySessionRecommendation,
  navigate: (path: string) => void,
): void {
  if (storageAdapter.getActiveRun()) {
    navigate('/focus');
    return;
  }

  const startTime = new Date();
  const limitMinutes = recommendation.bookingId
    ? recommendation.plannedMinutes
    : Math.max(5, Math.min(240, recommendation.plannedMinutes));
  const deadline = new Date(startTime.getTime() + limitMinutes * 60_000);
  const runId = `run-${Date.now()}`;

  storageAdapter.startRun({
    id: runId,
    kind: 'free',
    taskLabel: recommendation.title,
    topicId: recommendation.topicId,
    sharedTopicId: recommendation.topicId,
    examTrackId: recommendation.exam ?? null,
    flagId: recommendation.flagId,
    bookingId: recommendation.bookingId,
    startedAt: startTime.toISOString(),
    deadlineAt: deadline.toISOString(),
    limitMinutes,
    awayMs: 0,
  });

  storageAdapter.appendEvent({
    id: `ev-${Date.now()}`,
    kind: 'run_started',
    at: startTime.toISOString(),
    payload: {
      kind: 'free',
      taskLabel: recommendation.title,
      limitMinutes,
    },
  });

  navigate('/focus');
}
