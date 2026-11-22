import type { ReactNode } from 'react';
import './StateBlock.css';

export interface StateBlockProps {
  kind: 'loading' | 'empty' | 'error';
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}

export function StateBlock({ kind, title, body, action, className = '' }: StateBlockProps) {
  if (kind === 'loading') {
    return (
      <div className={`state-block ${className}`.trim()} role="status" aria-live="polite">
        <span className="sr-only">{title}</span>
        <div className="state-block__skeleton" />
        <div className="state-block__skeleton state-block__skeleton--short" />
      </div>
    );
  }
  return (
    <div
      className={`state-block ${kind === 'error' ? 'state-block--error' : ''} ${className}`.trim()}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <p className="state-block__title">{title}</p>
      {body ? <p className="state-block__body">{body}</p> : null}
      {action ? <div className="state-block__action">{action}</div> : null}
    </div>
  );
}
