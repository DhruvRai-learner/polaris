import { useEffect, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { contentLoader } from '@/data/content/loader';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import {
  getGateTopicsForSharedTopic,
  getRevisionSheetsForSharedTopic,
  getSelectedTracksCoveringTopic,
} from '@/domain/exam-tracks';
import { weekdayOfIsoDate } from '@/domain/study-planner';
import { masteryFor } from '@/domain/mastery';
import { TopicMastery } from '@/features/tracker/TopicMastery';
import type { ExamTrackId } from '@/domain/types';

export type SessionResult = {
  minutes: number;
  topic?: string;
  exam?: ExamTrackId;
  date: string;
};

export function SessionSummary({ result, close }: { result: SessionResult; close: () => void }) {
  const router = useInRouterContext();
  const [ws, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  useEffect(() => storageAdapter.subscribe(() => setWorkspace(storageAdapter.getTrackWorkspaceState())), []);
  const { topic, date, minutes } = result;
  const catalog = getExamTracksCatalog();
  const goal = ws.availability[weekdayOfIsoDate(date)];
  const studied = ws.studySessions.filter(s => s.date === date).reduce((sum, s) => sum + s.minutes, 0);
  const choices = topic ? getSelectedTracksCoveringTopic(catalog, ws, topic) : [];
  const exam = result.exam ?? (choices.length === 1 ? choices[0] : undefined);
  const tracks = exam ? [exam, ...choices.filter(id => id !== exam)] : choices;
  const progress = topic && exam ? masteryFor(ws, exam, topic) : undefined;
  const builtIn = topic && exam === 'gate-ec' && getGateTopicsForSharedTopic(catalog, topic)
    .find(id => contentLoader.getQuestionsForTopic(id).length);
  const flag = topic && [...ws.flags.values()].find(item =>
    !item.reviewed && item.topic === topic && (!item.exam || tracks.includes(item.exam)) &&
    (!exam || !item.exam || item.exam === exam)
  );
  const sheet = topic && getRevisionSheetsForSharedTopic(topic)[0];
  const revisions = topic ? ws.revisionStacks.get(topic) ?? [] : [];
  const revise = topic && sheet && ws.studyStates.get(topic) === 'Studied' &&
    !revisions.some(entry => entry.date === date) &&
    new Set(revisions.map(entry => entry.date).filter(Boolean)).size < 3;

  function action(to: string, label: string) {
    return router ? <Link to={to}>{label}</Link> : <a href={to}>{label}</a>;
  }

  return (
    <section className="session-summary" aria-label="Session summary">
      <span className="today-kicker">Session saved</span>
      <h2 role="status">{minutes} min · {topic ? ws.topics.get(topic)?.name ?? 'Study session' : 'Free focus'}</h2>
      <p>{studied} {goal ? 'of ' + goal + ' ' : ''}minutes today{goal && studied >= goal ? ' · Daily target reached' : ''}</p>
      {progress && !progress.mastered && <p>{progress.gaps.join(' · ') || 'All mastery targets reached'}</p>}
      {topic && tracks.map(id => <TopicMastery key={id} workspace={ws} topic={topic} exam={id} />)}
      {topic && choices.length > 1 && <p>Study is shared. Choose an exam when logging practice.</p>}
      <div className="mastery-actions">
        {flag && action('/practice?tab=flags', 'Review flagged questions')}
        {revise && sheet && action('/sheets/' + sheet.id, 'Revise with the sheet')}
        {topic && (builtIn
          ? action('/practice?topicId=' + encodeURIComponent(builtIn), 'Practice this topic')
          : action('/practice?tab=log&sharedTopic=' + encodeURIComponent(topic), 'Log outside practice'))}
        {action('/', 'Back to Today')}
        <button onClick={close}>Close summary</button>
      </div>
    </section>
  );
}
