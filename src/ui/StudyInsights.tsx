import { useState } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getTopicsForTrack } from '@/domain/exam-tracks';
import { addDaysToIsoDate } from '@/domain/study-planner';
import type { ExamTrackId, TrackWorkspaceState } from '@/domain/types';

export function examProgress(workspace: TrackWorkspaceState, exam: ExamTrackId) {
  const catalog = getExamTracksCatalog();
  const topics = getTopicsForTrack(catalog, workspace, exam);
  const mastered = topics.filter(t => {
    const decision = workspace.mastery?.get(exam + '/' + t.id);
    return decision === 'manual' || decision === 'accepted';
  }).length;
  return { exam, name: catalog.tracks.find(t => t.id === exam)?.name, mastered, topics: topics.length,
    studied: topics.filter(t => workspace.studyStates.get(t.id) === 'Studied').length,
    questions: workspace.practice.filter(p => p.exam === exam).reduce((n,p) => n + p.count, 0) };
}

export function TrackComparison({ workspace }: { workspace: TrackWorkspaceState }) {
  const exams = workspace.selectedTracks.map(exam => examProgress(workspace, exam));
  return <details className="hy-box compare-tracks">
    <summary>Compare exams <small>{exams.length} selected</small></summary>
    <div className="compare-grid">{exams.map(e => <article key={e.exam}>
      <strong>{e.name}</strong>
      {e.exam === workspace.primaryExam && <small>Primary exam</small>}
      <p>{e.mastered} / {e.topics} mastered</p>
      <progress aria-label={e.name + ' mastery'} max={e.topics || 1} value={e.mastered}/>
      <p>{e.studied} studied · {e.questions} questions</p>
    </article>)}</div>
    <p>Study and revision carry across exams. Mastery uses the scored practice and decisions for each exam. Retries count only toward volume.</p>
  </details>;
}

export function studyActivity(today: string, workspace: TrackWorkspaceState) {
  const revisions = [...workspace.revisionStacks.values()].flat();
  return Array.from({length:28}, (_,i) => {
    const date = addDaysToIsoDate(today,i-27);
    const minutes = workspace.studySessions.reduce((n,s) => s.date === date ? n+s.minutes : n,0);
    const questions = workspace.practice.reduce((n,s) => s.date === date ? n+s.count : n,0);
    const reviews = revisions.filter(r => r.date === date).length;
    const day = new Date(date + 'T12:00:00');
    const label = day.toLocaleDateString('en',{weekday:'short',month:'short',day:'numeric'});
    const value = minutes >= 90 ? 3 : minutes >= 30 ? 2 : minutes || questions || reviews ? 1 : 0;
    return {date, label, value, day, minutes, questions, reviews};
  });
}

export function ActivityCalendar({today,workspace}:{today:string;workspace:TrackWorkspaceState}) {
  const [date,select] = useState(today);
  const days = studyActivity(today,workspace);
  const selected = days.find(d => d.date === date) ?? days[27]!;
  const active = days.filter(d=>d.value).length;
  return <div className="activity-calendar">
    <p>{active} active {active===1?'day':'days'} · {days.reduce((n,d)=>n+d.minutes,0)} min</p>
    <div className="activity-grid">
      {days.slice(0,7).map(d => <span key={d.date}>{d.day.toLocaleDateString('en',{weekday:'short'})}</span>)}
      {days.map(d => <button key={d.date} type="button" data-level={d.value}
        aria-pressed={d.date===selected.date} aria-label={d.label + ', ' + d.minutes + ' minutes, ' + d.questions + ' questions, ' + d.reviews + ' revisions'}
        onClick={() => select(d.date)}>{d.day.getDate()}</button>)}
    </div>
    <small>Deeper shades show 30 and 90 minutes of study.</small>
    <p aria-live="polite"><strong>{selected.label}</strong> · {selected.minutes} min · {selected.questions} questions · {selected.reviews} revisions</p>
  </div>;
}
