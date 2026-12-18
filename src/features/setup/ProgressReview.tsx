import {useState} from 'react';
import {Dialog} from '@/ui/Dialog';
import {Button} from '@/ui/Button';
import {storageAdapter} from '@/data/storage/storage-adapter';
import {getExamTracksCatalog} from '@/data/content/exam-tracks-catalog';
import {getSharedTopicForGateTopic} from '@/domain/exam-tracks';
import {masteryFor} from '@/domain/mastery';

export function ProgressReview({close}:{close:()=>void}) {
  const [reviewed,setReviewed] = useState(storageAdapter.getProfile().reviewed ?? []);
  const catalog = getExamTracksCatalog();
  const workspace = storageAdapter.getTrackWorkspaceState();
  const legacy = Object.values(storageAdapter.getAllProgress()).filter(p=>p.status==='mastered');
  const items = [...new Set(legacy.map(p=>getSharedTopicForGateTopic(catalog,p.topicId) ?? p.topicId))];
  const remaining = items.filter(k=>!reviewed.includes(k));
  const history = storageAdapter.getSprintTopics().filter(t=>t.done || t.note || t.att);
  const mocks = storageAdapter.getMocks();
  const samples = (history.length>0 || mocks.length>0) && !reviewed.includes('history');
  function remember(id:string) {
    const next = [...reviewed,id];
    setReviewed(next);
    storageAdapter.updateProfile({reviewed:next});
  }
  return <Dialog isOpen title="Review existing progress" onClose={close}>
    <div className="study-setup">
      <p>Earlier versions could mark GATE topics mastered when you finished theory. Keep the label or change it. Your study history stays intact.</p>
      {remaining.map(topic=>{
        const info=masteryFor(workspace,'gate-ec',topic);
        return <div key={topic} className="review-line">
          <strong>{workspace.topics.get(topic)?.name ?? topic}</strong>
          <p>GATE EC · Mastered · {info.total} scored questions · {info.days} revision days</p>
          <div className="setup-buttons">{(['manual','learning'] as const).map(value=>
            <button key={value} onClick={()=>{
              if (workspace.topics.has(topic)) storageAdapter.decideMastery('gate-ec',topic,value);
              else storageAdapter.updateProgress(topic,{status:value==='manual'?'mastered':'in-progress'});
              remember(topic);
            }}>{value==='manual'?'Keep mastered':'Keep studying'}</button>)}</div>
        </div>;
      })}
      {samples && <div className="review-line">
        <p>Some of these records may be old examples. Check them in Tracker before making changes.</p>
        <details><summary>{history.length} Sprint entries and {mocks.length} mocks</summary>
          {history.map(t=><p key={t.day}>{t.topic} · {t.done} lectures · {t.note}</p>)}
          {mocks.map(m=><p key={m.id}>{m.date} · {m.label} · {m.score}/{m.maxScore}</p>)}
        </details><button onClick={()=>remember('history')}>Keep these records</button>
      </div>}
      {!remaining.length&&!samples ? <Button variant="primary" onClick={()=>{storageAdapter.updateProfile({onboarding:'complete'});close();}}>Finish review</Button>
        : <Button variant="quiet" onClick={close}>Review later</Button>}
    </div>
  </Dialog>;
}
