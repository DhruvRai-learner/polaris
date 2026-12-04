import React, { useEffect, useMemo, useState } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { getExamTrackMeta } from '@/domain/exam-tracks';
import type { ExamTrackId, QuestionFlag, TrackPracticeRecord } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import './FlaggedQuestionsPanel.css';

type ReviewStatusFilter = 'all' | 'unreviewed' | 'reviewed' | 'retried';

function getSourceKindLabel(sourceKind: QuestionFlag['sourceKind']): string {
  switch (sourceKind) {
    case 'mock-log':
      return 'Mock Log';
    case 'outside-practice':
      return 'Outside Practice';
    case 'question':
      return 'PYQ Question';
  }
}

export const FlaggedQuestionsPanel: React.FC = () => {
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [workspace, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  const [mocks, setMocks] = useState(() => storageAdapter.getMocks());

  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('all');
  const [examFilter, setExamFilter] = useState<'all' | ExamTrackId>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [retryingFlagId, setRetryingFlagId] = useState<string | null>(null);
  const [retryCountRaw, setRetryCountRaw] = useState<string>('1');
  const [retryCorrectRaw, setRetryCorrectRaw] = useState<string>('');
  const [retryDate, setRetryDate] = useState<string>(() => getLocalTodayDate());
  const [retryExam, setRetryExam] = useState<string>('');
  const [retryLabel, setRetryLabel] = useState<string>('');
  const [retryError, setRetryError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setWorkspace(storageAdapter.getTrackWorkspaceState());
      setMocks(storageAdapter.getMocks());
    };
    sync();
    return storageAdapter.subscribe(sync);
  }, []);

  const allFlags = useMemo(
    () =>
      [...workspace.flags.values()].sort(
        (a, b) => Number(a.reviewed) - Number(b.reviewed) || b.at.localeCompare(a.at),
      ),
    [workspace.flags],
  );

  const practiceById = useMemo(() => {
    const map = new Map<string, TrackPracticeRecord>();
    for (const rec of workspace.practice) {
      map.set(rec.id, rec);
    }
    return map;
  }, [workspace.practice]);

  const mockById = useMemo(() => {
    const map = new Map(mocks.map((mock) => [mock.id, mock]));
    return map;
  }, [mocks]);

  const unreviewedCount = useMemo(
    () => allFlags.filter((flag) => !flag.reviewed).length,
    [allFlags],
  );
  const reviewedCount = useMemo(
    () => allFlags.filter((flag) => flag.reviewed).length,
    [allFlags],
  );
  const retriedCount = useMemo(
    () => allFlags.filter((flag) => flag.retryRecordIds.length > 0).length,
    [allFlags],
  );

  const totalRetryAttempts = useMemo(
    () => allFlags.reduce((acc, f) => acc + f.retryRecordIds.length, 0),
    [allFlags],
  );

  const visibleFlags = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFlags.filter((flag) => {
      if (statusFilter === 'unreviewed' && flag.reviewed) return false;
      if (statusFilter === 'reviewed' && !flag.reviewed) return false;
      if (statusFilter === 'retried' && flag.retryRecordIds.length === 0) return false;
      if (examFilter !== 'all' && flag.exam !== examFilter) return false;
      if (q) {
        const topicName = flag.topic ? workspace.topics.get(flag.topic)?.name ?? '' : '';
        const haystack = [
          flag.questionRef,
          flag.sourceLabel ?? '',
          flag.note ?? '',
          topicName,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allFlags, statusFilter, examFilter, searchQuery, workspace.topics]);

  const openRetryForm = (flag: QuestionFlag) => {
    if (retryingFlagId === flag.id) {
      setRetryingFlagId(null);
      setRetryError(null);
      return;
    }
    setRetryingFlagId(flag.id);
    setRetryCountRaw('1');
    setRetryCorrectRaw('');
    setRetryDate(getLocalTodayDate());
    setRetryExam(flag.exam ?? workspace.selectedTracks[0] ?? '');
    setRetryLabel(
      flag.sourceLabel ? `Retry: ${flag.questionRef} (${flag.sourceLabel})` : `Retry: ${flag.questionRef}`,
    );
    setRetryError(null);
  };

  const handleToggleReviewed = (flag: QuestionFlag) => {
    const nextReviewed = !flag.reviewed;
    storageAdapter.setFlagReviewed(flag.id, nextReviewed);
    setFeedback(
      nextReviewed
        ? `Marked ${flag.questionRef} reviewed (0 attempts added).`
        : `Reopened ${flag.questionRef} for review.`,
    );
  };

  const handleSaveRetry = (event: React.FormEvent, flag: QuestionFlag) => {
    event.preventDefault();
    const count = Number.parseInt(retryCountRaw, 10);
    if (!Number.isInteger(count) || count <= 0) {
      setRetryError('Retry attempts must be a whole number of at least 1.');
      return;
    }
    let correct: number | undefined;
    if (retryCorrectRaw.trim() !== '') {
      const parsedCorrect = Number.parseInt(retryCorrectRaw, 10);
      if (!Number.isInteger(parsedCorrect) || parsedCorrect < 0 || parsedCorrect > count) {
        setRetryError('Correct count must be between 0 and retry attempts.');
        return;
      }
      correct = parsedCorrect;
    }

    try {
      const created = storageAdapter.logFlagRetry({
        flagId: flag.id,
        date: retryDate || getLocalTodayDate(),
        count,
        correct,
        label: retryLabel,
        exam: retryExam ? (retryExam as ExamTrackId) : null,
      });
      const examName = created.exam
        ? getExamTrackMeta(catalog, created.exam)?.name ?? created.exam
        : 'Unassigned';
      setFeedback(`Logged Retry for ${flag.questionRef} under ${examName} (+${created.count}).`);
      setRetryingFlagId(null);
      setRetryError(null);
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : 'Unable to save retry attempt.');
    }
  };

  return (
    <div className="flags-panel">
      <section className="flags-toolbar" aria-labelledby="flags-heading">
        <div>
          <h2 id="flags-heading" className="flags-heading">
            Flagged Questions &amp; Retry Queue
          </h2>
          <p className="flags-desc">
            Review bookmarked workbook, mock, or PYQ questions without inflating attempt counts.
            Log a separate Retry when you re-solve a flagged item under an exam.
          </p>
        </div>

        <div className="flags-kpi-strip" aria-label="Flagged queue summary">
          <div className="flags-kpi-tile">
            <span className="flags-kpi-label">Total Flagged</span>
            <strong className="flags-kpi-val font-mono tabular-nums">{allFlags.length}</strong>
          </div>
          <div className="flags-kpi-tile">
            <span className="flags-kpi-label">Needs Review</span>
            <strong className="flags-kpi-val font-mono tabular-nums">{unreviewedCount}</strong>
          </div>
          <div className="flags-kpi-tile">
            <span className="flags-kpi-label">Reviewed (0 Attempts)</span>
            <strong className="flags-kpi-val font-mono tabular-nums">{reviewedCount}</strong>
          </div>
          <div className="flags-kpi-tile">
            <span className="flags-kpi-label">Retries Logged</span>
            <strong className="flags-kpi-val font-mono tabular-nums">{totalRetryAttempts}</strong>
          </div>
        </div>

        <div className="flags-filters-row">
          <div className="flags-status-group" role="group" aria-label="Review status filter">
            <button
              type="button"
              aria-pressed={statusFilter === 'all'}
              onClick={() => setStatusFilter('all')}
              className={`flags-filter-btn ${statusFilter === 'all' ? 'flags-filter-btn--active' : ''}`}
            >
              All Flagged ({allFlags.length})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'unreviewed'}
              onClick={() => setStatusFilter('unreviewed')}
              className={`flags-filter-btn ${
                statusFilter === 'unreviewed' ? 'flags-filter-btn--active' : ''
              }`}
            >
              Needs Review ({unreviewedCount})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'reviewed'}
              onClick={() => setStatusFilter('reviewed')}
              className={`flags-filter-btn ${
                statusFilter === 'reviewed' ? 'flags-filter-btn--active' : ''
              }`}
            >
              Reviewed ({reviewedCount})
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === 'retried'}
              onClick={() => setStatusFilter('retried')}
              className={`flags-filter-btn ${statusFilter === 'retried' ? 'flags-filter-btn--active' : ''}`}
            >
              Retried ({retriedCount})
            </button>
          </div>

          <div className="flags-secondary-filters">
            <div className="flags-search-filter">
              <label htmlFor="flags-search-input" className="flags-exam-label">
                Search flagged questions
              </label>
              <div className="flags-search-row">
                <input
                  id="flags-search-input"
                  type="search"
                  className="flags-control flags-search-input"
                  placeholder="Search Q7, source mock, topic, or note..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => setSearchQuery('')}
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>

            <div className="flags-exam-filter">
              <label htmlFor="flags-exam-select" className="flags-exam-label">
                Exam filter
              </label>
              <select
                id="flags-exam-select"
                className="flags-control"
                value={examFilter}
                onChange={(e) => setExamFilter(e.target.value as 'all' | ExamTrackId)}
              >
                <option value="all">All Exams</option>
                {catalog.tracks.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {feedback && (
          <div role="status" aria-live="polite" className="flags-feedback-banner">
            {feedback}
          </div>
        )}
      </section>

      {visibleFlags.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No flagged questions in this filter"
          body="Use Flag question in Outside Log or Flag Q in Tracker Mock Test Log to save tricky workbook or mock items."
        />
      ) : (
        <ul className="flags-list">
          {visibleFlags.map((flag) => {
            const examMeta = flag.exam ? getExamTrackMeta(catalog, flag.exam) : undefined;
            const topicMeta = flag.topic ? workspace.topics.get(flag.topic) : undefined;
            const parentMock = flag.sourceKind === 'mock-log' ? mockById.get(flag.sourceId) : undefined;
            const parentPractice =
              flag.sourceKind === 'outside-practice' ? practiceById.get(flag.sourceId) : undefined;
            const retryRecords = flag.retryRecordIds
              .map((id) => practiceById.get(id))
              .filter((rec): rec is TrackPracticeRecord => Boolean(rec));
            const isRetrying = retryingFlagId === flag.id;

            return (
              <li key={flag.id} className="flags-item">
                <div className="flags-item-head">
                  <div className="flags-item-badges">
                    <Badge variant={flag.reviewed ? 'verified' : 'needs-review'}>
                      {flag.reviewed ? 'Reviewed' : 'Needs Review'}
                    </Badge>
                    <Badge variant="status">{getSourceKindLabel(flag.sourceKind)}</Badge>
                    <Badge variant={examMeta ? 'verified' : 'needs-review'}>
                      {examMeta ? examMeta.name : 'Exam unassigned'}
                    </Badge>
                    {topicMeta && <span className="flags-tag">{topicMeta.name}</span>}
                    {retryRecords.length > 0 && (
                      <Badge variant="status">
                        Retry ({retryRecords.length})
                      </Badge>
                    )}
                  </div>

                  <div className="flags-item-actions">
                    <Button variant="secondary" onClick={() => handleToggleReviewed(flag)}>
                      {flag.reviewed ? 'Reopen Review' : 'Mark Reviewed'}
                      <span className="sr-only"> ({flag.questionRef})</span>
                    </Button>
                    <Button variant="primary" onClick={() => openRetryForm(flag)}>
                      {isRetrying ? 'Close Retry' : 'Log Retry'}
                      <span className="sr-only"> ({flag.questionRef})</span>
                    </Button>
                  </div>
                </div>

                <div className="flags-item-title-row">
                  <strong className="flags-ref">{flag.questionRef}</strong>
                  <span className="flags-source-meta">
                    Source: {flag.sourceLabel ?? flag.sourceId}
                  </span>
                </div>

                {parentMock && (
                  <p className="flags-parent-meta font-mono tabular-nums">
                    Original mock preserved: {parentMock.score}/{parentMock.maxScore} ·{' '}
                    {parentMock.date}
                  </p>
                )}

                {parentPractice && (
                  <p className="flags-parent-meta font-mono tabular-nums">
                    Parent session: {parentPractice.date} · {parentPractice.count} items
                    {parentPractice.score !== undefined
                      ? ` · Score ${parentPractice.score}${parentPractice.max ? `/${parentPractice.max}` : ''}`
                      : ''}
                  </p>
                )}

                {flag.note && <p className="flags-note">{flag.note}</p>}

                {retryRecords.length > 0 && (
                  <ul className="flags-retries-list" aria-label={`Retries for ${flag.questionRef}`}>
                    {retryRecords.map((rec) => {
                      const retryExamMeta = rec.exam
                        ? getExamTrackMeta(catalog, rec.exam)
                        : undefined;
                      return (
                        <li key={rec.id} className="flags-retry-entry">
                          <Badge variant="status">Retry</Badge>
                          <span className="flags-retry-label">{rec.label}</span>
                          <span className="flags-retry-stats font-mono tabular-nums">
                            {rec.date} · {rec.count} attempt{rec.count === 1 ? '' : 's'}
                            {rec.correct !== undefined ? ` (${rec.correct}/${rec.count} correct)` : ''}
                            {retryExamMeta ? ` · ${retryExamMeta.name}` : ''}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {isRetrying && (
                  <form
                    className="flags-retry-form"
                    onSubmit={(e) => handleSaveRetry(e, flag)}
                    noValidate
                  >
                    <div className="flags-retry-grid">
                      <div className="flags-field">
                        <label htmlFor={`retry-count-${flag.id}`} className="flags-field-label">
                          Retry Attempted
                        </label>
                        <input
                          id={`retry-count-${flag.id}`}
                          type="number"
                          min="1"
                          step="1"
                          className="flags-control"
                          value={retryCountRaw}
                          onChange={(e) => {
                            setRetryCountRaw(e.target.value);
                            setRetryError(null);
                          }}
                          {...getFieldValidationProps(retryError ?? undefined, `retry-err-${flag.id}`)}
                        />
                      </div>

                      <div className="flags-field">
                        <label htmlFor={`retry-correct-${flag.id}`} className="flags-field-label">
                          Retry Correct (Optional)
                        </label>
                        <input
                          id={`retry-correct-${flag.id}`}
                          type="number"
                          min="0"
                          step="1"
                          placeholder="0"
                          className="flags-control"
                          value={retryCorrectRaw}
                          onChange={(e) => {
                            setRetryCorrectRaw(e.target.value);
                            setRetryError(null);
                          }}
                        />
                      </div>

                      <div className="flags-field">
                        <label htmlFor={`retry-date-${flag.id}`} className="flags-field-label">
                          Retry Date
                        </label>
                        <input
                          id={`retry-date-${flag.id}`}
                          type="date"
                          className="flags-control"
                          value={retryDate}
                          onChange={(e) => setRetryDate(e.target.value)}
                        />
                      </div>

                      <div className="flags-field">
                        <label htmlFor={`retry-exam-${flag.id}`} className="flags-field-label">
                          Retry Exam
                        </label>
                        <select
                          id={`retry-exam-${flag.id}`}
                          className="flags-control"
                          value={retryExam}
                          onChange={(e) => setRetryExam(e.target.value)}
                        >
                          <option value="">Exam unassigned</option>
                          {catalog.tracks.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flags-field flags-field--wide">
                        <label htmlFor={`retry-label-${flag.id}`} className="flags-field-label">
                          Retry Label
                        </label>
                        <input
                          id={`retry-label-${flag.id}`}
                          type="text"
                          className="flags-control"
                          value={retryLabel}
                          onChange={(e) => setRetryLabel(e.target.value)}
                        />
                      </div>
                    </div>

                    <FieldError id={`retry-err-${flag.id}`} error={retryError ?? undefined} />

                    <div className="flags-retry-submit">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setRetryingFlagId(null);
                          setRetryError(null);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary">
                        Save Retry
                      </Button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
