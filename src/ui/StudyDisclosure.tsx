import { useId, useRef, useState, type ReactNode } from 'react';
import './StudyDisclosure.css';

interface StudyDisclosureProps {
  title: ReactNode;
  heading: 'h3' | 'h4';
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}

export function StudyDisclosure({
  title, heading: Heading, open, onToggle, children,
}: StudyDisclosureProps) {
  const [localOpen, setLocalOpen] = useState(false);
  const expanded = open ?? localOpen;
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);

  function toggle() {
    if (open === undefined) setLocalOpen(!expanded);
    onToggle?.(!expanded);
  }

  return (
    <>
      <Heading className="study-disclosure-heading">
        <button
          ref={trigger}
          type="button"
          className="study-disclosure-trigger"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={toggle}
        >
          {title}
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </Heading>
      <div
        id={id}
        className="study-disclosure-panel"
        data-expanded={expanded}
        aria-hidden={!expanded}
        inert={!expanded}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && expanded && !event.defaultPrevented) {
            event.stopPropagation();
            trigger.current?.focus();
            toggle();
          }
        }}
      >
        <div className="study-disclosure-clip">
          <div className="study-disclosure-content">{children}</div>
        </div>
      </div>
    </>
  );
}
