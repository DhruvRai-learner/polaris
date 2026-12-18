import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getSelectedTracksCoveringTopic, toLegacyExamId } from '@/domain/exam-tracks';
import { topics } from '../../../content/studio-library.json';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { draftCopies, draftVersion, listenDrafts, persistDraft } from '@/data/firestore/draft-sync';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { closeDraft, resolveAnswer, type PracticeDraft } from '@/domain/practice-draft';
import { KaTeXView } from '@/ui/KaTeXView';

interface DrillQuestion {
  id:string; type:'MCQ'|'MSQ'|'NAT'; marks:number; topicId:string; prompt:string;
  options:{key:string;text:string}[]; answer:string; solution:string; keyTakeaway:string;
}
// Private, opt-in preview only. Public checkouts do not need the owner's archive.
const pack = import.meta.env.VITE_STUDIO_PRIVATE === 'true' ?
  import.meta.glob<DrillQuestion[]>('../../../polaris-archive/studio-practice.json',{import:'default',eager:true}) : {};
export const privatePack = Object.values(pack)[0] ?? [];
const subjects = [...new Set(topics.map(t=>t.subject))];
const findQuestion = (id:string) => privatePack.find(q=>q.id===id);
const version = 'studio-1';

export function TopicLibrary({owner,onLog}:{owner:string;onLog:(id:string)=>void}) {
  const [query,search] = useState('');
  const [subject,select] = useState('');
  const [format,setFormat] = useState('');
  const [marks,setMarks] = useState('');
  const [selected,setSelected] = useState('');
  const [target,setTarget] = useState('');
  const [retry,setRetry] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  function choose(id:string) {
    setSelected(id);
    setTarget('');
    setRetry(false);
    warn('');
    requestAnimationFrame(()=>details.current?.querySelector('summary')?.focus());
  }
  const [result,review] = useState<PracticeDraft>();
  const [failure,warn] = useState('');
  const tick = useSyncExternalStore(listenDrafts,draftVersion);
  const drafts = useMemo(()=>draftCopies(owner).map(c=>c.draft)
    .filter(d=>d.version===version && d.order.every(id=>findQuestion(id))),[owner,tick]);
  const current = drafts.find(d=>d.id===selected);
  const opened = result ?? current;
  const unit = topics.find(t=>t.id===opened?.scopeId);
  const workspace = storageAdapter.getTrackWorkspaceState();
  const catalog = getExamTracksCatalog();
  // The draft identifies its source bank. Allocate exam credit only when the student submits.
  const eligible = unit ? getSelectedTracksCoveringTopic(catalog,workspace,unit.shared) : [];
  const exam = eligible.length===1 ? eligible[0] : eligible.find(id=>id===target);
  const examName = (id:string)=>catalog.tracks.find(track=>track.id===id)?.name;
  const canPractise = workspace.selectedTracks.length>0;
  const units = topics.filter(t=>!workspace.hiddenTopicIds.has(t.shared) && (!subject || t.subject===subject) &&
    (t.title+' '+t.subject+' '+(workspace.topics.get(t.shared)?.name??'')).toLowerCase().includes(query.toLowerCase().trim()));
  const filtered = privatePack.filter(q=>(!format || q.type===format) && (!marks || q.marks===Number(marks)));
  const groups = units.map(t=>({t,items:filtered.filter(q=>q.topicId===t.id)}))
    .filter(({items})=>!(format || marks) || items.length);
  const n = groups.reduce((sum,g)=>sum+g.items.length,0);

  function save(d:PracticeDraft) {
    try { persistDraft(owner,d); warn(''); return true; }
    catch { warn('Could not save changes. Check your device storage before continuing.'); return false; }
  }

  function start(scopeId:string,questions:DrillQuestion[]) {
    const d:PracticeDraft = { id:crypto.randomUUID(),tab:'topic',scopeId,exam:'gate-ec',mode:'practice',
      version,order:questions.map(q=>q.id),started:new Date().toISOString(),index:0,answers:{},marks:{},
      seconds:{},conflicts:{},status:'open',revision:0 };
    if (save(d)) choose(d.id);
  }

  function finish(d:PracticeDraft) {
    if (!unit || Object.keys(d.conflicts).length || !exam) return;
    const count = d.order.filter(id=>d.answers[id]!=null).length;
    if (!count) return;
    try {
      storageAdapter.commitPractice(d.id,()=>{
        storageAdapter.saveAttempt({id:d.id,examId:toLegacyExamId(exam),mode:'practice',contentVersion:version,
          startedAt:d.started,submittedAt:new Date().toISOString(),scoredCount:0,scoredTotal:0,unscoredCount:count,
          answers:d.order.map(questionId=>({questionId,response:d.answers[questionId]??null,timeSpentSeconds:0}))});
        storageAdapter.addOutsidePracticeLog({exam,stage:'',topic:unit.shared,label:'Study drill · '+unit.title,
          type:'Attempt',count,source:'builtin',scored:0,isRetry:retry,date:getLocalTodayDate(),submissionId:d.id});
      });
      if (save(closeDraft(d,'submitted'))) {
        review(d);
        setSelected('');
        requestAnimationFrame(()=>details.current?.querySelector('summary')?.focus());
      }
    } catch { warn('Could not save the drill. Your draft is still here.'); }
  }

  function log(topic:string) {
    const name = workspace.topics.get(topic)?.name;
    if (!name) return;
    onLog(topic);
    if (details.current) details.current.open=false;
  }

  return <details ref={details} className="hy-box topic-library">
    <summary>Topic library <small>{drafts.length ? drafts.length+' unfinished' :
      topics.length+' topics'+(privatePack.length ? ' · '+privatePack.length+' questions' : '')}</small></summary>
    {failure && <p role="alert">{failure}</p>}
    {opened && unit ? <div className="hy-drill">
      <button type="button" className="hy-button" onClick={()=>{choose('');review(undefined);}}>← All topics</button>
      <p>{result ? [exam && examName(exam),retry && 'Retry','Submitted','Unscored'].filter(Boolean).join(' · ') : 'Study drill · Draft saved automatically'}</p>
      <h3>{unit.title}</h3>
      <p>Supplemental questions. Suggested answers are unverified. Only answered questions count toward practice volume.</p>
      {opened.order.map((id,i)=>{
        const q = findQuestion(id)!;
        const answer = opened.answers[id];
        const conflict = opened.conflicts[id];
        const multiple = q.type==='MSQ';
        const checked = Array.isArray(answer) ? answer : [];
        return <article key={id}>
          <strong>{i+1} / {opened.order.length} · {q.type}</strong>
          <KaTeXView content={q.prompt}/>
          {conflict ? <div><p>Two devices have different answers. Choose one to keep.</p>
            {conflict.map((v,j)=><button className="hy-button" key={j} onClick={()=>save(resolveAnswer(opened,id,v))}>
              {v===null?'Clear answer':String(v)}</button>)}</div> :
          result ? <><p>Your response · {answer==null?'Skipped':String(answer)}</p>
            <strong>Suggested answer · {q.answer}</strong><KaTeXView content={q.solution}/>
            <KaTeXView content={q.keyTakeaway ?? ''}/></> :
          q.type==='NAT' ? <input aria-label={'Numeric response '+(i+1)} type="text" inputMode="decimal" maxLength={50}
            value={String(answer??'')} onChange={e=>{
              if (/^-?(?:\d+(?:\.\d*)?|\.\d*)?$/.test(e.target.value)) save(resolveAnswer(opened,id,e.target.value||null));
            }}/> :
          q.options.map(opt=><label className="drill-option" key={opt.key}>
            <input name={id} type={multiple?'checkbox':'radio'} checked={multiple?checked.includes(opt.key):answer===opt.key}
              onChange={e=>{
                const next = multiple ? e.target.checked ? [...checked,opt.key] : checked.filter(k=>k!==opt.key) : opt.key;
                save(resolveAnswer(opened,id,next.length ? next : null));
              }}/>{opt.key} <KaTeXView content={opt.text} inline/>
          </label>)}
          {!result && !conflict && answer!=null && <button className="hy-button" onClick={()=>save(resolveAnswer(opened,id,null))}>Clear response</button>}
        </article>;
      })}
      {!result && <>
        <div className="hy-filters">
          <select aria-label="Credit drill to exam" value={exam??''} onChange={e=>setTarget(e.target.value)}>
            <option value="">Choose an exam for this drill</option>
            {eligible.map(id=><option key={id} value={id}>{examName(id)}</option>)}
          </select>
          <label className="hy-button"><input type="checkbox" checked={retry} onChange={e=>setRetry(e.target.checked)}/> Log as retry</label>
        </div>
        {!canPractise && <p>Select an exam in setup to submit this practice.</p>}
        <div className="hy-row">
          <button className="hy-button" disabled={!exam || !Object.keys(opened.answers).length || !!Object.keys(opened.conflicts).length ||
            opened.order.some(id=>findQuestion(id)?.type==='NAT' && opened.answers[id]!=null && !Number.isFinite(Number(opened.answers[id])))}
            onClick={()=>finish(opened)}>Submit drill</button>
          <button className="hy-button" onClick={()=>{
            if (window.confirm('Discard these saved answers?') && save(closeDraft(opened,'discarded'))) choose('');
          }}>Discard drill</button>
        </div></>}
    </div> : <>
      {drafts.map(d=><button className="hy-button" key={d.id} onClick={()=>choose(d.id)}>
        Resume drill · {topics.find(t=>t.id===d.scopeId)?.title} · {Object.keys(d.answers).length}/{d.order.length}</button>)}
      <p>Choose a detail topic to log practice under its shared checklist entry.
        {privatePack.length>0 && ' Pick the exam to credit before submitting a drill. All drills are unscored.'}</p>
      <div className="hy-filters">
        <input type="search" aria-label="Find a study topic" placeholder="Search topics" value={query} onChange={e=>search(e.target.value)}/>
        <select aria-label="Filter library subject" value={subject} onChange={e=>select(e.target.value)}>
          <option value="">All subjects</option>{subjects.map(s=><option key={s}>{s}</option>)}
        </select>
        {privatePack.length>0 && <>
          <select aria-label="Filter question format" value={format} onChange={e=>setFormat(e.target.value)}>
            <option value="">All formats</option>{['MCQ','MSQ','NAT'].map(f=><option key={f}>{f}</option>)}
          </select>
          <select aria-label="Filter question weight" value={marks} onChange={e=>setMarks(e.target.value)}>
            <option value="">All weights</option><option value="1">1 mark</option><option value="2">2 marks</option>
          </select>
        </>}
      </div>
      <p aria-live="polite">{groups.length} topics{privatePack.length ? ' · '+n+' questions' : ''}</p>
      <div className="hy-library-list">{groups.map(({t,items})=>
        <article key={t.id}><div><small>{t.subject} · {workspace.topics.get(t.shared)?.name}</small><h3>{t.title}</h3></div>
          <div className="hy-tools">
            <button className="hy-button" onClick={()=>log(t.shared)}>Log practice</button>
            {canPractise && items.length>0 && <button className="hy-button" onClick={()=>start(t.id,items)}>Start drill · {items.length}</button>}
          </div>
        </article>)}</div>
    </>}
  </details>;
}
