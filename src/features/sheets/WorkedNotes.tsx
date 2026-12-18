import { useState } from 'react';
import examples from '../../../content/worked-notes.json';
import { KaTeXView } from '@/ui/KaTeXView';
import { MathMarkdown } from '@/ui/MathMarkdown';

export function Equation({lines}:{lines:string[]}) {
  return <div className="study-equation">
    {lines.map((line,index)=><KaTeXView key={index} content={'$$'+line+'$$'}/>)}
  </div>;
}

export function WorkedNotes(){
  const [selected,select] = useState(examples[0]!.id);
  const note = examples.find(n=>n.id===selected)!;
  const index = examples.indexOf(note);
  return <details className="hy-box worked-notes">
    <summary>Worked examples <small>{examples.length} study notes</small></summary>
    <div className="worked-layout">
      <div className="worked-index">
        <label htmlFor="worked-picker">Choose a calculation</label>
        <select id="worked-picker" value={selected} onChange={e=>select(e.target.value)}>
          {examples.map(n=><option key={n.id} value={n.id}>{n.title}</option>)}
        </select>
        <nav aria-label="Worked examples">{examples.map((n,i)=>
          <button key={n.id} type="button" aria-current={n===note?'true':undefined} onClick={()=>select(n.id)}>
            <span>{String(i+1).padStart(2,'0')}</span>{n.title}
          </button>)}</nav>
      </div>
      <article key={note.id} className="worked-page" aria-label={note.title}>
        <div className="worked-subject">{note.subject} · {index+1} / {examples.length}</div>
        <h3>{note.title}</h3>
        <MathMarkdown content={note.problem}/>
        {note.steps.map((step,i)=><section key={i}>
          <h4>Step {i+1}</h4>
          <MathMarkdown content={step.reason}/>
          <Equation lines={step.lines}/>
        </section>)}
        <aside><strong>Check your reasoning</strong><MathMarkdown content={note.check}/></aside>
        <div className="worked-recall"><h4>Try it yourself</h4>
          <MathMarkdown content={note.recall}/>
          <details><summary>Show answer</summary><MathMarkdown content={note.answer}/></details>
        </div>
      </article>
    </div>
  </details>;
}
