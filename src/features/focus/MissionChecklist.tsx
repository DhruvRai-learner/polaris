import { useState } from 'react';
import { KaTeXView } from '@/ui/KaTeXView';
import { MathMarkdown } from '@/ui/MathMarkdown';
import type { MissionStudyStep } from '@/domain/types';

export function MissionChecklist({ steps, checked, toggle }: {
  steps: MissionStudyStep[];
  checked: Record<number, boolean>;
  toggle: (index: number) => void;
}) {
  const [expanded, setExpanded] = useState(() => {
    const anchor = steps.findIndex((_, i) => window.location.hash === '#mission-step-' + (i + 1));
    return anchor >= 0 ? anchor : steps.findIndex((_, i) => !checked[i]);
  });
  const completed = steps.filter((_, i) => checked[i]).length;
  return <section className="mission-check" aria-labelledby="mission-check-heading">
    <header><span className="today-kicker">Study steps</span><h2 id="mission-check-heading">Mission checklist</h2></header>
    <div className="mission-check-progress"><span>{completed} of {steps.length} complete</span>
      <progress value={completed} max={steps.length} aria-label="Mission checklist progress" /></div>
    <ol>{steps.map((step, idx) => <li key={idx} data-complete={!!checked[idx]}>
      <div className="mission-check-row">
        <label className="mission-check-target">
          <input type="checkbox" id={'mission-step-' + (idx + 1)}
            autoFocus={window.location.hash === '#mission-step-' + (idx + 1)}
            checked={!!checked[idx]} onChange={() => toggle(idx)}
            aria-label={'Complete step ' + (idx + 1) + ': ' + step.title} />
        </label>
        <button type="button" aria-expanded={expanded === idx} aria-controls={'mission-step-body-' + idx}
          onClick={() => setExpanded(expanded === idx ? -1 : idx)}>
          <span><small>Step {idx + 1} · {step.estimateMinutes} min</small><KaTeXView inline content={step.title} /></span>
          <span aria-hidden="true">{expanded === idx ? '−' : '+'}</span>
        </button>
      </div>
      <div className="mission-check-body" id={'mission-step-body-' + idx} hidden={expanded !== idx}>
        {expanded === idx && <MathMarkdown content={step.body} />}
      </div>
    </li>)}</ol>
  </section>;
}
