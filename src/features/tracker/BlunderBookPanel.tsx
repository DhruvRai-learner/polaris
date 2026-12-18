import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SUBJECT_WEIGHTAGES } from '@/domain/gate-tracker-data';
import { getBlunderSmartNoteMeta, type WikilinkResolutionContext } from '@/domain/smart-notes';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { BlunderEntry, BlunderErrorType, BlunderSource } from '@/domain/types';
import { ActiveRecall, ActiveRecallGroup, RevealAllButton } from '@/ui/ActiveRecall';
import { Badge, NoteTierBadge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { StateBlock } from '@/ui/StateBlock';
import { StudyDisclosure } from '@/ui/StudyDisclosure';
import { SmartNoteCallout } from '@/ui/SmartNoteCallout';
import { getDefaultWikilinkContext } from '@/ui/WikilinkText';
import './TrackerView.css';

interface BlunderBookPanelProps {
  blunders: readonly BlunderEntry[];
  highlightedBlunderId?: string | null;
  focusRequestKey?: string;
  wikilinkContext?: WikilinkResolutionContext;
}

interface BlunderFieldErrors {
  title?: string;
  note?: string;
}

type ResolutionFilter = 'ALL' | 'Active' | 'Resolved';

const ERROR_TYPES: readonly BlunderErrorType[] = ['Conceptual', 'Silly', 'Formula'];

function formatSourceLabel(source: BlunderSource): string {
  switch (source) {
    case 'topic':
      return 'Topic Drill';
    case 'test':
      return 'Test Series';
    case 'mock':
      return 'Milestone Mock';
    case 'custom':
    default:
      return 'Custom Entry';
  }
}

export const BlunderBookPanel: React.FC<BlunderBookPanelProps> = ({
  blunders,
  highlightedBlunderId = null,
  focusRequestKey,
  wikilinkContext,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [errorTypeFilter, setErrorTypeFilter] = useState<'ALL' | BlunderErrorType>('ALL');
  const [resolutionFilter, setResolutionFilter] = useState<ResolutionFilter>('ALL');
  const [search, setSearch] = useState('');
  const [openEntries, setOpenEntries] = useState<Set<string>>(new Set());

  const toggleEntry = (id: string, open: boolean) => {
    setOpenEntries((previous) => {
      const next = new Set(previous);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  // Add Blunder modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [draftSubject, setDraftSubject] = useState<string>(
    SUBJECT_WEIGHTAGES[0]?.subject ?? 'General Aptitude',
  );
  const [draftErrorType, setDraftErrorType] = useState<BlunderErrorType>('Conceptual');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [draftFixHeuristic, setDraftFixHeuristic] = useState('');
  const [draftRederivation, setDraftRederivation] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addFieldErrors, setAddFieldErrors] = useState<BlunderFieldErrors>({});
  const highlightedCardRef = useRef<HTMLElement | null>(null);

  const effectiveWikilinkContext = useMemo(
    () => wikilinkContext ?? getDefaultWikilinkContext(),
    [wikilinkContext, blunders],
  );

  useEffect(() => {
    if (!highlightedBlunderId) return;
    setSubjectFilter('ALL');
    setErrorTypeFilter('ALL');
    setResolutionFilter('ALL');
    setSearch('');
    toggleEntry(highlightedBlunderId, true);
    const frame = requestAnimationFrame(() => {
      highlightedCardRef.current?.scrollIntoView?.({ block: 'nearest' });
      highlightedCardRef.current?.querySelector<HTMLButtonElement>('.study-disclosure-trigger')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [highlightedBlunderId, focusRequestKey]);

  const subjectOptions = useMemo(() => {
    const seen = new Set<string>(SUBJECT_WEIGHTAGES.map((s) => s.subject));
    seen.add('Milestone Mocks');
    for (const b of blunders) {
      if (b.subject.trim()) {
        seen.add(b.subject);
      }
    }
    return Array.from(seen);
  }, [blunders]);

  const counts = useMemo(() => {
    const resolved = blunders.filter((b) => b.resolved).length;
    return {
      total: blunders.length,
      resolved,
      active: blunders.length - resolved,
    };
  }, [blunders]);

  const filteredBlunders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return blunders.filter((b) => {
      if (subjectFilter !== 'ALL' && b.subject !== subjectFilter) return false;
      if (errorTypeFilter !== 'ALL' && b.errorType !== errorTypeFilter) return false;
      if (resolutionFilter === 'Active' && b.resolved) return false;
      if (resolutionFilter === 'Resolved' && !b.resolved) return false;
      if (query) {
        const hit =
          b.title.toLowerCase().includes(query) ||
          b.note.toLowerCase().includes(query) ||
          b.subject.toLowerCase().includes(query);
        if (!hit) return false;
      }
      return true;
    });
  }, [blunders, subjectFilter, errorTypeFilter, resolutionFilter, search]);

  const clearFilters = () => {
    setSubjectFilter('ALL');
    setErrorTypeFilter('ALL');
    setResolutionFilter('ALL');
    setSearch('');
  };

  const openAddModal = () => {
    setDraftSubject(SUBJECT_WEIGHTAGES[0]?.subject ?? 'General Aptitude');
    setDraftErrorType('Conceptual');
    setDraftTitle('');
    setDraftNote('');
    setDraftFixHeuristic('');
    setDraftRederivation('');
    setAddError(null);
    setAddFieldErrors({});
    setIsAddOpen(true);
  };

  const closeAddModal = () => {
    setIsAddOpen(false);
    setAddError(null);
    setAddFieldErrors({});
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const nextErrors: BlunderFieldErrors = {};
    if (!draftTitle.trim()) {
      nextErrors.title = 'Please enter a concept or question reference.';
    }
    if (!draftNote.trim()) {
      nextErrors.note = 'Please describe what went wrong and the prevention rule.';
    }

    if (nextErrors.title || nextErrors.note) {
      setAddFieldErrors(nextErrors);
      setAddError('Please enter both a concept reference and the mistake description.');
      return;
    }

    try {
      setAddFieldErrors({});
      setAddError(null);
      storageAdapter.addBlunder({
        subject: draftSubject,
        errorType: draftErrorType,
        title: draftTitle,
        note: draftNote,
        noteTier: 'mistake-trap',
        ...(draftFixHeuristic.trim() ? { fixHeuristic: draftFixHeuristic.trim() } : {}),
        ...(draftRederivation.trim() ? { rederivationPrompt: draftRederivation.trim() } : {}),
      });
      setDraftTitle('');
      setDraftNote('');
      setDraftFixHeuristic('');
      setDraftRederivation('');
      closeAddModal();
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to add blunder entry.');
    }
  };

  return (
    <div className="tracker-panel">
      <ActiveRecallGroup className="tracker-blunder-recall-group">
        <div className="tracker-section-head">
          <div>
            <h2 className="tracker-section-title">Blunder Book</h2>
            <p className="tracker-section-subtitle tabular-nums">
              Active: {counts.active} | Resolved: {counts.resolved} | Total: {counts.total} (showing{' '}
              {filteredBlunders.length})
            </p>
          </div>

          <div className="tracker-section-actions">
            <RevealAllButton onRevealAll={() => setOpenEntries(new Set(filteredBlunders.map(entry => entry.id)))} />
            <Button variant="primary" onClick={openAddModal}>
              Add Blunder
            </Button>
          </div>
        </div>

      {/* Filters Toolbar */}
      <div className="tracker-toolbar">
        <div className="tracker-filter-field tracker-filter-field--wide">
          <label htmlFor="blunder-search" className="tracker-filter-label">
            Search blunders
          </label>
          <input
            id="blunder-search"
            type="text"
            className="tracker-control"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search concept, mistake note, or subject"
          />
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="blunder-filter-subject" className="tracker-filter-label">
            Subject
          </label>
          <select
            id="blunder-filter-subject"
            className="tracker-control"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
          >
            <option value="ALL">All Subjects</option>
            {subjectOptions.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="blunder-filter-type" className="tracker-filter-label">
            Error Type
          </label>
          <select
            id="blunder-filter-type"
            className="tracker-control"
            value={errorTypeFilter}
            onChange={(e) => setErrorTypeFilter(e.target.value as 'ALL' | BlunderErrorType)}
          >
            <option value="ALL">All Error Types</option>
            {ERROR_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="blunder-filter-resolution" className="tracker-filter-label">
            Resolution
          </label>
          <select
            id="blunder-filter-resolution"
            className="tracker-control"
            value={resolutionFilter}
            onChange={(e) => setResolutionFilter(e.target.value as ResolutionFilter)}
          >
            <option value="ALL">All</option>
            <option value="Active">Active</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>

        <Button variant="quiet" onClick={clearFilters}>
          Clear Filters
        </Button>
      </div>

      {filteredBlunders.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No blunder entries match your filters"
          body="Adjust subject, error type, resolution, or search filters, or add a new blunder entry."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="tracker-blunder-grid">
          {filteredBlunders.map((entry) => {
            const errorVariant =
              entry.errorType === 'Formula'
                ? 'gold'
                : entry.errorType === 'Silly'
                ? 'needs-review'
                : 'none';
            const meta = getBlunderSmartNoteMeta(entry);
            const isHighlighted = Boolean(highlightedBlunderId && entry.id === highlightedBlunderId);
            const rederivationContent = entry.rederivationPrompt?.trim()
              ? meta.rederivationPrompt
              : 'Re-state the root cause, governing formula, and boundary check from memory without viewing the note.';

            return (
              <article
                key={entry.id}
                ref={isHighlighted ? highlightedCardRef : undefined}
                data-blunder-id={entry.id}
                data-highlighted={isHighlighted ? 'true' : undefined}
                className={[
                  'tracker-blunder-card',
                  isHighlighted ? 'tracker-blunder-card--highlighted' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <StudyDisclosure
                  title={entry.title}
                  heading="h3"
                  open={openEntries.has(entry.id)}
                  onToggle={(open) => toggleEntry(entry.id, open)}
                >
                  <div className="tracker-blunder-badges">
                    <NoteTierBadge tier={meta.noteTier} />
                    <Badge variant="status">{entry.subject}</Badge>
                    <Badge variant={errorVariant}>{entry.errorType}</Badge>
                    <Badge variant="source-key">{formatSourceLabel(entry.source)}</Badge>
                    <Badge variant={entry.resolved ? 'verified' : 'draft'}>
                      {entry.resolved ? 'Resolved' : 'Active'}
                    </Badge>
                  </div>

                  <SmartNoteCallout kind="trap" title="Mistake to avoid">
                    <MathMarkdown
                      className="tracker-blunder-note"
                      content={entry.note}
                      wikilinkContext={effectiveWikilinkContext}
                    />
                  </SmartNoteCallout>
                  <ActiveRecall label="Solution">
                    <div className="tracker-blunder-recall-body">
                      <p className="tracker-blunder-recall-label">Fix Heuristic</p>
                      <MathMarkdown
                        content={meta.fixHeuristic}
                        wikilinkContext={effectiveWikilinkContext}
                      />
                      <p className="tracker-blunder-recall-label">Re-derivation Prompt</p>
                      <MathMarkdown
                        content={rederivationContent}
                        wikilinkContext={effectiveWikilinkContext}
                      />
                    </div>
                  </ActiveRecall>

                  {entry.createdAt ? (
                    <span className="tracker-blunder-date tabular-nums">
                      Logged: {entry.createdAt.slice(0, 10)}
                    </span>
                  ) : null}
                  <div className="tracker-blunder-actions">
                    <Button
                      variant="secondary"
                      aria-pressed={entry.resolved}
                      onClick={() => storageAdapter.toggleBlunderResolved(entry.id)}
                    >
                      {entry.resolved ? 'Reopen' : 'Mark Reviewed'}
                    </Button>
                    {entry.canDelete && (
                      <Button
                        variant="danger"
                        onClick={() => storageAdapter.deleteBlunder(entry.id)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </StudyDisclosure>
              </article>
            );
          })}
        </div>
      )}
      </ActiveRecallGroup>

      <Dialog isOpen={isAddOpen} onClose={closeAddModal} title="Add Blunder Entry">
        <form noValidate className="tracker-form" onSubmit={handleAddSubmit}>
          {addError ? (
            <div role="alert" className="tracker-alert">
              {addError}
            </div>
          ) : null}

          <div className="tracker-form-row">
            <div>
              <label htmlFor="blunder-add-subject" className="tracker-filter-label">
                Subject
              </label>
              <select
                id="blunder-add-subject"
                className="tracker-control"
                value={draftSubject}
                onChange={(e) => setDraftSubject(e.target.value)}
              >
                {SUBJECT_WEIGHTAGES.map((s) => (
                  <option key={s.id} value={s.subject}>
                    {s.subject}
                  </option>
                ))}
                <option value="Milestone Mocks">Milestone Mocks</option>
              </select>
            </div>

            <div>
              <label htmlFor="blunder-add-type" className="tracker-filter-label">
                Error Type
              </label>
              <select
                id="blunder-add-type"
                className="tracker-control"
                value={draftErrorType}
                onChange={(e) => setDraftErrorType(e.target.value as BlunderErrorType)}
              >
                {ERROR_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="blunder-add-title" className="tracker-filter-label">
              Concept / Question Reference
            </label>
            <input
              id="blunder-add-title"
              type="text"
              className="tracker-control"
              value={draftTitle}
              onChange={(e) => {
                setDraftTitle(e.target.value);
                setAddFieldErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="e.g. Nyquist encirclement sign convention"
              {...getFieldValidationProps(addFieldErrors.title, 'blunder-add-title-error')}
            />
            <FieldError id="blunder-add-title-error" error={addFieldErrors.title} />
          </div>

          <div>
            <label htmlFor="blunder-add-note" className="tracker-filter-label">
              What Went Wrong & Prevention Rule
            </label>
            <textarea
              id="blunder-add-note"
              rows={3}
              className="tracker-control"
              value={draftNote}
              onChange={(e) => {
                setDraftNote(e.target.value);
                setAddFieldErrors((prev) => ({ ...prev, note: undefined }));
              }}
              placeholder="Describe the mistake and how to avoid it next time"
              {...getFieldValidationProps(addFieldErrors.note, 'blunder-add-note-error')}
            />
            <FieldError id="blunder-add-note-error" error={addFieldErrors.note} />
          </div>

          <div>
            <label htmlFor="blunder-add-fix-heuristic" className="tracker-filter-label">
              Fix Heuristic (optional)
            </label>
            <input
              id="blunder-add-fix-heuristic"
              type="text"
              className="tracker-control"
              value={draftFixHeuristic}
              onChange={(e) => setDraftFixHeuristic(e.target.value)}
              placeholder="e.g. Zero independent sources and apply 1V test source"
            />
          </div>

          <div>
            <label htmlFor="blunder-add-rederivation" className="tracker-filter-label">
              Re-derivation Prompt (optional)
            </label>
            <input
              id="blunder-add-rederivation"
              type="text"
              className="tracker-control"
              value={draftRederivation}
              onChange={(e) => setDraftRederivation(e.target.value)}
              placeholder="e.g. Derive Rth from Vtest / Itest without notes"
            />
          </div>

          <div className="tracker-form-actions">
            <Button type="button" variant="secondary" onClick={closeAddModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Blunder
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};
