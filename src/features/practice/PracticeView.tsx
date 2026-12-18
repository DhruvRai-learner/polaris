import React, { useState, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { useInRouterContext, useLocation, useNavigate } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getSharedTopicForGateTopic } from '@/domain/exam-tracks';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { hasResponse, scoreAttempt } from '@/domain/scoring';
import { generateAiPrompt } from '@/domain/ai-prompt';
import { computeYearlyWeightage } from '@/domain/weightage';
import { getQuestionSmartNoteMeta, validateFeynmanNote } from '@/domain/smart-notes';
import { getRevisionSheetsForSubject, getRevisionSheetsForTopic } from '@/domain/revision-sheets';
import { GateCalculator } from './GateCalculator';
import { DiagramModal } from './DiagramModal';
import { OutsidePracticeSection } from './OutsidePracticeSection';
import { TopicLibrary, privatePack } from './TopicLibrary';
import { useExamSession } from '../study-coach/exam-lock';
import { FlaggedQuestionsPanel } from './FlaggedQuestionsPanel';
import { KaTeXView } from '@/ui/KaTeXView';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { ActiveRecall, ActiveRecallGroup } from '@/ui/ActiveRecall';
import { SmartNoteCallout } from '@/ui/SmartNoteCallout';
import { Button } from '@/ui/Button';
import { Badge, NoteTierBadge } from '@/ui/Badge';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import { Tabs } from '@/ui/Tabs';
import type { AttemptMode, AttemptScore, MistakeRootCause, Question, QuestionOption } from '@/domain/types';
import './PracticeView.css';
import { getCloudAccountSnapshot, subscribeCloudState } from '@/data/firestore/cloud-sync';
import { draftCopies, draftKey, draftVersion, listenDrafts, persistDraft } from '@/data/firestore/draft-sync';
import { closeDraft, type PracticeDraft } from '@/domain/practice-draft';
import { DraftConflictReview } from './DraftConflictReview';

// Safe internal navigator component to allow client-side navigation and URL query sync without crashing when rendered outside Router
const InternalNavigator: React.FC<{
  onNavigateRef: React.MutableRefObject<((to: string) => void) | null>;
  onSyncQuery: (search: string, navKey: string) => void;
}> = ({ onNavigateRef, onSyncQuery }) => {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    onNavigateRef.current = navigate;
  }, [navigate, onNavigateRef]);
  useEffect(() => {
    onSyncQuery(location.search, location.key);
  }, [location.key, location.search, onSyncQuery]);
  return null;
};

function formatStopwatch(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function validateNatValue(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return 'Enter a numerical value.';
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return 'Enter a valid finite number.';
  }
  return null;
}

export const PracticeView: React.FC = () => {
  const inRouter = useInRouterContext();
  const navigateRef = useRef<((to: string) => void) | null>(null);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const [enlargedImage, setEnlargedImage] = useState<{ src: string; alt: string } | null>(null);

  const allPapers = contentLoader.getPapers('gate-ece');
  const hasPapers = allPapers.length > 0;
  const compatible = (entry: PracticeDraft) => {
    const paper=allPapers.find(p=>entry.tab!=='year'||p.id===entry.scopeId);
    return !!paper && (paper.contentVersion ?? '1')===entry.version &&
      entry.order.every(id=>allPapers.some(p=>p.questions.some(q=>q.id===id)));
  };
  const syllabus = contentLoader.getSyllabus('gate-ece');
  const allSubjects = syllabus?.subjects ?? [];
  const allTopics = syllabus?.topics ?? [];

  // Practice Tabs: Topic-wise, Subject-wise, Year-wise, Mistakes, Outside Log, Flagged & Retries
  type PracticeTab = 'topic' | 'subject' | 'year' | 'mistakes' | 'log' | 'flags';
  const account = React.useSyncExternalStore(subscribeCloudState,getCloudAccountSnapshot);
  const owner = draftKey(account.uid,storageAdapter.isDemo());
  const draftTick = React.useSyncExternalStore(listenDrafts,draftVersion);
  const copies = React.useMemo(()=>draftCopies(owner),[owner,draftTick]);
  const [initial] = useState(()=>inRouter && window.location.search ? undefined :
    copies.filter(c=>compatible(c.draft)).at(-1)?.draft);
  const [activeTab, setActiveTab] = useState<PracticeTab>(initial?.tab ?? (allPapers.length ? 'year' : 'log'));
  const [saveError,setSaveError] = useState('');
  const [discardConfirm,setDiscardConfirm] = useState(false);
  const [logTopic,setLogTopic] = useState('');
  const [topicRequest,requestTopic] = useState(0);
  const [preferredId,setPreferredId] = useState(initial?.id);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [outsidePracticeCount, setOutsidePracticeCount] = useState<number>(
    () => storageAdapter.getTrackWorkspaceState().practice.length,
  );
  const [unreviewedFlagsCount, setUnreviewedFlagsCount] = useState<number>(
    () => [...storageAdapter.getTrackWorkspaceState().flags.values()].filter((f) => !f.reviewed).length,
  );
  const [flaggedPyqIds, setFlaggedPyqIds] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    for (const f of storageAdapter.getTrackWorkspaceState().flags.values()) {
      if (f.sourceKind === 'question') ids.add(f.sourceId);
    }
    return ids;
  });

  useEffect(() => {
    const syncPracticeCount = () => {
      const ws = storageAdapter.getTrackWorkspaceState();
      setOutsidePracticeCount(ws.practice.length);
      setUnreviewedFlagsCount([...ws.flags.values()].filter((f) => !f.reviewed).length);
      const ids = new Set<string>();
      for (const f of ws.flags.values()) {
        if (f.sourceKind === 'question') ids.add(f.sourceId);
      }
      setFlaggedPyqIds(ids);
    };
    syncPracticeCount();
    return storageAdapter.subscribe(syncPracticeCount);
  }, []);

  // Practice Scope: 'paper' or 'topic' (for backwards compatibility)
  const [scope, setScope] = useState<'paper' | 'topic'>(initial?.tab === 'topic' ? 'topic' : 'paper');
  const [selectedPaperId, setSelectedPaperId] = useState(initial?.tab === 'year' ? initial.scopeId : 'gate-ec-2024');
  const [selectedSubjectId, setSelectedSubjectId] = useState(initial?.tab === 'subject' ? initial.scopeId :
    allTopics.find(t=>t.id===initial?.scopeId)?.subjectId ?? allSubjects[0]?.id ?? 'networks');
  const [selectedTopicId, setSelectedTopicId] = useState(initial?.tab === 'topic' ? initial.scopeId : '');

  // Mode and filter
  const [mode, setMode] = useState<AttemptMode>(initial?.mode ?? 'practice');
  const [filterMode, setFilterMode] = useState<'all' | 'mistakes'>(initial?.tab === 'mistakes' ? 'mistakes' : 'all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [responses, setResponses] = useState<Record<string, string | number | string[]>>({});
  const [natTouched, setNatTouched] = useState<Record<string, boolean>>({});
  const [markedForReview, setMarkedForReview] = useState<Record<string, boolean>>({});
  const [showSolution, setShowSolution] = useState<Record<string, boolean>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const timed = mode==='exam' && activeTab!=='log' && activeTab!=='flags' && !isSubmitted;
  useExamSession(timed && hasPapers);
  const [attemptScore, setAttemptScore] = useState<AttemptScore | null>(null);

  // Mistake root-cause classification state
  const [activeRootCause, setActiveRootCause] = useState<MistakeRootCause | undefined>(undefined);

  // Feynman Gap-Check local drafts & validation
  const [feynmanDrafts, setFeynmanDrafts] = useState<Record<string, string>>({});
  const [feynmanErrors, setFeynmanErrors] = useState<Record<string, string | null>>({});
  const [feynmanSaved, setFeynmanSaved] = useState<Record<string, string>>({});

  // URL query sync guard
  const lastSyncedNavRef = useRef<string | null>(null);
  const handleSyncQuery = React.useCallback((search: string, navKey?: string) => {
    const syncToken = `${navKey ?? ''}|${search}`;
    if (lastSyncedNavRef.current === syncToken) return;
    lastSyncedNavRef.current = syncToken;
    if (!search) return;

    const params = new URLSearchParams(search);
    const tabParam = params.get('tab');
    setLogTopic(params.get('sharedTopic') ?? '');
    const subjectParam = params.get('subjectId');
    const topicParam = params.get('topicId');

    if (!tabParam && !subjectParam && !topicParam) return;

    const matchedTopic = topicParam
      ? allTopics.find((t) => t.id === topicParam || t.id.toLowerCase() === topicParam.toLowerCase())
      : undefined;
    const matchedSubject = subjectParam
      ? allSubjects.find((s) => s.id === subjectParam || s.id.toLowerCase() === subjectParam.toLowerCase())
      : undefined;

    let nextTab: PracticeTab | null = null;
    if (
      tabParam === 'topic' ||
      tabParam === 'subject' ||
      tabParam === 'year' ||
      tabParam === 'mistakes' ||
      tabParam === 'log' ||
      tabParam === 'flags'
    ) {
      nextTab = tabParam;
    } else if (matchedTopic) {
      nextTab = 'topic';
    } else if (matchedSubject) {
      nextTab = 'subject';
    }

    if (!hasPapers) {
      if (matchedTopic) setLogTopic(getSharedTopicForGateTopic(getExamTracksCatalog(),matchedTopic.id) ?? '');
      nextTab=nextTab==='mistakes' || nextTab==='flags' ? 'flags' : 'log';
    }
    if (matchedTopic) {
      setSelectedTopicId(matchedTopic.id);
      setSelectedSubjectId(matchedTopic.subjectId);
    } else if (matchedSubject) {
      setSelectedSubjectId(matchedSubject.id);
      if (nextTab === 'topic') {
        const topics = allTopics.filter((t) => t.subjectId === matchedSubject.id);
        setSelectedTopicId(topics[0]?.id || '');
      } else {
        setSelectedTopicId('');
      }
    } else if (nextTab && nextTab !== 'topic') {
      setSelectedTopicId('');
    }

    if (nextTab) {
      setActiveTab(nextTab);
      if (nextTab === 'topic') {
        setScope('topic');
        setFilterMode('all');
      } else if (nextTab === 'mistakes') {
        setFilterMode('mistakes');
      } else {
        setScope('paper');
        setFilterMode('all');
      }
    }

    setShowSolution({});
    setIsSubmitted(false);
    setAttemptScore(null);
  }, [allSubjects, allTopics, hasPapers]);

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

  const missedQuestions = allImportedQuestions.filter((q) => missedIds.includes(q.id));
  const scopedQuestions = React.useMemo(() => {
    if (activeTab === 'topic' || scope === 'topic') {
      return selectedTopicId ? contentLoader.getQuestionsForTopic(selectedTopicId) : [];
    }
    if (activeTab === 'subject') {
      return allImportedQuestions.filter((q) => q.subjectId === selectedSubjectId);
    }
    return selectedPaper?.questions ?? [];
  }, [activeTab, scope, selectedTopicId, selectedSubjectId, allImportedQuestions, selectedPaper]);
  const groupId = activeTab === 'topic' ? selectedTopicId : activeTab === 'subject' ? selectedSubjectId :
    activeTab === 'mistakes' ? 'mistakes' : selectedPaperId;
  const version = selectedPaper?.contentVersion ?? '1';
  const matches = copies.filter(c => c.draft.tab === activeTab && c.draft.scopeId === groupId &&
    c.draft.mode === mode && c.draft.version === version && compatible(c.draft));
  const currentCopy = matches.find(c=>c.draft.id === preferredId) ?? matches.at(-1);
  const draft = currentCopy?.draft;
  const availableQuestions = filterMode === 'mistakes' ? missedQuestions : scopedQuestions;
  const displayedQuestions = draft ? draft.order.map(id=>allImportedQuestions.find(q=>q.id===id))
    .filter((q):q is Question=>!!q) : availableQuestions;
  const makeDraft = ():PracticeDraft => ({
    id:crypto.randomUUID(), tab:activeTab === 'log' || activeTab === 'flags' ? 'year' : activeTab,
    scopeId:groupId, exam:'gate-ec', version, mode, order:displayedQuestions.map(q=>q.id),
    answers:responses, marks:markedForReview, seconds:questionTimes, index:currentIndex,
    conflicts:{}, started:new Date().toISOString(),status:'open',revision:0,
  });
  const storeDraft = (next:PracticeDraft) => {
    try { persistDraft(owner,next); setSaveError(''); return true; }
    catch { setSaveError('Could not save this draft. Keep this tab open and check device storage.'); return false; }
  };
  const recordEdit = (updates: Partial<PracticeDraft>) => {
    if (isSubmitted || !displayedQuestions.length || activeTab === 'log' || activeTab === 'flags') return;
    const next={...draft ?? makeDraft(),...updates};
    createdHere.current=next.id;
    storeDraft(next);
  };
  const createdHere=useRef<string | null>(null);
  const previousSet = useRef('');
  const signature = [owner,groupId,activeTab,mode,draft?.id,draft?.revision].join('|');
  React.useLayoutEffect(()=>{
    if (previousSet.current === signature) return;
    previousSet.current = signature;
    const localChange=draft && createdHere.current===draft.id;
    createdHere.current=draft?.id ?? null;
    if(localChange && draft.index===currentIndex) {
      setResponses(draft.answers);
      setMarkedForReview(draft.marks);
      return;
    }
    setDiscardConfirm(false);
    if (!draft && isSubmitted) return;
    setResponses(draft?.answers ?? {});
    setMarkedForReview(draft?.marks ?? {});
    setQuestionTimes(draft?.seconds ?? {});
    setCurrentIndex(Math.min(draft?.index ?? 0,Math.max(0,displayedQuestions.length-1)));
    setActiveStartTime(Date.now());
    setCurrentElapsed(0);
    setNatTouched({});
    setShowSolution({});
  },[signature,draft,isSubmitted,displayedQuestions.length]);
  const reopen = (entry: PracticeDraft) => {
    setPreferredId(entry.id);
    setActiveTab(entry.tab);
    setMode(entry.mode);
    setIsSubmitted(false);
    setAttemptScore(null);
    setScope(entry.tab==='topic' ? 'topic' : 'paper');
    setFilterMode(entry.tab==='mistakes' ? 'mistakes' : 'all');
    if (entry.tab==='topic') {
      setSelectedTopicId(entry.scopeId);
      setSelectedSubjectId(allTopics.find(t=>t.id===entry.scopeId)?.subjectId ?? '');
    }
    if (entry.tab==='subject') setSelectedSubjectId(entry.scopeId);
    if (entry.tab==='year') setSelectedPaperId(entry.scopeId);
  };
  const currentQuestion = displayedQuestions[currentIndex];
  const unanswered: number[] = [];
  const marked: number[] = [];
  displayedQuestions.forEach((question, index) => {
    if (!hasResponse(responses[question.id])) {
      unanswered.push(index);
    }
    if (markedForReview[question.id]) {
      marked.push(index);
    }
  });
  const nextUnanswered = unanswered.find((index) => index > currentIndex) ?? unanswered[0];
  const nextMarked = marked.find((index) => index > currentIndex) ?? marked[0];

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
    const seconds = {...questionTimes};
    if (currentQuestion) seconds[currentQuestion.id] = (seconds[currentQuestion.id] ?? 0) + Math.max(0,Math.round((Date.now()-activeStartTime)/1000));
    recordEdit({index:newIndex,seconds});
    setCurrentIndex(newIndex);
  };

  const jumpFromPalette = (index: number | undefined) => {
    if (index === undefined) return;
    flushSync(() => handleNavigateQuestion(index));
    questionHeading.current?.focus();
  };

  const handleSelectOption = (questionId: string, label: string) => {
    if (isSubmitted && mode === 'exam') return;

    if (currentQuestion?.type === 'msq') {
      const current = (responses[questionId] as string[]) || [];
      const updated = current.includes(label)
        ? current.filter((l) => l !== label)
        : [...current, label];
      recordEdit({answers:{...responses,[questionId]:updated}});
      setResponses({ ...responses, [questionId]: updated });
    } else {
      recordEdit({answers:{...responses,[questionId]:label}});
      setResponses({ ...responses, [questionId]: label });
    }
  };

  const handleNatInput = (questionId: string, value: string) => {
    if (isSubmitted && mode === 'exam') return;
    setNatTouched((prev) => ({ ...prev, [questionId]: true }));
    recordEdit({answers:{...responses,[questionId]:value}});
    setResponses({ ...responses, [questionId]: value });
  };

  const handleToggleMarkReview = (questionId: string) => {
    recordEdit({marks:{...markedForReview,[questionId]:!markedForReview[questionId]}});
    setMarkedForReview((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handleClearResponse = (questionId: string) => {
    if (isSubmitted && mode === 'exam') return;
    setNatTouched((prev) => ({ ...prev, [questionId]: false }));
    const cleared = {...responses};
    delete cleared[questionId];
    recordEdit({answers:cleared});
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
    if (activeTab === 'log' || activeTab === 'flags') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('.topic-library,.study-coach-panel')) return;
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey ||
          isCalculatorOpen || enlargedImage !== null) {
        return;
      }

      if (
        typeof document !== 'undefined' &&
        document.querySelector('dialog[open], [aria-modal="true"], .polaris-quick-switch-popover')
      ) {
        return;
      }

      const target = e.target instanceof Element ? e.target : document.activeElement;
      if (target?.closest('input, textarea, select, [role="dialog"], [contenteditable]:not([contenteditable="false"])')) return;
      const key = e.key;
      const currentQ = displayedQuestions[currentIndex];
      if (!currentQ) return;

      if (/^[1-4]$/.test(key)) {
        if (e.repeat) return;
        const optionIdx = parseInt(key, 10) - 1;
        const opt = currentQ.options[optionIdx];
        if (opt) {
          e.preventDefault();
          handleSelectOption(currentQ.id, opt.label);
        }
        return;
      }
      if (target?.closest('a[href], button:not(.practice-option-btn), [role="tab"], [role="button"], summary')) return;
      if (key === 'Enter') {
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
  }, [activeTab, currentIndex, displayedQuestions, responses, markedForReview, isSubmitted, mode, activeStartTime, questionTimes, isCalculatorOpen, enlargedImage]);

  const handleSubmit = () => {
    if (isSubmitted || (draft && Object.keys(draft.conflicts).length)) return;
    const entry = draft ?? makeDraft();
    try {
      storageAdapter.commitPractice(entry.id, () => saveSubmission(entry));
    } catch {
      setSaveError('Could not save your attempt. Your draft is still here. Try again.');
      return;
    }
    storeDraft(closeDraft(entry, 'submitted'));
    setIsSubmitted(true);
  };

  const saveSubmission = (entry:PracticeDraft) => {
    const activeElapsed = Math.max(0, Math.round((Date.now() - activeStartTime) / 1000));
    const finalTimes: Record<string, number> = { ...questionTimes };
    if (currentQuestion) {
      finalTimes[currentQuestion.id] = (finalTimes[currentQuestion.id] || 0) + activeElapsed;
    }
    setQuestionTimes(finalTimes);
    setCurrentElapsed(0);

    const score = scoreAttempt(displayedQuestions, responses);
    setAttemptScore(score);

    const nowIso = new Date().toISOString();

    // Save attempt with exact timestamp-based timeSpentSeconds
    storageAdapter.saveAttempt({
      id: entry.id,
      examId: 'gate-ece',
      paperId: scope === 'paper' ? selectedPaper?.id : undefined,
      topicId: scope === 'topic' ? selectedTopicId : undefined,
      mode,
      contentVersion: selectedPaper?.contentVersion || '1.0.0',
      startedAt: entry.started,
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

    const answeredCount = displayedQuestions.filter((q: Question) =>
      hasResponse(responses[q.id]),
    ).length;
    if (answeredCount > 0) {
      const catalog = getExamTracksCatalog();
      const eligible = score.questionResults.filter(r => r.isVerified && hasResponse(r.userResponse));
      const verifiedCorrectCount = eligible.filter(r=>r.isCorrect).length;
      const sharedTopicId = scope === 'topic' && selectedTopicId
        ? getSharedTopicForGateTopic(catalog,selectedTopicId) : undefined;
      const breakdown=new Map<string,{topic:string;count:number;correct:number;scored:number}>();
      if (!sharedTopicId) {
        const byId=new Map(displayedQuestions.map(q=>[q.id,q]));
        for (const result of score.questionResults) {
          const id=byId.get(result.questionId)?.topicId;
          const topic=id && getSharedTopicForGateTopic(catalog,id);
          if (!topic || !hasResponse(result.userResponse)) continue;
          const row=breakdown.get(topic) ?? {topic,count:0,correct:0,scored:0};
          row.count++;
          if (result.isVerified) {
            row.scored++;
            if (result.isCorrect) row.correct++;
          }
          breakdown.set(topic,row);
        }
      }
      const attemptLabel =
        scope === 'paper' && selectedPaper
          ? selectedPaper.title
          : selectedTopicId
          ? `Topic PYQs · ${selectedTopicId}`
          : 'Built-in GATE EC PYQs';
      storageAdapter.addOutsidePracticeLog({
        exam: 'gate-ec',
        stage: '',
        label: attemptLabel,
        date: getLocalTodayDate(),
        type: 'Attempt',
        count: answeredCount,
        source: 'builtin', scored:eligible.length, submissionId:entry.id,
        isRetry:filterMode==='mistakes',
        ...(eligible.length ? {correct:verifiedCorrectCount} : {}),
        ...(sharedTopicId ? { topic: sharedTopicId } : {}),
        ...(breakdown.size ? {byTopic:[...breakdown.values()]} : {}),
      });
    }

    // Append skill events for verified questions
    for (const res of score.questionResults) {
      if (res.isVerified && hasResponse(res.userResponse)) {
        const q = displayedQuestions.find((item: Question) => item.id === res.questionId);
        storageAdapter.appendEvent({
          id: `ev-q-${res.questionId}-${entry.id}`,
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
              id: `ev-retry-fail-${res.questionId}-${entry.id}`,
              kind: 'mistake_retried',
              at: nowIso,
              payload: { questionId: res.questionId, correct: false },
            });
          }
        } else {
          if (wasMissed) {
            storageAdapter.resolveMistake(res.questionId);
            storageAdapter.appendEvent({
              id: `ev-retry-pass-${res.questionId}-${entry.id}`,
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
    previousSet.current='';
    createdHere.current=null;
    setResponses({});
    setNatTouched({});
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

  const handleSaveFeynman = (question: Question) => {
    const draft = feynmanDrafts[question.id] ?? '';
    const err = validateFeynmanNote(draft);
    setFeynmanErrors((prev) => ({ ...prev, [question.id]: err }));
    if (err) {
      return;
    }
    const trimmed = draft.trim();
    setFeynmanSaved((prev) => ({ ...prev, [question.id]: trimmed }));
    if (question.topicId) {
      storageAdapter.updateProgress(question.topicId, { feynmanNote: trimmed });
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

  const handleOpenRevisionSheet = (sheetId: string) => {
    const target = `/sheets/${encodeURIComponent(sheetId)}`;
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
      setSelectedTopicId('');
    } else if (tabId === 'year') {
      setScope('paper');
      setFilterMode('all');
      setSelectedTopicId('');
    } else if (tabId === 'mistakes') {
      setFilterMode('mistakes');
      setSelectedTopicId('');
    } else if (tabId === 'log' || tabId === 'flags') {
      return;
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

  const currentNatRaw =
    currentQuestion && currentQuestion.type === 'nat'
      ? String(responses[currentQuestion.id] ?? '')
      : '';
  const isCurrentNatTouched = currentQuestion ? Boolean(natTouched[currentQuestion.id]) : false;
  const natError =
    currentQuestion && currentQuestion.type === 'nat' && isCurrentNatTouched
      ? validateNatValue(currentNatRaw)
      : null;

  const canRevealSolutions = mode === 'practice' || isSubmitted;
  const allPracticeTabs = [
    { id: 'topic', label: 'Topic-wise' },
    { id: 'subject', label: 'Subject-wise' },
    { id: 'year', label: 'Year-wise' },
    { id: 'mistakes', label: 'Mistakes', badge: missedQuestions.length },
    { id: 'log', label: 'Outside Log', badge: outsidePracticeCount },
    { id: 'flags', label: 'Flagged & Retries', badge: unreviewedFlagsCount },
  ] as const;
  const practiceTabs = hasPapers ? allPracticeTabs : allPracticeTabs.filter(t=>t.id==='log'||t.id==='flags');

  return (
    <div className="practice-view" data-options-open={optionsOpen}>
      {inRouter && <InternalNavigator onNavigateRef={navigateRef} onSyncQuery={handleSyncQuery} />}

      {/* Header */}
      <div className="practice-header">
        <div>
          <span className="practice-eyebrow">
            {activeTab === 'log'
              ? `Outside Practice Log · ${outsidePracticeCount} ${outsidePracticeCount===1?'Session':'Sessions'}`
              : activeTab === 'flags'
              ? `Flagged & Retries · ${unreviewedFlagsCount} Pending Review`
              : `${scope === 'paper' ? selectedPaper?.title ?? 'Practice' : 'Topic Practice'} · ${displayedQuestions.length} Questions`}
            {activeTab !== 'log' && activeTab !== 'flags' && mode === 'exam' && ' · Exam mode'}
          </span>
          <h1 className="practice-title">{hasPapers ? 'PYQ Practice' : 'Practice'}</h1>
        </div>

        <div className="practice-phone-toolbar">
          <select className="practice-select" aria-label="Practice section" value={activeTab}
            onChange={(event) => {
              handleTabChange(event.target.value as PracticeTab);
              setOptionsOpen(false);
            }}>
            {practiceTabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
          </select>
          <button type="button" className="practice-options-toggle" aria-expanded={optionsOpen}
            aria-controls="practice-header-actions" onClick={() => setOptionsOpen(!optionsOpen)}>
            Practice options <span aria-hidden="true">{optionsOpen ? '−' : '+'}</span>
          </button>
        </div>
        <div className="practice-header-actions" id="practice-header-actions">
          {/* Calculator Button */}
          <Button variant="secondary" onClick={() => setIsCalculatorOpen(true)}>
            Calculator
          </Button>

          {activeTab !== 'log' && activeTab !== 'flags' && (
            <>
              {/* Filter Mode: All vs Mistakes */}
              <div className="practice-segment-group">
                <button
                  type="button"
                  onClick={() => handleTabChange('year')}
                  className={
                    activeTab !== 'mistakes' && filterMode === 'all'
                      ? 'practice-segment-btn practice-segment-btn--active'
                      : 'practice-segment-btn'
                  }
                >
                  All Questions ({selectedPaper?.questions.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => handleTabChange('mistakes')}
                  className={
                    activeTab === 'mistakes' || filterMode === 'mistakes'
                      ? 'practice-segment-btn practice-segment-btn--mistakes-active'
                      : 'practice-segment-btn'
                  }
                >
                  Retry Mistakes ({missedQuestions.length})
                </button>
              </div>

              {/* Practice vs Exam Mode */}
              <div className="practice-segment-group">
                <button
                  type="button"
                  onClick={() => {
                    setMode('practice');
                    handleReset();
                  }}
                  className={
                    mode === 'practice'
                      ? 'practice-segment-btn practice-segment-btn--active'
                      : 'practice-segment-btn'
                  }
                >
                  Practice Mode
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('exam');
                    setShowSolution({});
                    handleReset();
                  }}
                  className={
                    mode === 'exam'
                      ? 'practice-segment-btn practice-segment-btn--active'
                      : 'practice-segment-btn'
                  }
                >
                  Exam Mode
                </button>
              </div>

              {!draft && <Button variant="secondary" onClick={handleReset}>Reset</Button>}
            </>
          )}
        </div>
      </div>

      {saveError && <p role="alert">{saveError}</p>}
      {draft && <div className="draft-status">
        <span role="status">{storageAdapter.isDemo() ? 'Demo draft' : account.uid && !currentCopy?.dirty ? 'Synced to account' : 'Saved on this device'}</span>
        <button type="button" onClick={()=>setDiscardConfirm(true)}>Discard draft</button>
      </div>}
      {copies.filter(c=>c.draft.id!==draft?.id && !(privatePack.length && c.draft.version==='studio-1')).map(({draft:d})=>compatible(d) ?
        <button type="button" className="resume-practice" key={d.id} onClick={()=>reopen(d)}>
          Resume {d.tab} · {d.scopeId} · Question {d.index+1} of {d.order.length}
        </button> :
        <details className="topic-mastery" key={d.id}>
          <summary>Saved practice · {d.scopeId} · version {d.version} unavailable</summary>
          <p>Your answers are saved. Resume when the original questions are available.</p>
          <div className="mastery-actions"><button onClick={()=>{
            if(window.confirm('Discard these saved answers permanently?')) storeDraft(closeDraft(d,'discarded'));
          }}>Discard saved answers</button></div>
        </details>)}
      {discardConfirm && draft && <div className="draft-status" role="alert">
        Discard this set and its answers?
        <button onClick={()=>setDiscardConfirm(false)}>Keep draft</button>
        <button onClick={()=>{if(storeDraft(closeDraft(draft,'discarded')))handleReset();}}>Discard answers</button>
      </div>}
      {draft && Object.keys(draft.conflicts).length>0 && <DraftConflictReview draft={draft} questions={displayedQuestions}
        save={entry=>{storeDraft(entry);setResponses(entry.answers);}}/>}
      {/* 5 First-Class Navigation Tabs */}
      <div className="practice-tabs-wrap">
        <Tabs
          tabs={practiceTabs}
          activeTab={activeTab}
          onChange={(id) => handleTabChange(id as PracticeTab)}
          ariaLabel="Practice mode tabs"
        />
      </div>
      {!timed && <TopicLibrary key={owner} owner={owner} onLog={topic=>{
        setLogTopic(topic);
        requestTopic(n=>n+1);
        handleTabChange('log');
        requestAnimationFrame(()=>document.getElementById('outside-topic')?.focus());
      }}/>}

      {activeTab === 'log' ? (
        <OutsidePracticeSection initialTopic={logTopic} topicRequest={topicRequest} />
      ) : activeTab === 'flags' ? (
        <FlaggedQuestionsPanel />
      ) : (
        <>
      {/* Cascading Practice Scope Bar */}
      <div className="practice-scope-bar">
        <span className="practice-scope-label">Practice Scope:</span>

        <div className="practice-segment-group practice-segment-group--compact">
          <button
            type="button"
            onClick={() => handleTabChange('year')}
            className={
              activeTab === 'year' || scope === 'paper'
                ? 'practice-segment-btn practice-segment-btn--active'
                : 'practice-segment-btn'
            }
          >
            Full Papers
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('topic')}
            className={
              activeTab === 'topic' || scope === 'topic'
                ? 'practice-segment-btn practice-segment-btn--active'
                : 'practice-segment-btn'
            }
          >
            Topic Practice
          </button>
        </div>

        {/* Paper selector when in Year-wise mode */}
        {(activeTab === 'year' || (activeTab !== 'topic' && activeTab !== 'subject' && scope === 'paper')) && (
          <div className="practice-select-field">
            <label htmlFor="paper-select" className="practice-select-label">
              Select Paper:
            </label>
            <select
              id="paper-select"
              className="practice-select"
              value={selectedPaperId}
              onChange={(e) => {
                setSelectedPaperId(e.target.value);
                handleReset();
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
          <div className="practice-select-group">
            <div className="practice-select-field">
              <label htmlFor="subject-select" className="practice-select-label">
                Subject:
              </label>
              <select
                id="subject-select"
                className="practice-select"
                value={selectedSubjectId}
                onChange={(e) => {
                  const newSubId = e.target.value;
                  setSelectedSubjectId(newSubId);
                  const topics = allTopics.filter((t) => t.subjectId === newSubId);
                  setSelectedTopicId(topics[0]?.id || '');
                  handleReset();
                }}
              >
                {allSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} ({getSubjectQuestionCount(sub.id)} Qs)
                  </option>
                ))}
              </select>
            </div>

            <div className="practice-select-field">
              <label htmlFor="topic-select" className="practice-select-label">
                Topic:
              </label>
              <select
                id="topic-select"
                className="practice-select"
                value={selectedTopicId}
                onChange={(e) => {
                  setSelectedTopicId(e.target.value);
                  handleReset();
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
          <div className="practice-select-field">
            <label htmlFor="subject-select" className="practice-select-label">
              Subject:
            </label>
            <select
              id="subject-select"
              className="practice-select"
              value={selectedSubjectId}
              onChange={(e) => {
                setSelectedSubjectId(e.target.value);
                handleReset();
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
      <div className="practice-tip-banner">
        <span>
          CBT Exam Speed Shortcuts: <strong>[1–4]</strong> Select Option · <strong>[Enter]</strong> Save &amp; Next · <strong>[C]</strong> Clear Response · <strong>[M]</strong> Mark for Review · <strong>[P/N]</strong> Prev/Next
        </span>
        {(activeTab === 'mistakes' || filterMode === 'mistakes') && (
          <span className="practice-mistakes-active-note">
            Mistakes Queue Active (Earning Resilience on retried passes)
          </span>
        )}
      </div>

      {/* Year-wise Weightage Breakdown Accordion */}
      <div className="practice-weightage-wrap">
        <button
          type="button"
          className="practice-weightage-toggle"
          onClick={() => setShowWeightage((prev) => !prev)}
        >
          {showWeightage
            ? 'Hide Year-wise Weightage Breakdown'
            : 'View Year-wise Weightage Breakdown (derived from verified papers)'}
        </button>

        {showWeightage && (
          <div className="practice-weightage-panel">
            <h3 className="practice-weightage-title">Year-wise PYQ Weightage</h3>
            <p className="practice-weightage-sub">
              Computed dynamically from verified imported GATE papers without hardcoding.
            </p>

            <table className="practice-weightage-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Paper</th>
                  <th className="tabular-nums">Questions</th>
                  <th className="tabular-nums">Marks</th>
                  <th>Question Types</th>
                  <th>Verified Keys</th>
                </tr>
              </thead>
              <tbody>
                {weightageSummary.rows.map((row) => (
                  <tr key={row.paperId}>
                    <td className="practice-weightage-year tabular-nums">{row.year}</td>
                    <td>{row.paperTitle}</td>
                    <td className="tabular-nums">{row.questionCount}</td>
                    <td className="tabular-nums">{row.totalMarks}</td>
                    <td className="tabular-nums">
                      {row.mcqCount} MCQ / {row.msqCount} MSQ / {row.natCount} NAT
                    </td>
                    <td>
                      <span className="practice-weightage-verified tabular-nums">
                        {row.verifiedCount} of {row.questionCount}
                      </span>
                    </td>
                  </tr>
                ))}
                {weightageSummary.rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="practice-weightage-empty">
                      No imported questions found for this selection.
                    </td>
                  </tr>
                )}
              </tbody>
              {weightageSummary.rows.length > 0 && (
                <tfoot>
                  <tr>
                    <td colSpan={2}>Total</td>
                    <td className="tabular-nums">{weightageSummary.totalQuestions}</td>
                    <td className="tabular-nums">{weightageSummary.totalMarks}</td>
                    <td colSpan={2} className="tabular-nums">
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
            <Button variant="primary" onClick={() => handleTabChange('year')}>
              Switch to All Questions
            </Button>
          }
          className="practice-empty-state"
        />
      )}

      {/* Empty State for Topic or Subject Practice with 0 Questions */}
      {displayedQuestions.length === 0 && filterMode === 'all' && (() => {
        const isTopicScope = activeTab === 'topic' || scope === 'topic';
        const emptyTopicSheets =
          isTopicScope && selectedTopicId
            ? getRevisionSheetsForTopic(selectedTopicId)
            : getRevisionSheetsForSubject(selectedSubjectId);
        const emptyMatchingSheets =
          emptyTopicSheets.length > 0
            ? emptyTopicSheets
            : isTopicScope
            ? getRevisionSheetsForSubject(selectedSubjectId)
            : [];
        const selectedSubjectName =
          allSubjects.find((s) => s.id === selectedSubjectId)?.name ?? 'this subject';

        return (
          <StateBlock
            kind="empty"
            title={
              isTopicScope
                ? 'No Questions Loaded for this Topic'
                : `No Questions Loaded for ${selectedSubjectName}`
            }
            body={
              isTopicScope
                ? 'Currently verified papers do not include imported questions for this specific topic yet. Select another topic or practice full papers.'
                : 'Currently verified papers do not include imported questions for this subject yet. Select another subject or practice full papers.'
            }
            action={
              <div className="practice-empty-actions">
                <Button variant="primary" onClick={() => handleTabChange('year')}>
                  Switch to Full Papers
                </Button>
                {isTopicScope && selectedTopicId && (
                  <Button variant="secondary" onClick={() => handleGoToMission(selectedTopicId)}>
                    Start mission for this topic
                  </Button>
                )}
                {emptyMatchingSheets.map((sheet) => (
                  <Button
                    key={sheet.id}
                    variant="secondary"
                    onClick={() => handleOpenRevisionSheet(sheet.id)}
                  >
                    Open {sheet.title} Sheet
                  </Button>
                ))}
              </div>
            }
            className="practice-empty-state"
          />
        );
      })()}

      {/* Result Card when submitted */}
      {isSubmitted && attemptScore && (
        <div className="practice-result-card">
          <div className="practice-result-header">
            <h2 className="practice-result-title">Attempt Results</h2>
            <Badge variant="verified">
              {attemptScore.scoredCount} of {attemptScore.questionResults.length} questions scored
            </Badge>
          </div>

          <div className="practice-result-metrics">
            <div>
              <span className="practice-metric-label">Scored Marks</span>
              <div className="practice-metric-score tabular-nums">
                {attemptScore.scoredTotal}
                <span className="practice-metric-score-max">
                  {' '}/ {attemptScore.maxScoredMarks}
                </span>
              </div>
            </div>

            <div>
              <span className="practice-metric-label">Verified Correct</span>
              <div className="practice-metric-val practice-metric-val--correct tabular-nums">
                {attemptScore.correctCount}
              </div>
            </div>

            <div>
              <span className="practice-metric-label">Verified Wrong</span>
              <div className="practice-metric-val practice-metric-val--wrong tabular-nums">
                {attemptScore.wrongCount}
              </div>
            </div>

            <div>
              <span className="practice-metric-label">Unscored Questions</span>
              <div className="practice-metric-val practice-metric-val--muted tabular-nums">
                {attemptScore.unscoredCount}
              </div>
            </div>
          </div>

          <p className="practice-result-footnote">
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
            className="practice-stepper"
          >
            <span className="practice-stepper-label">Questions:</span>
            {displayedQuestions.map((q: Question, idx: number) => {
              const isAnswered = hasResponse(responses[q.id]);
              const isMarked = markedForReview[q.id];
              const isCurrent = idx === currentIndex;

              let stateClass = '';
              if (isCurrent) {
                stateClass = 'practice-step-btn--current';
              } else if (isMarked) {
                stateClass = isAnswered
                  ? 'practice-step-btn--marked-answered'
                  : 'practice-step-btn--marked';
              } else if (isAnswered) {
                stateClass = 'practice-step-btn--answered';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => handleNavigateQuestion(idx)}
                  className={
                    stateClass
                      ? `practice-step-btn tabular-nums ${stateClass}`
                      : 'practice-step-btn tabular-nums'
                  }
                  aria-label={`Go to Question ${q.number}`}
                  aria-current={isCurrent ? 'true' : undefined}
                >
                  {q.number}
                </button>
              );
            })}
          </div>

          <div className="practice-workspace-grid">
            {/* Question Area */}
            {currentQuestion && (
              <div className="practice-question-card">
                {/* Question Top Metadata Bar */}
                <div className="practice-question-meta">
                  <div className="practice-question-meta-left">
                    <h2 ref={questionHeading} tabIndex={-1} className="practice-question-num">
                      Question {currentQuestion.number}
                    </h2>
                    <span className="practice-question-marks tabular-nums">
                      ({currentQuestion.type.toUpperCase()} · +{currentQuestion.marks.correct} / -{currentQuestion.marks.negative})
                    </span>

                    {/* Per-Question Live Stopwatch */}
                    <span
                      className="practice-stopwatch tabular-nums"
                      title="Time spent on this question"
                    >
                      Time: {formatStopwatch(
                        isSubmitted
                          ? (questionTimes[currentQuestion.id] || 0)
                          : (questionTimes[currentQuestion.id] || 0) + currentElapsed
                      )}
                    </span>
                  </div>

                  <div className="practice-question-meta-right">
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
                <div className="practice-stem">
                  <KaTeXView content={currentQuestion.stem} />
                  {currentQuestion.image && (
                    <div className="practice-diagram-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          setEnlargedImage({
                            src: currentQuestion.image!,
                            alt: currentQuestion.imageAlt || `Question ${currentQuestion.number} Diagram`,
                          })
                        }
                        className="practice-diagram-btn"
                        aria-label="Enlarge diagram"
                      >
                        <img
                          src={currentQuestion.image}
                          alt={currentQuestion.imageAlt || `Question ${currentQuestion.number} Diagram`}
                          width={640}
                          height={360}
                          className="practice-diagram-img"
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
                    className="practice-root-cause-panel"
                  >
                    <span className="practice-root-cause-label">Mistake Root Cause:</span>
                    <div className="practice-root-cause-chips">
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
                            className={
                              isSelected
                                ? 'practice-root-cause-chip practice-root-cause-chip--selected'
                                : 'practice-root-cause-chip'
                            }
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
                  <div className="practice-options-list">
                    {currentQuestion.options.map((opt: QuestionOption) => {
                      const isSelected =
                        currentQuestion.type === 'msq'
                          ? ((responses[currentQuestion.id] as string[]) || []).includes(opt.label)
                          : responses[currentQuestion.id] === opt.label;

                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => handleSelectOption(currentQuestion.id, opt.label)}
                          aria-pressed={isSelected}
                          className={
                            isSelected
                              ? 'practice-option-btn practice-option-btn--selected'
                              : 'practice-option-btn'
                          }
                        >
                          <span
                            className={
                              isSelected
                                ? 'practice-option-label practice-option-label--selected'
                                : 'practice-option-label'
                            }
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
                  <div className="practice-nat-wrap">
                    <label htmlFor="nat-answer" className="practice-nat-label">
                      Enter numerical value:
                    </label>
                    <input
                      id="nat-answer"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      value={responses[currentQuestion.id] ?? ''}
                      onChange={(e) => handleNatInput(currentQuestion.id, e.target.value)}
                      onBlur={() =>
                        setNatTouched((prev) => ({ ...prev, [currentQuestion.id]: true }))
                      }
                      placeholder="e.g. 500"
                      className="practice-nat-input tabular-nums"
                      {...getFieldValidationProps(natError, 'nat-answer-error')}
                    />
                    <FieldError id="nat-answer-error" error={natError} />
                  </div>
                )}

                {/* Review Notes Warning if applicable */}
                {currentQuestion.reviewNotes && (
                  <div className="practice-review-note">
                    <strong className="practice-review-note-title">Question Review Note:</strong>
                    <p className="practice-review-note-body">{currentQuestion.reviewNotes}</p>
                  </div>
                )}

                {/* Practice or Post-Submit Exam Mode Actions: Solution Toggle, Copy AI Prompt, Topic-to-Mission */}
                {canRevealSolutions && (
                  <div className="practice-mode-actions">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setShowSolution({
                          ...showSolution,
                          [currentQuestion.id]: !showSolution[currentQuestion.id],
                        })
                      }
                    >
                      {showSolution[currentQuestion.id] ? 'Hide Solution' : 'Show Solution and Working'}
                    </Button>

                    {/* Zero-cost Copy AI Prompt button */}
                    <Button variant="secondary" onClick={handleCopyAiPrompt}>
                      {copiedPrompt ? 'Copied prompt!' : 'Copy AI Prompt'}
                    </Button>

                    {/* Topic-to-Mission bridge button */}
                    {currentQuestion.topicId && (
                      <Button
                        variant="secondary"
                        onClick={() => handleGoToMission(currentQuestion.topicId!)}
                      >
                        Start mission for this topic
                      </Button>
                    )}

                    {/* Revision Sheet deep-link(s) — only when canRevealSolutions is true */}
                    {(() => {
                      const topicSheets = currentQuestion.topicId
                        ? getRevisionSheetsForTopic(currentQuestion.topicId)
                        : [];
                      const questionSheets =
                        topicSheets.length > 0
                          ? topicSheets
                          : currentQuestion.subjectId
                          ? getRevisionSheetsForSubject(currentQuestion.subjectId)
                          : [];

                      return questionSheets.map((sheet) => (
                        <Button
                          key={sheet.id}
                          variant="secondary"
                          onClick={() => handleOpenRevisionSheet(sheet.id)}
                        >
                          Open {sheet.title} Sheet
                        </Button>
                      ));
                    })()}
                  </div>
                )}

                {/* Solution & Smart-Notes display in Practice Mode or Post-Submit Exam Mode */}
                {canRevealSolutions && showSolution[currentQuestion.id] && (() => {
                  const topicName = currentQuestion.topicId
                    ? allTopics.find((t) => t.id === currentQuestion.topicId)?.name
                    : undefined;
                  const smartMeta = getQuestionSmartNoteMeta(currentQuestion, topicName);
                  const feynmanId = `feynman-note-${currentQuestion.id}`;
                  const feynmanErrorId = `feynman-error-${currentQuestion.id}`;
                  const feynmanDraft = feynmanDrafts[currentQuestion.id] ?? '';
                  const feynmanErr = feynmanErrors[currentQuestion.id] ?? null;
                  const isFeynmanSaved = Boolean(feynmanSaved[currentQuestion.id]);

                  return (
                    <div key={currentQuestion.id} className="practice-solution-box">
                      <div className="practice-solution-meta">
                        <NoteTierBadge tier={smartMeta.noteTier} />
                      </div>

                      <ActiveRecallGroup showToolbar>
                        <ActiveRecall label="Answer Key">
                          <div className="practice-solution-answer-row">
                            <strong>Answer:</strong>
                            <span className="tabular-nums">
                              {currentQuestion.answer.status === 'none' || currentQuestion.answer.status === 'needs-review'
                                ? 'Under verification'
                                : String(currentQuestion.answer.value)}
                            </span>
                            <Badge variant={currentQuestion.answer.status}>
                              {currentQuestion.answer.status}
                            </Badge>
                          </div>
                        </ActiveRecall>

                        {currentQuestion.solution && (
                          <ActiveRecall label="Solution Working">
                            <div>
                              <strong>Solution:</strong>
                              <div className="practice-solution-body">
                                <MathMarkdown content={currentQuestion.solution} />
                              </div>
                            </div>
                          </ActiveRecall>
                        )}

                        {smartMeta.recallPrompts.map((rp, idx) => (
                          <ActiveRecall key={idx} label={rp.prompt}>
                            <div className="practice-solution-body">
                              <MathMarkdown content={rp.answer} />
                            </div>
                          </ActiveRecall>
                        ))}
                      </ActiveRecallGroup>

                      <div className="practice-solution-callouts">
                        <SmartNoteCallout kind="trap" title="Mistake / Trap Warning">
                          <MathMarkdown content={smartMeta.trapNote} />
                        </SmartNoteCallout>

                        <SmartNoteCallout
                          kind="feynman"
                          title={
                            <label htmlFor={feynmanId} className="practice-feynman-label">
                              Feynman Gap-Check (Plain Intuition)
                            </label>
                          }
                        >
                          <MathMarkdown content={smartMeta.feynmanIntuition} />
                          <div className="practice-feynman-form">
                            <span>Summarize the governing rule and assumptions in your own words:</span>
                            <textarea
                              id={feynmanId}
                              rows={3}
                              value={feynmanDraft}
                              onChange={(e) => {
                                const next = e.target.value;
                                setFeynmanDrafts((prev) => ({ ...prev, [currentQuestion.id]: next }));
                                setFeynmanSaved((prev) => ({ ...prev, [currentQuestion.id]: '' }));
                                if (feynmanErrors[currentQuestion.id]) {
                                  setFeynmanErrors((prev) => ({
                                    ...prev,
                                    [currentQuestion.id]: validateFeynmanNote(next),
                                  }));
                                }
                              }}
                              placeholder="Explain the core rule, units, and boundary conditions in plain words..."
                              className="practice-feynman-textarea"
                              {...getFieldValidationProps(feynmanErr, feynmanErrorId)}
                            />
                            <FieldError id={feynmanErrorId} error={feynmanErr} />
                            <div className="practice-feynman-actions">
                              <Button
                                type="button"
                                variant="secondary"
                                onClick={() => handleSaveFeynman(currentQuestion)}
                              >
                                Save Feynman Check
                              </Button>
                              {isFeynmanSaved && (
                                <span className="practice-feynman-saved">
                                  Saved locally
                                </span>
                              )}
                            </div>
                          </div>
                        </SmartNoteCallout>
                      </div>
                    </div>
                  );
                })()}

                {/* Question Bottom Actions */}
                <div className="practice-bottom-actions">
                  <div className="practice-bottom-left">
                    <Button
                      variant="quiet"
                      onClick={() => handleToggleMarkReview(currentQuestion.id)}
                      className={
                        markedForReview[currentQuestion.id]
                          ? 'practice-bottom-btn-marked'
                          : 'practice-bottom-btn-muted'
                      }
                    >
                      {markedForReview[currentQuestion.id] ? '★ Marked for Review' : '☆ Mark for Review'}
                    </Button>
                    <Button
                      variant="quiet"
                      disabled={flaggedPyqIds.has(currentQuestion.id)}
                      onClick={() => {
                        const catalog = getExamTracksCatalog();
                        const mappedTopic = currentQuestion.topicId
                          ? getSharedTopicForGateTopic(catalog, currentQuestion.topicId) ??
                            currentQuestion.topicId
                          : undefined;
                        storageAdapter.addQuestionFlag({
                          sourceKind: 'question',
                          sourceId: currentQuestion.id,
                          sourceLabel: selectedPaper?.title || `PYQ ${currentQuestion.subjectId}`,
                          exam: 'gate-ec',
                          topic: mappedTopic,
                          questionRef: `Q${currentQuestion.number} (${currentQuestion.id})`,
                        });
                      }}
                      className="practice-bottom-btn-muted"
                    >
                      {flaggedPyqIds.has(currentQuestion.id)
                        ? 'Flagged in Retry Queue'
                        : 'Save to Retry Queue'}
                    </Button>
                    <Button
                      variant="quiet"
                      onClick={() => handleClearResponse(currentQuestion.id)}
                      className="practice-bottom-btn-muted"
                    >
                      Clear Response
                    </Button>
                  </div>

                  <div className="practice-bottom-right">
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
            <div className="practice-palette-card">
              <h2 className="practice-palette-title">Question Palette</h2>

              <div className="practice-palette-grid">
                {displayedQuestions.map((q: Question, idx: number) => {
                  const isAnswered = hasResponse(responses[q.id]);
                  const isMarked = markedForReview[q.id];
                  const isCurrent = idx === currentIndex;

                  let stateClass = '';
                  if (isCurrent) {
                    stateClass = 'practice-palette-btn--current';
                  } else if (isMarked) {
                    stateClass = isAnswered
                      ? 'practice-palette-btn--marked-answered'
                      : 'practice-palette-btn--marked';
                  } else if (isAnswered) {
                    stateClass = 'practice-palette-btn--answered';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => jumpFromPalette(idx)}
                      className={
                        stateClass
                          ? `practice-palette-btn tabular-nums ${stateClass}`
                          : 'practice-palette-btn tabular-nums'
                      }
                      aria-label={`Question ${q.number}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      aria-description={`${isAnswered ? 'Answered' : 'Unanswered'}${isMarked ? ', marked for review' : ''}`}
                    >
                      {q.number}
                    </button>
                  );
                })}
              </div>

              <div className="practice-palette-legend">
                <div className="practice-legend-item">
                  <span className="practice-legend-swatch practice-legend-swatch--answered" />
                  <span>Answered</span>
                  <strong>{displayedQuestions.length - unanswered.length} / {displayedQuestions.length}</strong>
                </div>
                <div className="practice-legend-item">
                  <span className="practice-legend-swatch practice-legend-swatch--marked" />
                  <span>Marked for review</span>
                  <strong>{marked.length}</strong>
                </div>
                <div className="practice-legend-item">
                  <span className="practice-legend-swatch practice-legend-swatch--unanswered" />
                  <span>Unanswered</span>
                  <strong>{unanswered.length}</strong>
                </div>
              </div>

              <div className="practice-review-jumps">
                <Button
                  variant="secondary"
                  disabled={nextUnanswered === undefined || nextUnanswered === currentIndex}
                  onClick={() => jumpFromPalette(nextUnanswered)}
                >
                  Next unanswered
                </Button>
                <Button
                  variant="secondary"
                  disabled={nextMarked === undefined || nextMarked === currentIndex}
                  onClick={() => jumpFromPalette(nextMarked)}
                >
                  Next marked
                </Button>
              </div>

              <Button
                variant="primary"
                fullWidth
                disabled={isSubmitted || Boolean(draft && Object.keys(draft.conflicts).length)}
                onClick={handleSubmit}
                className="practice-submit-btn"
              >
                Submit and Score
              </Button>
            </div>
          </div>
        </>
      )}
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
