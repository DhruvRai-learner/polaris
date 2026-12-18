import { useEffect, useRef, useState } from 'react';
import type { TodaySessionRecommendation, TrackWorkspaceState } from '@/domain/types';
import { actions, askDevice, localStudy, modelOptions, type DeviceModel, type StudyAction, type StudyResult } from './local-study';

type Answer = StudyResult & {origin:string};
const limit = 3200;

export function StudyAssistant({workspace,recommendation}:{workspace:TrackWorkspaceState;recommendation:TodaySessionRecommendation}) {
  const [action,select] = useState<StudyAction>('Tutor');
  const [input,update] = useState('');
  const [status,setStatus] = useState('checking');
  const [answer,show] = useState<Answer>();
  const [notice,say] = useState('');
  const [busy,setBusy] = useState(false);
  const run = useRef<AbortController | null>(null);
  const output = useRef<HTMLDivElement>(null);
  const model = (window as Window & {LanguageModel?:DeviceModel}).LanguageModel;
  useEffect(()=>{
    let live=true;
    const check = async () => {
      try {
        const value = await model?.availability(modelOptions);
        if (live) setStatus(value ?? 'unavailable');
      } catch { if (live) setStatus('unavailable'); }
    };
    void check();
    return () => { live=false; run.current?.abort(); };
  },[model]);
  useEffect(()=>{ if (answer) output.current?.focus(); },[answer]);

  const priority = action==='Priorities';
  const canRun = !busy && (priority || !!input.trim());
  async function ask(generate:boolean) {
    if (!canRun) return;
    const text = priority ? '' : input.trim();
    const result = localStudy(action,text,workspace,recommendation);
    const fallback = {...result,origin:priority ? 'Your study records' : action==='Notes' ? 'Local excerpts' : 'Local study library'};
    say('');
    if (!model || !generate) { show(fallback); return; }
    const controller = run.current = new AbortController();
    setBusy(true);
    show(undefined);
    try {
      const generated = await askDevice(model,action,text,result,controller.signal);
      if (!controller.signal.aborted) {
        setStatus('available');
        show({...generated,origin:'On-device AI · Check the details'});
      }
    } catch {
      if (!controller.signal.aborted) { say('The model could not reply. Showing the local result.'); show(fallback); }
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }

  const available = ['available','downloadable','downloading'].includes(status);
  return <section className="hy-ai">
    <div className="hy-modes">{actions.map(a=><button type="button" key={a} className="hy-button"
      disabled={busy} aria-pressed={a===action} onClick={()=>{select(a); show(undefined); say('');}}>{a}</button>)}</div>
    <p>{status==='checking' ? 'Checking on-device AI…' : !available ? 'On-device AI is unavailable here. Local tools use your study library and excerpts.' :
      status==='available' ? 'On-device AI is ready. Check generated answers against your notes.' :
      'The browser needs a model download to run AI. Local tools work without it.'}</p>
    {priority ? <p>Use your next session, primary exam and recent practice to decide what to review.</p> : <>
      <label>{action==='Tutor' ? 'Ask about a concept or paste a mistake' : action==='Diagram' ? 'Concept or short passage' : 'Preview your study excerpt'}
        <textarea rows={3} maxLength={limit} disabled={busy} placeholder={action==='Notes'?'Paste study notes here…':'Try “How do I find eigenvalues?”'}
          value={input} onChange={e=>{update(e.target.value);show(undefined);}}/>
      </label>
      <div className="hy-row"><label className="hy-file">Open text file<input disabled={busy} type="file" accept=".txt,.md,text/plain,text/markdown" onChange={async e=>{
        const file=e.target.files?.[0]; e.target.value='';
        if (!file) return;
        try {
          const text=await file.slice(0,limit*4).text();
          if (text.includes('\0')) throw new Error();
          update(text.slice(0,limit)); show(undefined);
          say(text.length>limit || file.size>limit*4 ? 'Preview limited to the first 3,200 characters.' : 'Review the text before using it.');
        } catch {say('Choose a plain text or Markdown file.');}
      }}/></label>
      <small>{input.length} / {limit}</small></div>
    </>}
    {busy ? <button className="hy-button" onClick={()=>{run.current?.abort();setBusy(false);say('Cancelled.');}}>Cancel model request</button> :
      <div className="hy-tools">
        {available && <button className="hy-button" aria-pressed="true" disabled={!canRun} onClick={()=>void ask(true)}>{status==='available'?'Ask on-device AI':'Download model & ask'}</button>}
        <button className="hy-button" disabled={!canRun} onClick={()=>void ask(false)}>
          {{Tutor:'Find a study hint',Notes:'Extract key points',Priorities:'Rank my next steps',Diagram:'Build concept map'}[action]}</button>
      </div>}
    {(busy || notice) && <p role="status">{busy?'Preparing a private reply…':notice}</p>}
    {answer && <div tabIndex={-1} className="hy-response" ref={output} role="status">
      <small>{answer.origin}</small><p>{answer.text}</p>
      {answer.nodes && <ul>{answer.nodes.map((node,i)=><li key={i}>{node}</li>)}</ul>}
    </div>}
  </section>;
}
