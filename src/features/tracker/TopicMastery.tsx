import {masteryFor} from '@/domain/mastery';
import type {ExamTrackId, TrackWorkspaceState} from '@/domain/types';
import {storageAdapter} from '@/data/storage/storage-adapter';
import {getExamTracksCatalog} from '@/data/content/exam-tracks-catalog';

export function TopicMastery({workspace,exam,topic}: {
  workspace:TrackWorkspaceState; exam:ExamTrackId; topic:string;
}) {
  const m=masteryFor(workspace,exam,topic);
  const name=getExamTracksCatalog().tracks.find(t=>t.id===exam)?.name;
  const decide=(value:Parameters<typeof storageAdapter.decideMastery>[2])=>storageAdapter.decideMastery(exam,topic,value);
  return <details className="topic-mastery">
    <summary>{name} · {m.mastered ? (m.decision==='manual'?'Mastered manually':'Mastered')
      : m.recommended ? 'Ready for mastery' : 'Mastery progress'} · {m.total} scored</summary>
    <p>Shared theory {m.theory?'complete':'in progress'} · {m.days} of 3 revision days</p>
    <p>{name} · {m.total ? m.correct+' / '+m.total+' correct' : 'No scores yet'}.
      {' '}Aim for 90% across the latest sets covering at least 40 scored answers. Retries stay separate.</p>
    <p>{m.qualifies?'All targets reached.':m.gaps.join(' · ')}</p>
    <div className="mastery-actions">
      {m.qualifies && !m.mastered && <button onClick={()=>decide('accepted')}>Accept mastery</button>}
      {m.recommended && <button onClick={()=>decide('declined')}>Keep studying</button>}
      {!m.mastered && !m.qualifies && <button onClick={()=>decide('manual')}>Mark mastered manually</button>}
      {m.mastered && <button onClick={()=>decide('learning')}>Return to learning</button>}
      {m.decision!=='auto' && <button onClick={()=>decide('auto')}>Reset decision</button>}
    </div>
  </details>;
}
