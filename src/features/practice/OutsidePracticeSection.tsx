import React, { useEffect, useMemo, useState } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getExamTrackMeta, getSelectedTracksCoveringTopic } from '@/domain/exam-tracks';
import { getLocalTodayDate } from '@/domain/days-remaining';
import type { ExamTrackId, OutsidePracticeKind } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import './OutsidePracticeSection.css';

type LogKind = 'Questions' | 'Mock' | 'Interview';
type HistoryScope = 'selected' | 'all' | 'unassigned';

const LOG_KINDS: readonly LogKind[] = ['Questions', 'Mock', 'Interview'];

function isValidIsoDate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

export const OutsidePracticeSection: React.FC<{initialTopic?:string; topicRequest?:number}> = ({initialTopic,topicRequest}) => {
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [workspace, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());

  const [kind, setKind] = useState<LogKind>('Questions');
  const [chosenExam, setChosenExam] = useState<string | null>(null);
  const [stage, setStage] = useState<string>('');
  const [topicId, setTopicId] = useState<string>(()=>initialTopic && workspace.topics.has(initialTopic) ? initialTopic : '');
  const coveringTracks = topicId ? getSelectedTracksCoveringTopic(catalog, workspace, topicId) : [];
  const needsExamChoice = coveringTracks.length > 1;
  const defaultExam = coveringTracks[0] ?? workspace.selectedTracks[0] ?? 'gate-ec';
  const exam = chosenExam ?? (needsExamChoice ? '' : defaultExam);
  const [label, setLabel] = useState<string>('');
  const [scoredRaw,setScoredRaw] = useState('');
  const [date, setDate] = useState<string>(() => getLocalTodayDate());
  const [countRaw, setCountRaw] = useState<string>('25');
  const [correctRaw, setCorrectRaw] = useState<string>('');
  const [scoreRaw, setScoreRaw] = useState<string>('');
  const [maxRaw, setMaxRaw] = useState<string>('100');

  const [errors, setErrors] = useState<{
    exam?: string;
    label?: string;
    date?: string;
    scored?: string;
    count?: string;
    correct?: string;
    score?: string;
    max?: string;
  }>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  React.useLayoutEffect(()=>{
    if (!initialTopic || !storageAdapter.getTrackWorkspaceState().topics.has(initialTopic)) return;
    setTopicId(initialTopic);
    setChosenExam(null);
    setStage('');
  },[initialTopic,topicRequest]);

  const [historyScope, setHistoryScope] = useState<HistoryScope>('selected');
  const [assignDrafts, setAssignDrafts] = useState<Record<string, ExamTrackId>>({});
  const [flaggingRecordId, setFlaggingRecordId] = useState<string | null>(null);
  const [flagQuestionRef, setFlagQuestionRef] = useState<string>('');
  const [flagNote, setFlagNote] = useState<string>('');
  const [flagError, setFlagError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setWorkspace(storageAdapter.getTrackWorkspaceState());
    sync();
    return storageAdapter.subscribe(sync);
  }, []);

  const selectedTrackMeta = useMemo(
    () => (exam ? getExamTrackMeta(catalog, exam as ExamTrackId) : undefined),
    [catalog, exam],
  );

  const unassignedCount = useMemo(
    () => workspace.practice.filter((rec) => rec.exam === null).length,
    [workspace.practice],
  );

  const visibleHistory = useMemo(() => {
    const selectedSet = new Set(workspace.selectedTracks);
    return workspace.practice.filter((rec) => {
      if (historyScope === 'unassigned') {
        return rec.exam === null;
      }
      if (historyScope === 'selected') {
        return rec.exam !== null && selectedSet.has(rec.exam);
      }
      return true;
    });
  }, [workspace.practice, workspace.selectedTracks, historyScope]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: typeof errors = {};
    if (needsExamChoice && !exam) {
      nextErrors.exam = 'Choose which exam this practice belongs to.';
    }

    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      nextErrors.label = 'Enter the book, test series, or interview session name.';
    }

    if (!isValidIsoDate(date)) {
      nextErrors.date = 'Choose a valid YYYY-MM-DD date.';
    }

    const parsedCount = Number(countRaw);
    if (!Number.isInteger(parsedCount) || parsedCount < 0 || (kind === 'Questions' && parsedCount <= 0)) {
      nextErrors.count =
        kind === 'Questions'
          ? 'Attempted questions must be a positive whole number.'
          : 'Question/item count must be a non-negative whole number.';
    }

    let parsedCorrect: number | undefined;
    let parsedScore: number | undefined;
    let parsedMax: number | undefined;

    if (kind === 'Questions' && correctRaw.trim() !== '') {
      const c = Number(correctRaw);
      if (!Number.isInteger(c) || c < 0) {
        nextErrors.correct = 'Correct count must be a non-negative whole number.';
      } else if (!nextErrors.count && c > parsedCount) {
        nextErrors.correct = 'Correct count cannot exceed attempted questions.';
      } else {
        parsedCorrect = c;
      }
    }

    let parsedScored: number | undefined;
    if (kind==='Questions' && scoredRaw.trim()) {
      const n = Number(scoredRaw);
      if (!Number.isInteger(n) || n < 0 || n > parsedCount) {
        nextErrors.scored = 'Enter a whole number between zero and the attempted count.';
      } else if (n === 0 && correctRaw.trim()) {
        nextErrors.correct = 'Leave correct count blank for an unscored set.';
      } else if (n > 0 && !correctRaw.trim()) {
        nextErrors.correct = 'Enter the correct count, including zero, or leave both scores blank.';
      } else if (parsedCorrect !== undefined && parsedCorrect > n) {
        nextErrors.correct = 'Correct count cannot exceed scored questions.';
      } else parsedScored = n;
    }

    if (kind === 'Mock' || kind === 'Interview') {
      if (scoreRaw.trim() !== '') {
        const s = Number(scoreRaw);
        if (!Number.isFinite(s)) {
          nextErrors.score = 'Score must be a valid number.';
        } else {
          parsedScore = s;
        }
      }
      if (maxRaw.trim() !== '') {
        const m = Number(maxRaw);
        if (!Number.isFinite(m) || m <= 0) {
          nextErrors.max = 'Max score must be greater than zero.';
        } else {
          parsedMax = m;
        }
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setFeedback(null);
      if (nextErrors.exam) document.getElementById('outside-exam')?.focus();
      return;
    }

    const saved = storageAdapter.addOutsidePracticeLog({
      exam: exam ? (exam as ExamTrackId) : null,
      stage: stage.trim(),
      label: trimmedLabel,
      date: date.trim(),
      type: kind as OutsidePracticeKind,
      count: parsedCount,
      ...(parsedCorrect !== undefined ? { correct: parsedCorrect } : {}),
      ...(parsedScored !== undefined ? { scored: parsedScored } : {}),
      ...(parsedScore !== undefined ? { score: parsedScore } : {}),
      ...(parsedMax !== undefined ? { max: parsedMax } : {}),
      ...(topicId ? { topic: topicId } : {}),
    });

    setErrors({});
    setLabel('');
    setChosenExam(null);
    setStage('');
    setCorrectRaw('');
    setScoredRaw('');
    setScoreRaw('');
    setFeedback(
      saved.exam
        ? `Logged "${saved.label}" to ${getExamTrackMeta(catalog, saved.exam)?.name ?? saved.exam}.`
        : `Logged "${saved.label}" as exam unassigned.`,
    );
  };

  return (
    <div className="outside-practice-panel">
      <section className="outside-form-section" aria-labelledby="outside-log-heading">
        <div className="outside-section-head">
          <div>
            <h2 id="outside-log-heading" className="outside-section-title">
              Log Outside Practice & Multi-Exam Sessions
            </h2>
            <p className="outside-section-desc">
              Record external workbook sets, full-length coaching mocks, or technical interview drills across any of the 7 electronics tracks.
            </p>
          </div>
          <div className="outside-kind-group" role="group" aria-label="Session kind">
            {LOG_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k);
                  setErrors({});
                }}
                className={`outside-kind-btn ${kind === k ? 'outside-kind-btn--active' : ''}`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        <form noValidate onSubmit={handleSubmit} className="outside-form-grid">
          <div className="outside-field">
            <label htmlFor="outside-exam" className="outside-field-label">
              Exam Track
            </label>
            <select
              id="outside-exam"
              className="outside-control"
              value={exam}
              onChange={(e) => {
                setChosenExam(e.target.value);
                setStage('');
                setErrors((prev) => ({ ...prev, exam: undefined }));
              }}
              required={needsExamChoice}
              {...getFieldValidationProps(errors.exam, 'outside-exam-error')}
            >
              <option value="">{needsExamChoice ? 'Choose an exam' : 'Exam unassigned'}</option>
              {catalog.tracks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name}
                </option>
              ))}
            </select>
            <FieldError id="outside-exam-error" error={errors.exam} />
          </div>

          <div className="outside-field">
            <label htmlFor="outside-stage" className="outside-field-label">
              Exam Stage
            </label>
            <select
              id="outside-stage"
              className="outside-control"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="">General / Unspecified</option>
              {(selectedTrackMeta?.stages ?? []).map((st) => (
                <option key={st.name} value={st.name}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="outside-field">
            <label htmlFor="outside-topic" className="outside-field-label">
              Topic (Optional)
            </label>
            <select
              id="outside-topic"
              className="outside-control"
              value={topicId}
              onChange={(e) => {
                setTopicId(e.target.value);
                if (chosenExam === null) setStage('');
                setErrors((prev) => ({ ...prev, exam: undefined }));
              }}
            >
              <option value="">Any / Mixed topics</option>
              {[...workspace.topics.values()]
                .filter((t) => !workspace.hiddenTopicIds.has(t.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="outside-field outside-field--wide">
            <label htmlFor="outside-label" className="outside-field-label">
              Source or Session Label
            </label>
            <input
              id="outside-label"
              type="text"
              className="outside-control"
              placeholder={
                kind === 'Questions'
                  ? 'e.g. ISRO 2022 PYQ Set or MadeEasy Workbook Ch.3'
                  : kind === 'Mock'
                  ? 'e.g. ACE Full-Length Test 04'
                  : 'e.g. BARC Technical Panel Drill (Signals & EDC)'
              }
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                setErrors((prev) => ({ ...prev, label: undefined }));
              }}
              {...getFieldValidationProps(errors.label, 'outside-label-error')}
            />
            <FieldError id="outside-label-error" error={errors.label} />
          </div>

          <div className="outside-field">
            <label htmlFor="outside-date" className="outside-field-label">
              Session Date
            </label>
            <input
              id="outside-date"
              type="date"
              className="outside-control outside-control--mono tabular-nums"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setErrors((prev) => ({ ...prev, date: undefined }));
              }}
              {...getFieldValidationProps(errors.date, 'outside-date-error')}
            />
            <FieldError id="outside-date-error" error={errors.date} />
          </div>

          <div className="outside-field">
            <label htmlFor="outside-count" className="outside-field-label">
              {kind === 'Questions' ? 'Questions Attempted' : 'Questions / Prompts'}
            </label>
            <input
              id="outside-count"
              type="number"
              className="outside-control outside-control--mono tabular-nums"
              value={countRaw}
              onChange={(e) => {
                setCountRaw(e.target.value);
                setErrors((prev) => ({ ...prev, count: undefined }));
              }}
              {...getFieldValidationProps(errors.count, 'outside-count-error')}
            />
            <FieldError id="outside-count-error" error={errors.count} />
          </div>

          {kind === 'Questions' ? (
            <>
            <div className="outside-field">
              <label htmlFor="outside-scored" className="outside-field-label">Questions scored (optional)</label>
              <input type="number" id="outside-scored" className="outside-control outside-control--mono tabular-nums"
                value={scoredRaw} min="0" placeholder="All if graded"
                onChange={e=>{setScoredRaw(e.target.value); setErrors(prev=>({...prev,scored:undefined,correct:undefined}));}}
                {...getFieldValidationProps(errors.scored,'outside-scored-error')}/>
              <FieldError id="outside-scored-error" error={errors.scored}/>
            </div>
            <div className="outside-field">
              <label htmlFor="outside-correct" className="outside-field-label">
                Correct Count (Optional)
              </label>
              <input
                id="outside-correct"
                type="number"
                className="outside-control outside-control--mono tabular-nums"
                value={correctRaw}
                placeholder="e.g. 20"
                onChange={(e) => {
                  setCorrectRaw(e.target.value);
                  setErrors((prev) => ({ ...prev, correct: undefined }));
                }}
                {...getFieldValidationProps(errors.correct, 'outside-correct-error')}
              />
              <FieldError id="outside-correct-error" error={errors.correct} />
              <small>Leave both counts blank for unscored practice.</small>
            </div>
            </>
          ) : (
            <>
              <div className="outside-field">
                <label htmlFor="outside-score" className="outside-field-label">
                  Score Obtained
                </label>
                <input
                  id="outside-score"
                  type="number"
                  step="any"
                  className="outside-control outside-control--mono tabular-nums"
                  value={scoreRaw}
                  placeholder="Optional"
                  onChange={(e) => {
                    setScoreRaw(e.target.value);
                    setErrors((prev) => ({ ...prev, score: undefined }));
                  }}
                  {...getFieldValidationProps(errors.score, 'outside-score-error')}
                />
                <FieldError id="outside-score-error" error={errors.score} />
              </div>

              <div className="outside-field">
                <label htmlFor="outside-max" className="outside-field-label">
                  Max Score
                </label>
                <input
                  id="outside-max"
                  type="number"
                  step="any"
                  className="outside-control outside-control--mono tabular-nums"
                  value={maxRaw}
                  onChange={(e) => {
                    setMaxRaw(e.target.value);
                    setErrors((prev) => ({ ...prev, max: undefined }));
                  }}
                  {...getFieldValidationProps(errors.max, 'outside-max-error')}
                />
                <FieldError id="outside-max-error" error={errors.max} />
              </div>
            </>
          )}

          <div className="outside-submit-row">
            <Button type="submit" variant="primary">
              Log Practice Session
            </Button>
          </div>
        </form>

        {feedback && (
          <div role="status" aria-live="polite" className="outside-feedback-banner">
            {feedback}
          </div>
        )}
      </section>

      <section className="outside-history-section" aria-labelledby="outside-history-heading">
        <div className="outside-history-head">
          <h2 id="outside-history-heading" className="outside-section-title">
            Practice History
          </h2>
          <div className="outside-history-filters" role="group" aria-label="Filter practice history">
            <button
              type="button"
              aria-pressed={historyScope === 'selected'}
              onClick={() => setHistoryScope('selected')}
              className={`outside-kind-btn ${historyScope === 'selected' ? 'outside-kind-btn--active' : ''}`}
            >
              Active Tracks
            </button>
            <button
              type="button"
              aria-pressed={historyScope === 'all'}
              onClick={() => setHistoryScope('all')}
              className={`outside-kind-btn ${historyScope === 'all' ? 'outside-kind-btn--active' : ''}`}
            >
              All Exams ({workspace.practice.length})
            </button>
            <button
              type="button"
              aria-pressed={historyScope === 'unassigned'}
              onClick={() => setHistoryScope('unassigned')}
              className={`outside-kind-btn ${historyScope === 'unassigned' ? 'outside-kind-btn--active' : ''}`}
            >
              Exam unassigned ({unassignedCount})
            </button>
          </div>
        </div>

        {visibleHistory.length === 0 ? (
          <StateBlock
            kind="empty"
            title="No outside practice records in this filter"
            body="Log an external question set, mock, or interview session above, or switch to All Exams."
          />
        ) : (
          <ul className="outside-history-list">
            {visibleHistory.map((rec) => {
              const examMeta = rec.exam ? getExamTrackMeta(catalog, rec.exam) : undefined;
              const topicMeta = rec.topic ? workspace.topics.get(rec.topic) : undefined;
              const linkedFlags = [...workspace.flags.values()].filter(
                (f) => f.sourceKind === 'outside-practice' && f.sourceId === rec.id,
              );
              const retryTargetFlag = rec.retryOfFlagId
                ? workspace.flags.get(rec.retryOfFlagId)
                : undefined;
              const accuracyPct =
                (rec.scored ?? rec.count) > 0 && rec.correct !== undefined
                  ? Math.round((rec.correct / (rec.scored ?? rec.count)) * 100)
                  : null;
              const pendingAssignExam = assignDrafts[rec.id] ?? workspace.selectedTracks[0] ?? 'gate-ec';

              return (
                <li key={rec.id} className="outside-history-item">
                  <div className="outside-history-main">
                    <div className="outside-history-meta">
                      <Badge variant="status">
                        {rec.type === 'Attempt' ? 'Built-in PYQ' : rec.type}
                      </Badge>
                      {rec.isRetry && <Badge variant="status">Retry</Badge>}
                      <Badge variant={examMeta ? 'verified' : 'needs-review'}>
                        {examMeta ? examMeta.name : 'Exam unassigned'}
                      </Badge>
                      {rec.stage && <span className="outside-history-tag">{rec.stage}</span>}
                      {topicMeta && <span className="outside-history-tag">{topicMeta.name}</span>}
                      {retryTargetFlag && (
                        <span className="outside-history-tag">
                          Linked to {retryTargetFlag.questionRef}
                        </span>
                      )}
                      {linkedFlags.length > 0 && (
                        <span className="outside-history-tag">
                          {linkedFlags.length} flagged
                        </span>
                      )}
                    </div>
                    <strong className="outside-history-label">{rec.label}</strong>
                    <div className="outside-history-stats font-mono tabular-nums">
                      <span>{rec.date || 'No date'}</span>
                      <span>{rec.count} items</span>
                      {rec.correct !== undefined && (
                        <span>
                          {rec.correct}/{rec.scored ?? rec.count} correct{accuracyPct !== null ? ` (${accuracyPct}%)` : ''}
                        </span>
                      )}
                      {rec.score !== undefined && (
                        <span>
                          Score: {rec.score}
                          {rec.max ? ` / ${rec.max}` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="outside-history-actions">
                    <Button
                      variant="secondary"
                      aria-label={`Flag question on ${rec.label}`}
                      onClick={() => {
                        setFlaggingRecordId(flaggingRecordId === rec.id ? null : rec.id);
                        setFlagQuestionRef('');
                        setFlagNote('');
                        setFlagError(null);
                      }}
                    >
                      Flag question
                    </Button>
                  </div>

                  {flaggingRecordId === rec.id && (
                    <form
                      className="outside-flag-form"
                      noValidate
                      onSubmit={(e) => {
                        e.preventDefault();
                        try {
                          const created = storageAdapter.addQuestionFlag({
                            sourceKind: 'outside-practice',
                            sourceId: rec.id,
                            sourceLabel: rec.label,
                            exam: rec.exam,
                            topic: rec.topic,
                            questionRef: flagQuestionRef,
                            note: flagNote,
                          });
                          setFeedback(`Flagged ${created.questionRef} on "${rec.label}".`);
                          setFlaggingRecordId(null);
                          setFlagQuestionRef('');
                          setFlagNote('');
                          setFlagError(null);
                        } catch (err) {
                          setFlagError(
                            err instanceof Error ? err.message : 'Unable to save question flag.',
                          );
                        }
                      }}
                    >
                      <div className="outside-flag-grid">
                        <div className="outside-field">
                          <label htmlFor={`flag-ref-${rec.id}`} className="outside-field-label">
                            Question Reference
                          </label>
                          <input
                            id={`flag-ref-${rec.id}`}
                            type="text"
                            className="outside-control"
                            placeholder="e.g. Q7 or p.42 Q3"
                            value={flagQuestionRef}
                            onChange={(e) => {
                              setFlagQuestionRef(e.target.value);
                              setFlagError(null);
                            }}
                            {...getFieldValidationProps(flagError ?? undefined, `flag-ref-err-${rec.id}`)}
                          />
                          <FieldError id={`flag-ref-err-${rec.id}`} error={flagError ?? undefined} />
                        </div>

                        <div className="outside-field">
                          <label htmlFor={`flag-note-${rec.id}`} className="outside-field-label">
                            Flag Note (Optional)
                          </label>
                          <input
                            id={`flag-note-${rec.id}`}
                            type="text"
                            className="outside-control"
                            placeholder="Concept slip or formula to re-derive"
                            value={flagNote}
                            onChange={(e) => setFlagNote(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="outside-flag-actions">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            setFlaggingRecordId(null);
                            setFlagError(null);
                          }}
                        >
                          Cancel
                        </Button>
                        <Button type="submit" variant="primary">
                          Save Flag
                        </Button>
                      </div>
                    </form>
                  )}

                  {rec.exam === null && (
                    <div className="outside-assign-box">
                      <select
                        aria-label={`Assign exam for ${rec.label}`}
                        className="outside-control"
                        value={pendingAssignExam}
                        onChange={(e) =>
                          setAssignDrafts((prev) => ({
                            ...prev,
                            [rec.id]: e.target.value as ExamTrackId,
                          }))
                        }
                      >
                        {catalog.tracks.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.name}
                          </option>
                        ))}
                      </select>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          storageAdapter.assignPracticeExam(rec.id, pendingAssignExam);
                          setFeedback(
                            `Assigned "${rec.label}" to ${getExamTrackMeta(catalog, pendingAssignExam)?.name ?? pendingAssignExam}.`,
                          );
                        }}
                      >
                        Assign exam
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
