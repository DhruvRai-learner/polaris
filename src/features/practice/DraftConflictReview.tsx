import {resolveAnswer, type PracticeDraft} from '@/domain/practice-draft';
import type {Question} from '@/domain/types';
import {MathMarkdown} from '@/ui/MathMarkdown';

export function DraftConflictReview({draft, questions, save}:{
  draft:PracticeDraft; questions:Question[]; save:(draft:PracticeDraft)=>void
}) {
  return <section className="draft-conflicts" aria-label="Review competing answers">
    <h2>Choose which answers to keep</h2>
    <p>Your other answers have merged. You can return to these choices later.</p>
    {Object.entries(draft.conflicts).map(([id,choices])=>{
      const q = questions.find(item=>item.id===id);
      return <fieldset key={id}><legend>Question {draft.order.indexOf(id)+1}</legend>
        {q && <MathMarkdown content={q.stem} />}
        {choices.map((answer,i)=><button type="button" key={i}
          onClick={()=>save(resolveAnswer(draft,id,answer))}>
          {answer === null ? 'Clear answer' : 'Keep ' + (Array.isArray(answer) ? answer.join(', ') : answer)}
        </button>)}
      </fieldset>;
    })}
  </section>;
}
