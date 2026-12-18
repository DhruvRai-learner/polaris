import type { Topic, TopicProgress } from '@/domain/types';
import './StudyMetrics.css';
import { examProgress } from './StudyInsights';
import type { TrackWorkspaceState } from '@/domain/types';

type TopicCounts = { mastered: number; topics: number; lecturesDone: number; lectures: number };

export function countTopicProgress(topics: Topic[], progress: Record<string, TopicProgress>): TopicCounts {
  const result = { mastered: 0, topics: topics.length, lecturesDone: 0, lectures: 0 };
  for (const topic of topics) {
    const row = progress[topic.id];
    if (row?.status === 'mastered') result.mastered++;
    result.lectures += topic.lectureTotal;
    result.lecturesDone += Math.min(topic.lectureTotal, Math.max(0, row?.lecturesDone ?? 0));
  }
  return result;
}

export function getDailyPace(counts: TopicCounts, remainingDays: number | null) {
  const lecturesLeft = counts.lectures - counts.lecturesDone;
  return remainingDays !== null && remainingDays >= 0
    ? (lecturesLeft / Math.max(1, remainingDays)).toFixed(2)
    : null;
}

export function StudyMetrics({ counts, remainingDays, mistakeCount, workspace }: {
  workspace?: TrackWorkspaceState;
  counts: TopicCounts;
  remainingDays: number | null;
  mistakeCount: number;
}) {
  const pin = workspace?.primaryExam;
  const summary = pin && workspace ? examProgress(workspace,pin) : counts;
  const pace = pin && pin !== 'gate-ec' ? null : getDailyPace(counts, remainingDays);
  return (
    <dl className="study-metrics" aria-label="Study summary">
      <div>
        <dt>Syllabus Mastery</dt>
        <dd>{summary.mastered} <small>/ {summary.topics} topics</small></dd>
      </div>
      <div>
        <dt>Days Remaining</dt>
        <dd>{remainingDays === null ? 'Unset' : remainingDays < 0 ? 'Passed' : remainingDays}</dd>
      </div>
      <div>
        <dt>Daily Pace</dt>
        <dd>{pace ?? 'Unavailable'} {pace !== null && <small>lectures / day</small>}</dd>
      </div>
      <div>
        <dt>Mistake Queue</dt>
        <dd>{mistakeCount} <small>{mistakeCount === 1 ? 'question' : 'questions'}</small></dd>
      </div>
    </dl>
  );
}

export function TopicProgressBar({ done, total, label }: { done: number; total: number; label: string }) {
  if (total <= 0) return null;
  return <progress className="topic-progress-line" max={total} value={done} aria-label={label} />;
}
