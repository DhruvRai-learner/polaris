import {useState} from 'react';
import {Dialog} from '@/ui/Dialog';
import {Button} from '@/ui/Button';
import {storageAdapter} from '@/data/storage/storage-adapter';
import {getExamTracksCatalog} from '@/data/content/exam-tracks-catalog';
import {getTopicsForTrack} from '@/domain/exam-tracks';
import {getLocalTodayDate} from '@/domain/days-remaining';
import type {ExamTrackId, TrackWorkspaceState} from '@/domain/types';
import {ProgressReview} from './ProgressReview';
import './StudySetup.css';

const catalog = getExamTracksCatalog();
export function StudySetup({workspace,close}: {workspace:TrackWorkspaceState;close:()=>void}) {
  const [tracks,setTracks] = useState(workspace.selectedTracks);
  const nextExam = workspace.milestones.find(m=>m.kind==='exam' && m.date>=getLocalTodayDate() && tracks.includes(m.exam));
  const [pin,setPin] = useState<ExamTrackId | ''>(workspace.primaryExam ?? '');
  const suggested = nextExam?.exam ?? tracks[0];
  const [step,setStep] = useState(1);
  const [prior,setPrior] = useState<string[]>([]);
  const [week,setWeek] = useState(workspace.availability);
  const [date,setDate] = useState('');
  const choices = [...new Map(tracks.flatMap(id=>getTopicsForTrack(catalog,workspace,id)).map(topic=>[topic.id,topic])).values()];
  function finish(){
    for (const id of tracks) if (!workspace.selectedTracks.includes(id)) storageAdapter.setTrackSelected(id,true);
    for (const id of workspace.selectedTracks) if (!tracks.includes(id)) storageAdapter.setTrackSelected(id,false);
    storageAdapter.pinExam(pin || null);
    if (pin && date) storageAdapter.saveMilestone({exam:pin,kind:'exam',label:catalog.tracks.find(t=>t.id===pin)!.name,date});
    if (week !== workspace.availability) storageAdapter.setWeeklyAvailability(week);
    for (const id of prior) if (choices.some(t=>t.id===id)) storageAdapter.setSharedTopicState(id,'Studied');
    if (storageAdapter.getProfile().onboarding !== 'review') storageAdapter.updateProfile({onboarding:'complete'});
    close();
  }
  return <Dialog isOpen onClose={close} title={step===1?'Choose your exams':'Build your study week'}>
    <div className="study-setup">
      <p>Step {step} of 2</p>
      {step===1 ? <>
        <div className="exam-picker">{catalog.tracks.map(t=>
          <button key={t.id} aria-pressed={tracks.includes(t.id)}
            disabled={tracks.length===1 && tracks.includes(t.id)}
            onClick={()=>{
              const remove=tracks.includes(t.id);
              setTracks(remove ? tracks.filter(id=>id!==t.id) : [...tracks,t.id]);
              if (remove && pin===t.id) {setPin('');setDate('');}
            }}>{tracks.includes(t.id)?'✓ ':''}{t.name}</button>)}</div>
        <label>Primary exam<select value={pin} onChange={e=>{setPin(e.target.value as ExamTrackId|'');setDate('');}}>
          <option value="">Keep studying without a pin</option>
          {catalog.tracks.filter(t=>tracks.includes(t.id)).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>
        {!pin && suggested && <button className="quiet-choice" onClick={()=>setPin(suggested)}>Pin suggested exam · {catalog.tracks.find(t=>t.id===suggested)?.name}</button>}
        {pin && <label>Add an exam date (optional)<input type="date" min={getLocalTodayDate()} value={date} onChange={e=>setDate(e.target.value)}/></label>}
        <Button variant="primary" disabled={!!date && date<getLocalTodayDate()} onClick={()=>setStep(2)}>Next</Button>
      </> : <>
        <p>Set the minutes available each day. Use zero for days off.</p>
        <div className="setup-days">{([1,2,3,4,5,6,0] as const).map(day=>
          <label key={day}>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day]}
            <input type="number" min="0" max="1440" value={week[day]} onChange={e=>setWeek({...week,[day]:Number(e.target.value)})}/>
          </label>)}</div>
        <details><summary>Topics I’ve already studied ({prior.length})</summary>
          <p>Theory carries across exams. Each exam keeps its own mastery.</p>
          {choices.filter(t=>workspace.studyStates.get(t.id)!=='Studied').map(t=>
            <label className="prior-topic" key={t.id}><input type="checkbox" checked={prior.includes(t.id)}
              onChange={e=>setPrior(e.target.checked?[...prior,t.id]:prior.filter(id=>id!==t.id))}/>{t.name}</label>)}
        </details>
        <div className="setup-buttons"><Button variant="secondary" onClick={()=>setStep(1)}>Back</Button>
          <Button variant="primary" disabled={Object.values(week).some(n=>!Number.isInteger(n)||n>1440||n<0)} onClick={finish}>Save workspace</Button></div>
      </>}
    </div>
  </Dialog>;
}

export function SetupActions({workspace,settings=false}: {workspace:TrackWorkspaceState;settings?:boolean}) {
  const [open,setOpen] = useState<'setup'|'review'|null>(null);
  const state = storageAdapter.getProfile().onboarding;
  if(storageAdapter.isDemo()) return null;
  const enterDemo = () => {storageAdapter.showDemo(true);};
  return <>
    <div className={'setup-intro'+(settings?' setup-settings':'')}>
      {state==='new' && <p>Choose your exams and study days.</p>}
      <button onClick={()=>setOpen('setup')}>{state==='new'?'Set up Polaris':'Edit study plan'}</button>
      {(state==='review'||settings) && <button onClick={()=>setOpen('review')}>Review existing progress</button>}
      {(settings||state==='new') && <button onClick={enterDemo}>Explore demo</button>}
    </div>
    {open==='setup' && <StudySetup workspace={workspace} close={()=>setOpen(null)}/>}
    {open==='review' && <ProgressReview close={()=>setOpen(null)}/>}
  </>;
}
