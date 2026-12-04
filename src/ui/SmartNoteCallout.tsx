import React, { useId } from 'react';
import './SmartNoteCallout.css';

export type SmartNoteCalloutKind = 'feynman' | 'trap' | 'soi' | 'summary';

export interface SmartNoteCalloutProps {
  kind: SmartNoteCalloutKind;
  title: React.ReactNode;
  children: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
}

export const SmartNoteCallout: React.FC<SmartNoteCalloutProps> = ({
  kind,
  title,
  children,
  badge,
  className = '',
}) => {
  const headingId = useId();
  const isTextTitle = typeof title === 'string' || typeof title === 'number';
  const classes = ['polaris-callout', `polaris-callout--${kind}`, className]
    .filter(Boolean)
    .join(' ');

  return (
    <aside className={classes} aria-labelledby={isTextTitle ? headingId : undefined}>
      <div className="polaris-callout-header">
        <div id={isTextTitle ? headingId : undefined} className="polaris-callout-title">
          {title}
        </div>
        {badge !== undefined && badge !== null && (
          <div className="polaris-callout-badge">{badge}</div>
        )}
      </div>
      <div className="polaris-callout-body">{children}</div>
    </aside>
  );
};
