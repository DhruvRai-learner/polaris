import React, { useState } from 'react';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { scoreAttempt } from '@/domain/scoring';
import { KaTeXView } from '@/ui/KaTeXView';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import type { AttemptMode, AttemptScore, Question, QuestionOption } from '@/domain/types';

export const PracticeView: React.FC = () => {
  const paper = contentLoader.getPaper('gate-ec-2024');
  const allQuestions = paper?.questions ?? [];

  const [mode, setMode] = useState<AttemptMode>('practice');
  const [filterMode, setFilterMode] = useState<'all' | 'mistakes'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, string | number | string[]>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [showSolution, setShowSolution] = useState<Record<string, boolean>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [attemptScore, setAttemptScore] = useState<AttemptScore | null>(null);

  const missedIds = storageAdapter.getMissedQuestionIds();
  const displayedQuestions =
    filterMode === 'mistakes'
      ? allQuestions.filter((q) => missedIds.includes(q.id))
      : allQuestions;

  const currentQuestion = displayedQuestions[currentIndex];

  const handleSelectOption = (questionId: string, label: string) => {
    if (isSubmitted && mode === 'exam') return;

    if (currentQuestion?.type === 'msq') {
      const current = (responses[questionId] as string[]) || [];
      const updated = current.includes(label)
        ? current.filter((l) => l !== label)
        : [...current, label];
      setResponses({ ...responses, [questionId]: updated });
    } else {
      setResponses({ ...responses, [questionId]: label });
    }
  };

  const handleNatInput = (questionId: string, value: string) => {
    if (isSubmitted && mode === 'exam') return;
    setResponses({ ...responses, [questionId]: value });
  };

  const handleToggleMarkReview = (questionId: string) => {
    setMarkedForReview({ ...markedForReview, [questionId]: !markedForReview[questionId] });
  };

  // CBT keyboard shortcuts: 1-4 for options, M for review, N for next, P for previous
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Disabled while typing in inputs
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key;
      const currentQ = displayedQuestions[currentIndex];
      if (!currentQ) return;

      if (['1', '2', '3', '4'].includes(key)) {
        const optionIdx = parseInt(key, 10) - 1;
        const opt = currentQ.options[optionIdx];
        if (opt) {
          e.preventDefault();
          handleSelectOption(currentQ.id, opt.label);
        }
      } else if (key === 'm' || key === 'M') {
        e.preventDefault();
        handleToggleMarkReview(currentQ.id);
      } else if (key === 'n' || key === 'N') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.min(displayedQuestions.length - 1, prev + 1));
      } else if (key === 'p' || key === 'P') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, displayedQuestions, responses, isSubmitted, mode]);

  const handleSubmit = () => {
    const score = scoreAttempt(displayedQuestions, responses);
    setAttemptScore(score);
    setIsSubmitted(true);

    const nowIso = new Date().toISOString();

    // Save attempt to repository
    storageAdapter.saveAttempt({
      id: `att-${Date.now()}`,
      examId: 'gate-ece',
      paperId: paper?.id,
      mode,
      contentVersion: paper?.contentVersion || '1.0.0',
      startedAt: nowIso,
      submittedAt: nowIso,
      answers: displayedQuestions.map((q: Question) => ({
        questionId: q.id,
        response: responses[q.id] ?? null,
        timeSpentSeconds: 60,
        markedForReview: markedForReview[q.id],
      })),
      scoredCount: score.scoredCount,
      scoredTotal: score.scoredTotal,
      unscoredCount: score.unscoredCount,
    });

    // Append skill events for verified questions
    for (const res of score.questionResults) {
      if (res.isVerified) {
        const q = displayedQuestions.find((item: Question) => item.id === res.questionId);
        storageAdapter.appendEvent({
          id: `ev-q-${res.questionId}-${Date.now()}`,
          kind: 'question_answered',
          at: nowIso,
          payload: {
            questionId: res.questionId,
            correct: res.isCorrect,
            marks: q?.marks.correct ?? 1,
          },
        });

        // Resilience track: mistake retried
        const wasMissed = missedIds.includes(res.questionId);
        if (!res.isCorrect) {
          storageAdapter.recordMistake(res.questionId);
          if (wasMissed) {
            storageAdapter.appendEvent({
              id: `ev-retry-fail-${res.questionId}-${Date.now()}`,
              kind: 'mistake_retried',
              at: nowIso,
              payload: { questionId: res.questionId, correct: false },
            });
          }
        } else {
          if (wasMissed) {
            storageAdapter.resolveMistake(res.questionId);
            storageAdapter.appendEvent({
              id: `ev-retry-pass-${res.questionId}-${Date.now()}`,
              kind: 'mistake_retried',
              at: nowIso,
              payload: { questionId: res.questionId, correct: true },
            });
          }
        }
      }
    }
  };

  const handleReset = () => {
    setResponses({});
    setMarkedForReview({});
    setShowSolution({});
    setIsSubmitted(false);
    setAttemptScore(null);
    setCurrentIndex(0);
  };

  if (!paper || allQuestions.length === 0) {
    return (
      <div className="practice-view">
        <h1 style={{ fontSize: 'var(--font-h1-size)' }}>Practice</h1>
        <p style={{ color: 'var(--muted)' }}>No practice questions loaded.</p>
      </div>
    );
  }

  return (
    <div className="practice-view">
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 'var(--space-6)',
          borderBottom: '1px solid var(--line)',
          paddingBottom: 'var(--space-4)',
          flexWrap: 'wrap',
          gap: 'var(--space-4)',
        }}
      >
        <div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', textTransform: 'uppercase' }}>
            {paper.title} · {allQuestions.length} Questions
          </span>
          <h1 style={{ fontSize: 'var(--font-h1-size)', margin: 'var(--space-1) 0' }}>
            PYQ Practice
          </h1>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
          <div style={{ display: 'flex', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <button
              onClick={() => { setFilterMode('all'); handleReset(); }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-4)',
                backgroundColor: filterMode === 'all' ? 'var(--sage)' : 'var(--surface)',
                color: filterMode === 'all' ? 'var(--green)' : 'var(--muted)',
                fontWeight: filterMode === 'all' ? 600 : 400,
                border: 'none',
              }}
            >
              All Questions ({allQuestions.length})
            </button>
            <button
              onClick={() => { setFilterMode('mistakes'); handleReset(); }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-4)',
                backgroundColor: filterMode === 'mistakes' ? 'var(--sage)' : 'var(--surface)',
                color: filterMode === 'mistakes' ? 'var(--wrong-text)' : 'var(--muted)',
                fontWeight: filterMode === 'mistakes' ? 600 : 400,
                border: 'none',
              }}
            >
              Retry Mistakes ({missedIds.length})
            </button>
          </div>

          <div style={{ display: 'flex', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <button
              onClick={() => { setMode('practice'); handleReset(); }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-4)',
                backgroundColor: mode === 'practice' ? 'var(--sage)' : 'var(--surface)',
                color: mode === 'practice' ? 'var(--green)' : 'var(--muted)',
                fontWeight: mode === 'practice' ? 600 : 400,
                border: 'none',
              }}
            >
              Practice Mode
            </button>
            <button
              onClick={() => { setMode('exam'); handleReset(); }}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-4)',
                backgroundColor: mode === 'exam' ? 'var(--sage)' : 'var(--surface)',
                color: mode === 'exam' ? 'var(--green)' : 'var(--muted)',
                fontWeight: mode === 'exam' ? 600 : 400,
                border: 'none',
              }}
            >
              Exam Mode
            </button>
          </div>

          <Button variant="secondary" onClick={handleReset}>
            Reset
          </Button>
        </div>
      </div>

      {/* CBT Shortcuts Tip Banner */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-md)',
          padding: 'var(--space-2) var(--space-4)',
          marginBottom: 'var(--space-5)',
          fontSize: 'var(--font-label-size)',
          color: 'var(--muted)',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
        }}
      >
        <span>
          CBT Exam Speed Shortcuts: <strong>[1–4]</strong> Select Option · <strong>[M]</strong> Mark for Review · <strong>[N]</strong> Next · <strong>[P]</strong> Previous
        </span>
        {filterMode === 'mistakes' && (
          <span style={{ color: 'var(--wrong-text)', fontWeight: 600 }}>
            Mistakes Queue Active (Earning Resilience on retried passes)
          </span>
        )}
      </div>

      {/* Empty State for Mistakes Queue */}
      {displayedQuestions.length === 0 && filterMode === 'mistakes' && (
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-8) var(--space-6)',
            textAlign: 'center',
            marginBottom: 'var(--space-6)',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-h2-size)', color: 'var(--green)', marginBottom: 'var(--space-2)' }}>
            No Missed Questions in Queue
          </h2>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)', maxWidth: '500px', margin: '0 auto var(--space-4)' }}>
            Great job! When you answer verified questions incorrectly in practice or exam mode, they are automatically queued here so you can re-attempt them for Resilience skill points.
          </p>
          <Button variant="primary" onClick={() => setFilterMode('all')}>
            Switch to All Questions
          </Button>
        </div>
      )}

      {/* Result Card when submitted */}
      {isSubmitted && attemptScore && (
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '2px solid var(--green)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-6)',
            marginBottom: 'var(--space-6)',
            boxShadow: 'var(--shadow-lift)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
            <h2 style={{ fontSize: 'var(--font-h2-size)', margin: 0 }}>
              Attempt Results
            </h2>
            <Badge variant="verified">
              {attemptScore.scoredCount} of {allQuestions.length} questions scored
            </Badge>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 'var(--space-4)',
              marginBottom: 'var(--space-4)',
            }}
          >
            <div>
              <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Scored Marks</span>
              <div className="tabular-nums" style={{ fontSize: 'var(--font-display-size)', fontWeight: 700, color: 'var(--green)' }}>
                {attemptScore.scoredTotal}
                <span style={{ fontSize: 'var(--font-body-size)', color: 'var(--muted)', fontWeight: 400 }}>
                  {' '}/ {attemptScore.maxScoredMarks}
                </span>
              </div>
            </div>

            <div>
              <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Verified Correct</span>
              <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--correct-text)' }}>
                {attemptScore.correctCount}
              </div>
            </div>

            <div>
              <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Verified Wrong</span>
              <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--wrong-text)' }}>
                {attemptScore.wrongCount}
              </div>
            </div>

            <div>
              <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Unscored Questions</span>
              <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--muted)' }}>
                {attemptScore.unscoredCount}
              </div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
            * Per Polaris Sacred Answer Key rules, unverified questions (source-key, needs-review, none) are segregated and do not award positive marks or apply negative penalties.
          </p>
        </div>
      )}

      {/* Main Practice Workspace: Question Palette + Question Card */}
      {displayedQuestions.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 'var(--space-6)', alignItems: 'start' }}>
          {/* Question Area */}
          {currentQuestion && (
            <div
              style={{
                backgroundColor: 'var(--surface)',
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-6)',
                boxShadow: 'var(--shadow-lift)',
              }}
            >
            {/* Question Top Metadata Bar */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderBottom: '1px solid var(--line)',
                paddingBottom: 'var(--space-3)',
                marginBottom: 'var(--space-5)',
                flexWrap: 'wrap',
                gap: 'var(--space-2)',
              }}
            >
              <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: 'var(--font-h3-size)' }}>
                  Question {currentQuestion.number}
                </span>
                <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                  ({currentQuestion.type.toUpperCase()} · +{currentQuestion.marks.correct} / -{currentQuestion.marks.negative})
                </span>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                <Badge variant={currentQuestion.answer.status}>
                  {currentQuestion.answer.status === 'verified'
                    ? 'Verified Answer Key'
                    : currentQuestion.answer.status === 'source-key'
                    ? 'Source Key (Unverified)'
                    : currentQuestion.answer.status === 'needs-review'
                    ? 'Key Needs Review'
                    : 'No Key (Practice Only)'}
                </Badge>
              </div>
            </div>

            {/* Question Stem */}
            <div style={{ fontSize: 'var(--font-body-size)', lineHeight: 'var(--font-body-line)', marginBottom: 'var(--space-6)' }}>
              <KaTeXView content={currentQuestion.stem} />
            </div>

            {/* Options for MCQ / MSQ */}
            {currentQuestion.type !== 'nat' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginBottom: 'var(--space-6)' }}>
                {currentQuestion.options.map((opt: QuestionOption) => {
                  const isSelected =
                    currentQuestion.type === 'msq'
                      ? ((responses[currentQuestion.id] as string[]) || []).includes(opt.label)
                      : responses[currentQuestion.id] === opt.label;

                  return (
                    <button
                      key={opt.label}
                      onClick={() => handleSelectOption(currentQuestion.id, opt.label)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 'var(--space-3)',
                        padding: 'var(--space-3) var(--space-4)',
                        backgroundColor: isSelected ? 'var(--sage)' : 'var(--paper)',
                        border: `1px solid ${isSelected ? 'var(--green)' : 'var(--line)'}`,
                        borderRadius: 'var(--radius-md)',
                        textAlign: 'left',
                        cursor: 'pointer',
                        minHeight: '44px',
                        width: '100%',
                        fontFamily: 'inherit',
                        color: 'var(--ink)',
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 700,
                          width: '28px',
                          height: '28px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: isSelected ? 'var(--green)' : 'var(--line)',
                          color: isSelected ? 'var(--on-green)' : 'var(--ink)',
                        }}
                      >
                        {opt.label}
                      </span>
                      <KaTeXView content={opt.text || ''} inline />
                    </button>
                  );
                })}
              </div>
            )}

            {/* NAT Input Field */}
            {currentQuestion.type === 'nat' && (
              <div style={{ marginBottom: 'var(--space-6)' }}>
                <label
                  htmlFor="nat-answer"
                  style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-2)' }}
                >
                  Enter numerical value:
                </label>
                <input
                  id="nat-answer"
                  type="number"
                  step="any"
                  value={responses[currentQuestion.id] ?? ''}
                  onChange={(e) => handleNatInput(currentQuestion.id, e.target.value)}
                  placeholder="e.g. 500"
                  style={{ maxWidth: '240px' }}
                />
              </div>
            )}

            {/* Review Notes Warning if applicable */}
            {currentQuestion.reviewNotes && (
              <div
                style={{
                  backgroundColor: 'var(--paper)',
                  border: '1px solid var(--review)',
                  borderRadius: 'var(--radius-md)',
                  padding: 'var(--space-3) var(--space-4)',
                  marginBottom: 'var(--space-4)',
                }}
              >
                <strong style={{ color: 'var(--review-text)', display: 'block', fontSize: 'var(--font-small-size)' }}>
                  Question Review Note:
                </strong>
                <p style={{ margin: 0, fontSize: 'var(--font-small-size)', color: 'var(--ink)' }}>
                  {currentQuestion.reviewNotes}
                </p>
              </div>
            )}

            {/* Practice Mode: Immediate Solution Toggle */}
            {mode === 'practice' && (
              <div style={{ marginBottom: 'var(--space-5)' }}>
                <Button
                  variant="secondary"
                  onClick={() =>
                    setShowSolution({
                      ...showSolution,
                      [currentQuestion.id]: !showSolution[currentQuestion.id],
                    })
                  }
                  style={{ minHeight: '40px' }}
                >
                  {showSolution[currentQuestion.id] ? 'Hide Solution' : 'Show Solution and Working'}
                </Button>

                {showSolution[currentQuestion.id] && (
                  <div
                    style={{
                      marginTop: 'var(--space-4)',
                      padding: 'var(--space-4)',
                      backgroundColor: 'var(--sage)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <div style={{ marginBottom: 'var(--space-2)', display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                      <strong>Answer:</strong>
                      <span>
                        {currentQuestion.answer.status === 'none' || currentQuestion.answer.status === 'needs-review'
                          ? 'Under verification'
                          : String(currentQuestion.answer.value)}
                      </span>
                      <Badge variant={currentQuestion.answer.status}>
                        {currentQuestion.answer.status}
                      </Badge>
                    </div>

                    {currentQuestion.solution && (
                      <div>
                        <strong>Solution:</strong>
                        <div style={{ marginTop: 'var(--space-2)' }}>
                          <KaTeXView content={currentQuestion.solution} />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Question Actions */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '1px solid var(--line)',
                paddingTop: 'var(--space-4)',
              }}
            >
              <Button
                variant="quiet"
                onClick={() => handleToggleMarkReview(currentQuestion.id)}
                style={{ color: markedForReview[currentQuestion.id] ? 'var(--gold-text)' : 'var(--muted)' }}
              >
                {markedForReview[currentQuestion.id] ? '★ Marked for Review' : '☆ Mark for Review'}
              </Button>

              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                <Button
                  variant="secondary"
                  onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
                  disabled={currentIndex === 0}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setCurrentIndex(Math.min(allQuestions.length - 1, currentIndex + 1))}
                  disabled={currentIndex === allQuestions.length - 1}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Right Palette Rail */}
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-5)',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-4)' }}>
            Question Palette
          </h2>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, 1fr)',
              gap: 'var(--space-2)',
              marginBottom: 'var(--space-6)',
            }}
          >
            {displayedQuestions.map((q: Question, idx: number) => {
              const isAnswered = responses[q.id] !== undefined && responses[q.id] !== '';
              const isMarked = markedForReview[q.id];
              const isCurrent = idx === currentIndex;

              let bgColor = 'var(--paper)';
              let textColor = 'var(--ink)';

              if (isCurrent) {
                bgColor = 'var(--green)';
                textColor = 'var(--on-green)';
              } else if (isMarked) {
                bgColor = 'var(--gold)';
                textColor = 'var(--surface)';
              } else if (isAnswered) {
                bgColor = 'var(--sage)';
                textColor = 'var(--green)';
              }

              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentIndex(idx)}
                  className="tabular-nums"
                  style={{
                    height: '40px',
                    width: '100%',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--line)',
                    backgroundColor: bgColor,
                    color: textColor,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'var(--font-small-size)',
                  }}
                  aria-label={`Question ${q.number}`}
                >
                  {q.number}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginBottom: 'var(--space-6)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'var(--sage)', border: '1px solid var(--green)' }} />
              <span>Answered</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'var(--gold)' }} />
              <span>Marked for review</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span style={{ width: '12px', height: '12px', borderRadius: '2px', backgroundColor: 'var(--paper)', border: '1px solid var(--line)' }} />
              <span>Unanswered</span>
            </div>
          </div>

          <Button variant="primary" fullWidth onClick={handleSubmit} style={{ minHeight: '48px' }}>
            Submit and Score
          </Button>
        </div>
      </div>
      )}
    </div>
  );
};
