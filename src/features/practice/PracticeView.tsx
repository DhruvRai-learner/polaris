import React, { useState, useEffect, useRef } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { scoreAttempt } from '@/domain/scoring';
import { generateAiPrompt } from '@/domain/ai-prompt';
import { computeYearlyWeightage } from '@/domain/weightage';
import { GateCalculator } from './GateCalculator';
import { DiagramModal } from './DiagramModal';
import { KaTeXView } from '@/ui/KaTeXView';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { StateBlock } from '@/ui/StateBlock';
import { Tabs } from '@/ui/Tabs';
import type { AttemptMode, AttemptScore, MistakeRootCause, Question, QuestionOption } from '@/domain/types';

// Safe internal navigator component to allow client-side navigation without crashing when rendered outside Router
const InternalNavigator: React.FC<{ onNavigateRef: React.MutableRefObject<((to: string) => void) | null> }> = ({ onNavigateRef }) => {
  const navigate = useNavigate();
  useEffect(() => {
    onNavigateRef.current = navigate;
  }, [navigate, onNavigateRef]);
  return null;
};

function formatStopwatch(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const PracticeView: React.FC = () => {
  const inRouter = useInRouterContext();
  const navigateRef = useRef<((to: string) => void) | null>(null);
  const [enlargedImage, setEnlargedImage] = useState<{ src: string; alt: string } | null>(null);

  const allPapers = contentLoader.getPapers('gate-ece');
  const syllabus = contentLoader.getSyllabus('gate-ece');
  const allSubjects = syllabus?.subjects ?? [];
  const allTopics = syllabus?.topics ?? [];

  // Practice Tabs: Topic-wise, Subject-wise, Year-wise, Mistakes
  type PracticeTab = 'topic' | 'subject' | 'year' | 'mistakes';
  const [activeTab, setActiveTab] = useState<PracticeTab>('year');

  // Practice Scope: 'paper' or 'topic' (for backwards compatibility)
  const [scope, setScope] = useState<'paper' | 'topic'>('paper');
  const [selectedPaperId, setSelectedPaperId] = useState<string>('gate-ec-2024');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(allSubjects[0]?.id || 'networks');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');

  // Mode and filter
  const [mode, setMode] = useState<AttemptMode>('practice');
  const [filterMode, setFilterMode] = useState<'all' | 'mistakes'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, string | number | string[]>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [showSolution, setShowSolution] = useState<Record<string, boolean>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [attemptScore, setAttemptScore] = useState<AttemptScore | null>(null);

  // Mistake root-cause classification state
  const [activeRootCause, setActiveRootCause] = useState<MistakeRootCause | undefined>(undefined);

  // Per-question timing via timestamps
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>({});
  const [activeStartTime, setActiveStartTime] = useState<number>(() => Date.now());
  const [currentElapsed, setCurrentElapsed] = useState<number>(0);

  // Calculator modal state
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);

  // Copy AI Prompt state
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Weightage breakdown accordion
  const [showWeightage, setShowWeightage] = useState(false);

  // Topics in current subject
  const currentSubjectTopics = allTopics.filter((t) => t.subjectId === selectedSubjectId);

  // All imported questions across papers
  const allImportedQuestions = React.useMemo(() => {
    const map = new Map<string, Question>();
    for (const p of allPapers) {
      for (const q of p.questions) {
        map.set(q.id, q);
      }
    }
    return Array.from(map.values());
  }, [allPapers]);

  // Determine active questions list based on active tab and scope
  const selectedPaper = allPapers.find((p) => p.id === selectedPaperId) ?? allPapers[0];
  const missedIds = storageAdapter.getMissedQuestionIds();

  const allQuestions = React.useMemo(() => {
    if (activeTab === 'mistakes' || filterMode === 'mistakes') {
      return allImportedQuestions.filter((q) => missedIds.includes(q.id));
    }
    if (activeTab === 'topic' || scope === 'topic') {
      return selectedTopicId ? contentLoader.getQuestionsForTopic(selectedTopicId) : [];
    }
    if (activeTab === 'subject') {
      return allImportedQuestions.filter((q) => q.subjectId === selectedSubjectId);
    }
    return selectedPaper?.questions ?? [];
  }, [activeTab, scope, filterMode, selectedTopicId, selectedSubjectId, allImportedQuestions, selectedPaper, missedIds]);

  const displayedQuestions = allQuestions;
  const currentQuestion = displayedQuestions[currentIndex];

  // Tick live stopwatch for active question
  useEffect(() => {
    if (isSubmitted) return;
    const interval = setInterval(() => {
      setCurrentElapsed(Math.max(0, Math.round((Date.now() - activeStartTime) / 1000)));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeStartTime, isSubmitted]);

  // Record elapsed time on question transition
  const recordActiveQuestionTime = () => {
    if (isSubmitted) return;
    const elapsed = Math.max(0, Math.round((Date.now() - activeStartTime) / 1000));
    if (currentQuestion) {
      setQuestionTimes((prev) => ({
        ...prev,
        [currentQuestion.id]: (prev[currentQuestion.id] || 0) + elapsed,
      }));
    }
    setActiveStartTime(Date.now());
    setCurrentElapsed(0);
  };

  const handleNavigateQuestion = (newIndex: number) => {
    if (newIndex === currentIndex) return;
    recordActiveQuestionTime();
    setCurrentIndex(newIndex);
  };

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
    setMarkedForReview((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handleClearResponse = (questionId: string) => {
    if (isSubmitted && mode === 'exam') return;
    setResponses((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const handleSetRootCause = (questionId: string, tag: MistakeRootCause) => {
    storageAdapter.recordMistake(questionId);
    storageAdapter.setMistakeRootCause(questionId, tag);
    setActiveRootCause(tag);
  };

  useEffect(() => {
    if (currentQuestion) {
      setActiveRootCause(storageAdapter.getMistakeRootCause(currentQuestion.id));
    } else {
      setActiveRootCause(undefined);
    }
  }, [currentQuestion?.id]);

  // CBT keyboard shortcuts: 1-4 for options, Enter for Save & Next, C for Clear Response, M for review, N for next, P for previous
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCalculatorOpen) {
        return;
      }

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
      } else if (key === 'Enter') {
        e.preventDefault();
        if (currentIndex < displayedQuestions.length - 1) {
          handleNavigateQuestion(currentIndex + 1);
        }
      } else if (key === 'c' || key === 'C') {
        e.preventDefault();
        handleClearResponse(currentQ.id);
      } else if (key === 'm' || key === 'M') {
        e.preventDefault();
        handleToggleMarkReview(currentQ.id);
      } else if (key === 'n' || key === 'N') {
        e.preventDefault();
        if (currentIndex < displayedQuestions.length - 1) {
          handleNavigateQuestion(currentIndex + 1);
        }
      } else if (key === 'p' || key === 'P') {
        e.preventDefault();
        if (currentIndex > 0) {
          handleNavigateQuestion(currentIndex - 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, displayedQuestions, responses, markedForReview, isSubmitted, mode, activeStartTime, questionTimes, isCalculatorOpen]);

  const handleSubmit = () => {
    const activeElapsed = Math.max(0, Math.round((Date.now() - activeStartTime) / 1000));
    const finalTimes: Record<string, number> = { ...questionTimes };
    if (currentQuestion) {
      finalTimes[currentQuestion.id] = (finalTimes[currentQuestion.id] || 0) + activeElapsed;
    }
    setQuestionTimes(finalTimes);
    setCurrentElapsed(0);

    const score = scoreAttempt(displayedQuestions, responses);
    setAttemptScore(score);
    setIsSubmitted(true);

    const nowIso = new Date().toISOString();

    // Save attempt with exact timestamp-based timeSpentSeconds
    storageAdapter.saveAttempt({
      id: `att-${Date.now()}`,
      examId: 'gate-ece',
      paperId: scope === 'paper' ? selectedPaper?.id : undefined,
      topicId: scope === 'topic' ? selectedTopicId : undefined,
      mode,
      contentVersion: selectedPaper?.contentVersion || '1.0.0',
      startedAt: nowIso,
      submittedAt: nowIso,
      answers: displayedQuestions.map((q: Question) => ({
        questionId: q.id,
        response: responses[q.id] ?? null,
        timeSpentSeconds: finalTimes[q.id] || 0,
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
    setQuestionTimes({});
    setActiveStartTime(Date.now());
    setCurrentElapsed(0);
  };

  const handleCopyAiPrompt = async () => {
    if (!currentQuestion) return;
    const prompt = generateAiPrompt(currentQuestion);
    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(prompt);
        copied = true;
      } catch {
        // Fall through to textarea fallback
      }
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = prompt;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        // Both failed silently
      }
    }
    if (copied) {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    }
  };

  const handleGoToMission = (topicId: string) => {
    const target = `/missions?topicId=${encodeURIComponent(topicId)}`;
    if (navigateRef.current) {
      navigateRef.current(target);
    } else if (typeof window !== 'undefined') {
      window.location.href = target;
    }
  };

  const handleTabChange = (tabId: PracticeTab) => {
    setActiveTab(tabId);
    if (tabId === 'topic') {
      setScope('topic');
      setFilterMode('all');
      if (!selectedTopicId && currentSubjectTopics[0]) {
        setSelectedTopicId(currentSubjectTopics[0].id);
      }
    } else if (tabId === 'subject') {
      setScope('paper');
      setFilterMode('all');
    } else if (tabId === 'year') {
      setScope('paper');
      setFilterMode('all');
    } else if (tabId === 'mistakes') {
      setFilterMode('mistakes');
    }
    handleReset();
  };

  // Helper counts for cascading selector
  const getSubjectQuestionCount = (subId: string) =>
    allImportedQuestions.filter((q) => q.subjectId === subId).length;
  const getTopicQuestionCount = (topId: string) =>
    allImportedQuestions.filter((q) => q.topicId === topId).length;

  // Derive weightage summary dynamically from verified imported papers
  const weightageSummary = computeYearlyWeightage(
    allPapers,
    scope === 'topic' && selectedTopicId
      ? { topicId: selectedTopicId }
      : scope === 'topic'
      ? { subjectId: selectedSubjectId }
      : undefined
  );

  return (
    <div className="practice-view">
      {inRouter && <InternalNavigator onNavigateRef={navigateRef} />}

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
            {scope === 'paper' ? selectedPaper?.title : 'Topic Practice'} · {allQuestions.length} Questions
          </span>
          <h1 style={{ fontSize: 'var(--font-h1-size)', margin: 'var(--space-1) 0' }}>
            PYQ Practice
          </h1>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Calculator Button */}
          <Button variant="secondary" onClick={() => setIsCalculatorOpen(true)}>
            Calculator
          </Button>

          {/* Filter Mode: All vs Mistakes */}
          <div style={{ display: 'flex', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <button
              onClick={() => handleTabChange('year')}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-4)',
                backgroundColor: activeTab !== 'mistakes' && filterMode === 'all' ? 'var(--sage)' : 'var(--surface)',
                color: activeTab !== 'mistakes' && filterMode === 'all' ? 'var(--green)' : 'var(--muted)',
                fontWeight: activeTab !== 'mistakes' && filterMode === 'all' ? 600 : 400,
                border: 'none',
              }}
            >
              All Questions ({allQuestions.length})
            </button>
            <button
              onClick={() => handleTabChange('mistakes')}
              style={{
                minHeight: '44px',
                padding: '0 var(--space-4)',
                backgroundColor: activeTab === 'mistakes' || filterMode === 'mistakes' ? 'var(--sage)' : 'var(--surface)',
                color: activeTab === 'mistakes' || filterMode === 'mistakes' ? 'var(--wrong-text)' : 'var(--muted)',
                fontWeight: activeTab === 'mistakes' || filterMode === 'mistakes' ? 600 : 400,
                border: 'none',
              }}
            >
              Retry Mistakes ({missedIds.length})
            </button>
          </div>

          {/* Practice vs Exam Mode */}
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

      {/* 4 First-Class Navigation Tabs */}
      <div style={{ marginBottom: 'var(--space-4)' }}>
        <Tabs
          tabs={[
            { id: 'topic', label: 'Topic-wise' },
            { id: 'subject', label: 'Subject-wise' },
            { id: 'year', label: 'Year-wise' },
            { id: 'mistakes', label: 'Mistakes', badge: missedIds.length },
          ]}
          activeTab={activeTab}
          onChange={(id) => handleTabChange(id as PracticeTab)}
          ariaLabel="Practice mode tabs"
        />
      </div>

      {/* Cascading Practice Scope Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-md)',
          padding: 'var(--space-3) var(--space-4)',
          marginBottom: 'var(--space-4)',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', fontWeight: 600 }}>
          Practice Scope:
        </span>

        <div style={{ display: 'flex', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
          <button
            onClick={() => handleTabChange('year')}
            style={{
              padding: '6px 14px',
              backgroundColor: activeTab === 'year' || scope === 'paper' ? 'var(--sage)' : 'var(--surface)',
              color: activeTab === 'year' || scope === 'paper' ? 'var(--green)' : 'var(--ink)',
              fontWeight: activeTab === 'year' || scope === 'paper' ? 600 : 400,
              border: 'none',
              fontSize: 'var(--font-small-size)',
            }}
          >
            Full Papers
          </button>
          <button
            onClick={() => handleTabChange('topic')}
            style={{
              padding: '6px 14px',
              backgroundColor: activeTab === 'topic' || scope === 'topic' ? 'var(--sage)' : 'var(--surface)',
              color: activeTab === 'topic' || scope === 'topic' ? 'var(--green)' : 'var(--ink)',
              fontWeight: activeTab === 'topic' || scope === 'topic' ? 600 : 400,
              border: 'none',
              fontSize: 'var(--font-small-size)',
            }}
          >
            Topic Practice
          </button>
        </div>

        {/* Paper selector when in Year-wise mode */}
        {(activeTab === 'year' || (activeTab !== 'topic' && activeTab !== 'subject' && scope === 'paper')) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label htmlFor="paper-select" style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
              Select Paper:
            </label>
            <select
              id="paper-select"
              value={selectedPaperId}
              onChange={(e) => {
                setSelectedPaperId(e.target.value);
                handleReset();
              }}
              style={{
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--line)',
                backgroundColor: 'var(--surface)',
                color: 'var(--ink)',
                fontSize: 'var(--font-small-size)',
              }}
            >
              {allPapers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.questionCount} Questions)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Cascading Subject and Topic selector when in Topic-wise mode */}
        {(activeTab === 'topic' || scope === 'topic') && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <label htmlFor="subject-select" style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                Subject:
              </label>
              <select
                id="subject-select"
                value={selectedSubjectId}
                onChange={(e) => {
                  const newSubId = e.target.value;
                  setSelectedSubjectId(newSubId);
                  const topics = allTopics.filter((t) => t.subjectId === newSubId);
                  setSelectedTopicId(topics[0]?.id || '');
                  handleReset();
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: 'var(--font-small-size)',
                }}
              >
                {allSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} ({getSubjectQuestionCount(sub.id)} Qs)
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <label htmlFor="topic-select" style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                Topic:
              </label>
              <select
                id="topic-select"
                value={selectedTopicId}
                onChange={(e) => {
                  setSelectedTopicId(e.target.value);
                  handleReset();
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--line)',
                  backgroundColor: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: 'var(--font-small-size)',
                }}
              >
                {currentSubjectTopics.map((top) => (
                  <option key={top.id} value={top.id}>
                    {top.name} ({getTopicQuestionCount(top.id)} Qs)
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Subject-only selector when in Subject-wise mode */}
        {activeTab === 'subject' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label htmlFor="subject-select" style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
              Subject:
            </label>
            <select
              id="subject-select"
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                handleReset();
              }}
              style={{
                padding: '6px 12px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--line)',
                backgroundColor: 'var(--surface)',
                color: 'var(--ink)',
                fontSize: 'var(--font-small-size)',
              }}
            >
              {allSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} ({getSubjectQuestionCount(sub.id)} Qs)
                </option>
              ))}
            </select>
          </div>
        )}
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
          marginBottom: 'var(--space-4)',
          fontSize: 'var(--font-label-size)',
          color: 'var(--muted)',
          flexWrap: 'wrap',
          gap: 'var(--space-2)',
        }}
      >
        <span>
          CBT Exam Speed Shortcuts: <strong>[1–4]</strong> Select Option · <strong>[Enter]</strong> Save &amp; Next · <strong>[C]</strong> Clear Response · <strong>[M]</strong> Mark for Review · <strong>[P/N]</strong> Prev/Next
        </span>
        {(activeTab === 'mistakes' || filterMode === 'mistakes') && (
          <span style={{ color: 'var(--wrong-text)', fontWeight: 600 }}>
            Mistakes Queue Active (Earning Resilience on retried passes)
          </span>
        )}
      </div>

      {/* Year-wise Weightage Breakdown Accordion */}
      <div style={{ marginBottom: 'var(--space-4)' }}>
        <button
          onClick={() => setShowWeightage((prev) => !prev)}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--green)',
            fontSize: 'var(--font-small-size)',
            fontWeight: 600,
            cursor: 'pointer',
            padding: 0,
            textDecoration: 'underline',
            textUnderlineOffset: '3px',
          }}
        >
          {showWeightage ? 'Hide Year-wise Weightage Breakdown' : 'View Year-wise Weightage Breakdown (derived from verified papers)'}
        </button>

        {showWeightage && (
          <div
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-4)',
              marginTop: 'var(--space-2)',
              overflowX: 'auto',
            }}
          >
            <h3 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-1)' }}>
              Year-wise PYQ Weightage
            </h3>
            <p style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', marginBottom: 'var(--space-3)' }}>
              Computed dynamically from verified imported GATE papers without hardcoding.
            </p>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-small-size)' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--line)', textAlign: 'left' }}>
                  <th style={{ padding: 'var(--space-2)' }}>Year</th>
                  <th style={{ padding: 'var(--space-2)' }}>Paper</th>
                  <th style={{ padding: 'var(--space-2)' }} className="tabular-nums">Questions</th>
                  <th style={{ padding: 'var(--space-2)' }} className="tabular-nums">Marks</th>
                  <th style={{ padding: 'var(--space-2)' }}>Question Types</th>
                  <th style={{ padding: 'var(--space-2)' }}>Verified Keys</th>
                </tr>
              </thead>
              <tbody>
                {weightageSummary.rows.map((row) => (
                  <tr key={row.paperId} style={{ borderBottom: '1px solid var(--line)' }}>
                    <td style={{ padding: 'var(--space-2)', fontWeight: 600 }}>{row.year}</td>
                    <td style={{ padding: 'var(--space-2)' }}>{row.paperTitle}</td>
                    <td style={{ padding: 'var(--space-2)' }} className="tabular-nums">{row.questionCount}</td>
                    <td style={{ padding: 'var(--space-2)' }} className="tabular-nums">{row.totalMarks}</td>
                    <td style={{ padding: 'var(--space-2)' }} className="tabular-nums">
                      {row.mcqCount} MCQ / {row.msqCount} MSQ / {row.natCount} NAT
                    </td>
                    <td style={{ padding: 'var(--space-2)' }}>
                      <span style={{ color: 'var(--correct-text)', fontWeight: 600 }}>
                        {row.verifiedCount} of {row.questionCount}
                      </span>
                    </td>
                  </tr>
                ))}
                {weightageSummary.rows.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ padding: 'var(--space-4)', textAlign: 'center', color: 'var(--muted)' }}>
                      No imported questions found for this selection.
                    </td>
                  </tr>
                )}
              </tbody>
              {weightageSummary.rows.length > 0 && (
                <tfoot>
                  <tr style={{ borderTop: '2px solid var(--line)', fontWeight: 700 }}>
                    <td style={{ padding: 'var(--space-2)' }} colSpan={2}>Total</td>
                    <td style={{ padding: 'var(--space-2)' }} className="tabular-nums">{weightageSummary.totalQuestions}</td>
                    <td style={{ padding: 'var(--space-2)' }} className="tabular-nums">{weightageSummary.totalMarks}</td>
                    <td style={{ padding: 'var(--space-2)' }} colSpan={2}>
                      {weightageSummary.totalVerified} verified questions
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* Empty State for Mistakes Queue */}
      {displayedQuestions.length === 0 && filterMode === 'mistakes' && (
        <StateBlock
          kind="empty"
          title="No Missed Questions in Queue"
          body="Great job! When you answer verified questions incorrectly in practice or exam mode, they are automatically queued here so you can re-attempt them for Resilience skill points."
          action={
            <Button variant="primary" onClick={() => setFilterMode('all')}>
              Switch to All Questions
            </Button>
          }
          className="practice-empty-state"
        />
      )}

      {/* Empty State for Topic Practice with 0 Questions */}
      {displayedQuestions.length === 0 && filterMode === 'all' && (
        <StateBlock
          kind="empty"
          title="No Questions Loaded for this Topic"
          body="Currently verified papers do not include imported questions for this specific topic yet. Select another topic or practice full papers."
          action={
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <Button variant="primary" onClick={() => setScope('paper')}>
                Switch to Full Papers
              </Button>
              {selectedTopicId && (
                <Button variant="secondary" onClick={() => handleGoToMission(selectedTopicId)}>
                  Start mission for this topic
                </Button>
              )}
            </div>
          }
          className="practice-empty-state"
        />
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

      {/* Main Practice Workspace: Stepper + Question Card + Palette */}
      {displayedQuestions.length > 0 && (
        <>
          {/* Horizontal Question Stepper */}
          <div
            role="navigation"
            aria-label="Question Stepper"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              overflowX: 'auto',
              paddingBottom: 'var(--space-3)',
              marginBottom: 'var(--space-4)',
            }}
          >
            <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', fontWeight: 600, whiteSpace: 'nowrap', marginRight: 'var(--space-1)' }}>
              Questions:
            </span>
            {displayedQuestions.map((q: Question, idx: number) => {
              const isAnswered = responses[q.id] !== undefined && responses[q.id] !== '';
              const isMarked = markedForReview[q.id];
              const isCurrent = idx === currentIndex;

              let bgColor = 'var(--surface)';
              let textColor = 'var(--ink)';
              let border = '1px solid var(--line)';

              if (isCurrent) {
                bgColor = 'var(--green)';
                textColor = 'var(--on-green)';
                border = '1px solid var(--green)';
              } else if (isMarked) {
                bgColor = 'var(--gold)';
                textColor = 'var(--surface)';
                border = '1px solid var(--gold)';
              } else if (isAnswered) {
                bgColor = 'var(--sage)';
                textColor = 'var(--green)';
                border = '1px solid var(--green)';
              }

              return (
                <button
                  key={q.id}
                  onClick={() => handleNavigateQuestion(idx)}
                  className="tabular-nums"
                  style={{
                    minWidth: '44px',
                    height: '44px',
                    padding: '0 var(--space-2)',
                    borderRadius: 'var(--radius-sm)',
                    border,
                    backgroundColor: bgColor,
                    color: textColor,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'var(--font-small-size)',
                    flexShrink: 0,
                  }}
                  aria-label={`Go to Question ${q.number}`}
                  aria-current={isCurrent ? 'true' : undefined}
                >
                  {q.number}
                </button>
              );
            })}
          </div>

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
                  <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, fontSize: 'var(--font-h3-size)' }}>
                      Question {currentQuestion.number}
                    </span>
                    <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                      ({currentQuestion.type.toUpperCase()} · +{currentQuestion.marks.correct} / -{currentQuestion.marks.negative})
                    </span>

                    {/* Per-Question Live Stopwatch */}
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: 'var(--font-label-size)',
                        color: 'var(--ink)',
                        backgroundColor: 'var(--paper)',
                        padding: '2px 8px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--line)',
                        fontWeight: 600,
                      }}
                      title="Time spent on this question"
                    >
                      Time: {formatStopwatch(
                        isSubmitted
                          ? (questionTimes[currentQuestion.id] || 0)
                          : (questionTimes[currentQuestion.id] || 0) + currentElapsed
                      )}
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
                  {currentQuestion.image && (
                    <div style={{ marginTop: 'var(--space-4)' }}>
                      <button
                        type="button"
                        onClick={() =>
                          setEnlargedImage({
                            src: currentQuestion.image!,
                            alt: currentQuestion.imageAlt || `Question ${currentQuestion.number} Diagram`,
                          })
                        }
                        style={{ cursor: 'pointer', padding: 0, border: 'none', background: 'none' }}
                        aria-label="Enlarge diagram"
                      >
                        <img
                          src={currentQuestion.image}
                          alt={currentQuestion.imageAlt || `Question ${currentQuestion.number} Diagram`}
                          width={640}
                          height={360}
                          style={{
                            maxWidth: '100%',
                            height: 'auto',
                            aspectRatio: '16 / 9',
                            objectFit: 'contain',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--line)',
                          }}
                        />
                      </button>
                    </div>
                  )}
                </div>

                {/* 1-Click Mistake Root-Cause Classification */}
                {(activeTab === 'mistakes' ||
                  filterMode === 'mistakes' ||
                  missedIds.includes(currentQuestion.id) ||
                  isSubmitted) && (
                  <div
                    data-testid="mistake-root-cause-panel"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 'var(--space-3)',
                      backgroundColor: 'var(--paper)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-3) var(--space-4)',
                      marginBottom: 'var(--space-5)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 'var(--font-small-size)', fontWeight: 600, color: 'var(--muted)' }}>
                      Mistake Root Cause:
                    </span>
                    <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                      {[
                        { id: 'conceptual_gap' as const, label: 'Conceptual Gap' },
                        { id: 'calculation_slip' as const, label: 'Calculation Slip' },
                        { id: 'misread_trap' as const, label: 'Misread / Trap' },
                      ].map((rc) => {
                        const isSelected = activeRootCause === rc.id;
                        return (
                          <button
                            key={rc.id}
                            type="button"
                            data-testid={`root-cause-${rc.id}`}
                            aria-pressed={isSelected}
                            onClick={() => handleSetRootCause(currentQuestion.id, rc.id)}
                            style={{
                              padding: '6px 14px',
                              borderRadius: 'var(--radius-full)',
                              border: `1.5px solid ${isSelected ? 'var(--green)' : 'var(--line)'}`,
                              backgroundColor: isSelected ? 'var(--sage)' : 'var(--surface)',
                              color: isSelected ? 'var(--green)' : 'var(--ink)',
                              fontWeight: isSelected ? 600 : 400,
                              fontSize: 'var(--font-small-size)',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {rc.label} {isSelected && '✓'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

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
                      style={{
                        display: 'block',
                        fontSize: 'var(--font-small-size)',
                        fontWeight: 500,
                        marginBottom: 'var(--space-2)',
                      }}
                    >
                      Enter numerical value:
                    </label>
                    <input
                      id="nat-answer"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={responses[currentQuestion.id] ?? ''}
                      onChange={(e) => handleNatInput(currentQuestion.id, e.target.value)}
                      placeholder="e.g. 500"
                      className="tabular-nums"
                      style={{
                        maxWidth: '280px',
                        minHeight: '44px',
                        fontSize: 'var(--font-body-size)',
                        padding: 'var(--space-2) var(--space-3)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--line)',
                        backgroundColor: 'var(--surface)',
                        color: 'var(--ink)',
                      }}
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

                {/* Practice Mode Actions: Solution Toggle, Copy AI Prompt, Topic-to-Mission */}
                {mode === 'practice' && (
                  <div
                    style={{
                      display: 'flex',
                      gap: 'var(--space-3)',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      marginBottom: 'var(--space-5)',
                    }}
                  >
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

                    {/* Zero-cost Copy AI Prompt button */}
                    <Button
                      variant="secondary"
                      onClick={handleCopyAiPrompt}
                      style={{ minHeight: '40px' }}
                    >
                      {copiedPrompt ? 'Copied prompt!' : 'Copy AI Prompt'}
                    </Button>

                    {/* Topic-to-Mission bridge button */}
                    {currentQuestion.topicId && (
                      <Button
                        variant="secondary"
                        onClick={() => handleGoToMission(currentQuestion.topicId!)}
                        style={{ minHeight: '40px' }}
                      >
                        Start mission for this topic
                      </Button>
                    )}
                  </div>
                )}

                {/* Solution display in practice mode */}
                {mode === 'practice' && showSolution[currentQuestion.id] && (
                  <div
                    style={{
                      marginBottom: 'var(--space-5)',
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

                {/* Question Bottom Actions */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px solid var(--line)',
                    paddingTop: 'var(--space-4)',
                  }}
                >
                  <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                    <Button
                      variant="quiet"
                      onClick={() => handleToggleMarkReview(currentQuestion.id)}
                      style={{ color: markedForReview[currentQuestion.id] ? 'var(--gold-text)' : 'var(--muted)' }}
                    >
                      {markedForReview[currentQuestion.id] ? '★ Marked for Review' : '☆ Mark for Review'}
                    </Button>
                    <Button
                      variant="quiet"
                      onClick={() => handleClearResponse(currentQuestion.id)}
                      style={{ color: 'var(--muted)' }}
                    >
                      Clear Response
                    </Button>
                  </div>

                  <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                    <Button
                      variant="secondary"
                      onClick={() => handleNavigateQuestion(Math.max(0, currentIndex - 1))}
                      disabled={currentIndex === 0}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => handleNavigateQuestion(Math.min(displayedQuestions.length - 1, currentIndex + 1))}
                      disabled={currentIndex === displayedQuestions.length - 1}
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
                      onClick={() => handleNavigateQuestion(idx)}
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
        </>
      )}

      {/* GATE Scientific Calculator Modal */}
      <GateCalculator
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
      />

      {/* Enlarged Diagram Modal */}
      <DiagramModal
        image={enlargedImage}
        onClose={() => setEnlargedImage(null)}
      />
    </div>
  );
};
