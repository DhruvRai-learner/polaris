import { FocusChime } from './FocusChime';
import React, { useState, useEffect, useRef } from 'react';
import {SessionSummary, type SessionResult} from './SessionSummary';
import {getSharedTopicForGateTopic} from '@/domain/exam-tracks';
import {getExamTracksCatalog} from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { contentLoader } from '@/data/content/loader';
import {
  evaluateRunOutcome,
  evaluateRunCredit,
  getRemainingSeconds,
  isNearDeadline,
} from '@/domain/timer';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { MissionChecklist } from './MissionChecklist';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { Dialog } from '@/ui/Dialog';
import { StateBlock } from '@/ui/StateBlock';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { getMissionSmartNoteMeta } from '@/domain/smart-notes';
import type { MotivationItem, Run, SharedStudyState } from '@/domain/types';
import './FocusView.css';

function validateTaskMinutes(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Target time limit is required (5 to 240 minutes).';
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 5 || parsed > 240) {
    return 'Enter a whole number between 5 and 240 minutes.';
  }
  return null;
}

function validateTestScore(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 'Enter a test score between 0 and 100.';
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
    return 'Test score must be a number between 0 and 100.';
  }
  return null;
}

export const FocusView: React.FC = () => {
  const [summary,setSummary]=useState<SessionResult|null>(null);
  const markManually=(id:string)=>{
    const topic=getSharedTopicForGateTopic(getExamTracksCatalog(),id);
    if(topic) storageAdapter.decideMastery('gate-ec',topic,'manual');
    else storageAdapter.updateProgress(id,{status:'mastered'});
  };
  const [activeRun, setActiveRun] = useState<Run | null>(null);
  const [now, setNow] = useState<Date>(new Date());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<number, boolean>>({});
  const [testScorePercent, setTestScorePercent] = useState<number>(75);
  const [testScoreInput, setTestScoreInput] = useState<string>('75');
  const [testScoreError, setTestScoreError] = useState<string | null>(null);
  const [motivationLine, setMotivationLine] = useState<MotivationItem | null>(null);
  const [freeTaskLabel, setFreeTaskLabel] = useState('');
  const [freeTaskMinutes, setFreeTaskMinutes] = useState(25);
  const [freeTaskMinutesInput, setFreeTaskMinutesInput] = useState('25');
  const [taskMinutesError, setTaskMinutesError] = useState<string | null>(null);
  const [abandonConfirm, setAbandonConfirm] = useState(false);
  const [masteredOfferTopicId, setMasteredOfferTopicId] = useState<string | null>(null);
  const [isResumedNotice, setIsResumedNotice] = useState(false);
  const [isReflectionOpen, setIsReflectionOpen] = useState(false);
  const [planningRemaining, setPlanningRemaining] = useState(false);
  const [reflectionNote, setReflectionNote] = useState('');
  const [loggedMinutesInput, setLoggedMinutesInput] = useState<string>('25');
  const [loggedMinutesError, setLoggedMinutesError] = useState<string | null>(null);
  const [sharedTopicProgress, setSharedTopicProgress] = useState<SharedStudyState | ''>('Studying');
  const syncedRunIdRef = useRef<string | null>(null);

  const reloadRun = (currentDate = new Date()): Run | null => {
    try {
      setLoadError(null);
      const run = storageAdapter.getActiveRun(currentDate);
      setActiveRun(run);
      setChecklist(run?.studyChecklist ?? {});
      if (run && syncedRunIdRef.current !== run.id) {
        syncedRunIdRef.current = run.id;
        setPlanningRemaining(false);
        setLoggedMinutesInput(String(run.limitMinutes));
        setLoggedMinutesError(null);
        const existingStudyState = run.sharedTopicId
          ? storageAdapter.getTrackWorkspaceState().studyStates.get(run.sharedTopicId) : undefined;
        setSharedTopicProgress(run.sharedTopicId && existingStudyState !== 'Studied' ? 'Studying' : '');
      } else if (!run) {
        syncedRunIdRef.current = null;
      }
      return run;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to load active focus session.';
      setLoadError(message || 'Unable to load active focus session.');
      return null;
    }
  };

  useEffect(() => {
    try {
      const initialRun = reloadRun();
      if (initialRun && !initialRun.finishedAt) {
        const elapsed = Date.now() - new Date(initialRun.startedAt).getTime();
        if (elapsed > 2000) {
          setIsResumedNotice(true);
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to load active focus session.';
      setLoadError(message || 'Unable to load active focus session.');
    }
    return storageAdapter.subscribe(() => reloadRun());
  }, []);

  // Timer tick effect: updates every second, auto-abandons runs >24h stale
  useEffect(() => {
    const interval = setInterval(() => {
      const current = new Date();
      setNow(current);
      if (activeRun) {
        const deadlineMs = new Date(activeRun.continuation?.deadlineAt ?? activeRun.deadlineAt).getTime();
        const hasSavedSteps = activeRun.kind === 'mission' && Object.values(activeRun.studyChecklist ?? {}).some(Boolean);
        if (!hasSavedSteps && current.getTime() - deadlineMs > 24 * 60 * 60 * 1000) {
          reloadRun(current);
        }
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [activeRun]);

  // Resync timer and run state immediately when returning to tab or window focus
  useEffect(() => {
    const handleSync = () => {
      const current = new Date();
      setNow(current);
      reloadRun(current);
    };

    const handleVisibility = () => {
      if (!document.hidden) {
        handleSync();
      }
    };

    window.addEventListener('focus', handleSync);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleSync);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Page visibility tracker (awayMs) using updateRun to avoid prematurely terminating the active run
  useEffect(() => {
    if (!activeRun) return;

    let hiddenAt: number | null = null;
    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (hiddenAt !== null) {
        const away = Date.now() - hiddenAt;
        const currentAway = activeRun.awayMs || 0;
        storageAdapter.updateRun(activeRun.id, { awayMs: currentAway + away });
        hiddenAt = null;
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [activeRun]);

  // Load motivation line if deadline passed
  useEffect(() => {
    if (activeRun?.kind === 'free') {
      const remainingSecs = getRemainingSeconds(activeRun.deadlineAt, now);
      if (remainingSecs <= 0 && !motivationLine) {
        setMotivationLine(contentLoader.getRandomMotivationLine());
      }
    }
  }, [activeRun, now, motivationLine]);

  const handleTaskMinutesChange = (raw: string) => {
    setFreeTaskMinutesInput(raw);
    const err = validateTaskMinutes(raw);
    setTaskMinutesError(err);
    if (!err) {
      setFreeTaskMinutes(Number(raw.trim()));
    }
  };

  const handlePresetMinutes = (minutes: number) => {
    setFreeTaskMinutes(minutes);
    setFreeTaskMinutesInput(String(minutes));
    setTaskMinutesError(null);
  };

  // Start a free task
  const handleStartFreeTask = () => {
    const err = validateTaskMinutes(freeTaskMinutesInput);
    setTaskMinutesError(err);
    if (err) {
      return;
    }

    const minutes = Number(freeTaskMinutesInput.trim());
    const label = freeTaskLabel.trim() || 'Free study task';
    const startTime = new Date();
    const deadline = new Date(startTime.getTime() + minutes * 60_000);
    const runId = `run-${Date.now()}`;

    storageAdapter.startRun({
      id: runId,
      kind: 'free',
      taskLabel: label,
      startedAt: startTime.toISOString(),
      deadlineAt: deadline.toISOString(),
      limitMinutes: minutes,
      awayMs: 0,
    });

    storageAdapter.appendEvent({
      id: `ev-${Date.now()}`,
      kind: 'run_started',
      at: startTime.toISOString(),
      payload: {
        kind: 'free',
        taskLabel: label,
        limitMinutes: minutes,
      },
    });

    setFreeTaskLabel('');
  };

  // Toggle checklist step (using updateRun to keep session active)
  const handleToggleStep = (index: number) => {
    const next = { ...checklist, [index]: !checklist[index] };
    setChecklist(next);
    if (activeRun) {
      storageAdapter.updateRun(activeRun.id, { studyChecklist: next });
    }
  };

  const handleTestScoreChange = (raw: string) => {
    setTestScoreInput(raw);
    const err = validateTestScore(raw);
    setTestScoreError(err);
    if (!err) {
      setTestScorePercent(Number(raw.trim()));
    }
  };

  // Finish session
  const handleFinishRun = () => {
    if (!activeRun) return;
    const sessionMinutes = Number(loggedMinutesInput);
    if (!Number.isInteger(sessionMinutes) || sessionMinutes < 1 || sessionMinutes > 1440) {
      setLoggedMinutesError('Enter the minutes you studied, from 1 to 1440.');
      document.getElementById('focus-logged-minutes')?.focus();
      return;
    }

    const mission =
      activeRun.kind === 'mission' && activeRun.topicId
        ? contentLoader.getMission(activeRun.topicId)
        : null;

    if (activeRun.kind === 'mission' && mission) {
      const scoreErr = validateTestScore(testScoreInput);
      setTestScoreError(scoreErr);
      if (scoreErr) {
        return;
      }
    }

    const effectiveScore =
      activeRun.kind === 'mission' && mission ? Number(testScoreInput.trim()) : testScorePercent;

    const finishTime = new Date().toISOString();
    const outcome = evaluateRunOutcome(
      activeRun.startedAt,
      activeRun.deadlineAt,
      finishTime,
      activeRun.limitMinutes
    );

    let isChecklistComplete = true;
    let isTestPassed = true;

    if (activeRun.kind === 'mission' && activeRun.topicId && mission) {
      const totalSteps = mission.studySteps.length;
      const checkedSteps = Object.values(checklist).filter(Boolean).length;
      isChecklistComplete = checkedSteps >= totalSteps;
      isTestPassed = effectiveScore >= mission.test.passPercent;
    }

    const credit = evaluateRunCredit(activeRun.kind, isChecklistComplete, isTestPassed);

    storageAdapter.finishRun(activeRun.id, {
      finishedAt: finishTime,
      outcome,
      credit,
      studyChecklist: checklist,
    });

    // Append skill event
    storageAdapter.appendEvent({
      id: `ev-${Date.now()}`,
      kind: 'run_finished',
      at: finishTime,
      payload: {
        kind: activeRun.kind,
        outcome,
        credit,
        awayMs: activeRun.awayMs,
        topicId: activeRun.topicId,
      },
    });

    // Also register study day event for self-discipline using local date
    const todayLocal = getLocalTodayDate();
    storageAdapter.appendEvent({
      id: `ev-day-${todayLocal}`,
      kind: 'study_day',
      at: finishTime,
      payload: {},
    });

    const targetTopic = activeRun.sharedTopicId ?? (activeRun.topicId ?
      getSharedTopicForGateTopic(getExamTracksCatalog(),activeRun.topicId) ?? activeRun.topicId : undefined);
    storageAdapter.completeStudySession({
      date: todayLocal,
      minutes: sessionMinutes,
      label: activeRun.taskLabel || (mission ? `Mission: ${mission.id}` : 'Focus study session'),
      bookingId: activeRun.bookingId,
      topicId: targetTopic,
      exam: activeRun.examTrackId,
      flagId: activeRun.flagId,
      markTopicState:
        targetTopic && sharedTopicProgress ? (sharedTopicProgress as SharedStudyState) : undefined,
      runId: activeRun.id,
    });

    setSummary({topic:targetTopic,minutes:sessionMinutes,date:todayLocal,
      exam:activeRun.examTrackId ?? (activeRun.kind==='mission'?'gate-ec':undefined)});
    setMotivationLine(null);

    // A passed checklist can offer a manual decision, never automatic mastery.
    if (activeRun.kind === 'mission' && activeRun.topicId && isChecklistComplete && isTestPassed) {
      setMasteredOfferTopicId(activeRun.topicId);
    }
  };

  // Abandon run
  const handleAbandonRun = () => {
    if (!activeRun) return;

    storageAdapter.abandonRun(activeRun.id);
    storageAdapter.appendEvent({
      id: `ev-${Date.now()}`,
      kind: 'run_abandoned',
      at: new Date().toISOString(),
      payload: {
        runId: activeRun.id,
      },
    });

    setAbandonConfirm(false);
    setMotivationLine(null);
  };

  const pad = (n: number) => n.toString().padStart(2, '0');

  // Format digital numerals into HH:MM:SS or MM:SS (always positive)
  const formatDigitalTime = (totalSeconds: number): string => {
    const abs = Math.abs(totalSeconds);
    const hrs = Math.floor(abs / 3600);
    const mins = Math.floor((abs % 3600) / 60);
    const secs = abs % 60;

    if (hrs > 0) {
      return `${hrs}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  };

  // Format plain language line ("1 h 12 min left" or "Over by 4 min")
  const formatPlainLanguage = (totalSeconds: number): string => {
    const isOver = totalSeconds <= 0;
    const abs = Math.abs(totalSeconds);
    const hrs = Math.floor(abs / 3600);
    const mins = Math.floor((abs % 3600) / 60);

    if (isOver) {
      if (hrs > 0) {
        return `Over by ${hrs} h ${mins} min`;
      }
      return `Over by ${Math.max(1, mins)} min`;
    }

    if (hrs > 0) {
      return `${hrs} h ${pad(mins)} min left`;
    }
    return `${Math.max(1, mins)} min left`;
  };

  if (loadError) {
    return (
      <div className="focus-view focus-error-wrap">
        <StateBlock
          kind="error"
          title="Failed to Load Focus Session"
          body={loadError}
          action={
            <Button variant="primary" onClick={() => reloadRun()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (!activeRun) {
    return (
      <div className="focus-view">
        {summary && <SessionSummary result={summary} close={()=>setSummary(null)}/>}
        <div className="focus-header">
          <h1 className="focus-title">Focus</h1>
          <p className="focus-subtitle">
            True deadline timers that keep you on pace and accountable.
          </p>
        </div>

        <div className="focus-launcher-card">
          <h2 className="focus-section-heading">Start a Free Study Task</h2>

          <div className="focus-field-group">
            <label htmlFor="task-label" className="focus-field-label">
              Task Description
            </label>
            <input
              id="task-label"
              type="text"
              value={freeTaskLabel}
              onChange={(e) => setFreeTaskLabel(e.target.value)}
              placeholder="e.g. Solve 10 PYQs on Thevenin theorem"
              className="focus-text-input"
            />
          </div>

          <div className="focus-field-group focus-field-group--minutes">
            <label htmlFor="task-minutes" className="focus-field-label">
              Target Time Limit (Minutes)
            </label>
            <div className="focus-minutes-row">
              <input
                id="task-minutes"
                type="number"
                min="5"
                max="240"
                value={freeTaskMinutesInput}
                onChange={(e) => handleTaskMinutesChange(e.target.value)}
                onBlur={() => setTaskMinutesError(validateTaskMinutes(freeTaskMinutesInput))}
                className="focus-minutes-input font-mono tabular-nums"
                {...getFieldValidationProps(taskMinutesError, 'task-minutes-error')}
              />
              <Button variant="secondary" onClick={() => handlePresetMinutes(25)}>
                25 min (Pomodoro)
              </Button>
              <Button variant="secondary" onClick={() => handlePresetMinutes(50)}>
                50 min
              </Button>
              <Button variant="secondary" onClick={() => handlePresetMinutes(90)}>
                90 min
              </Button>
            </div>
            <FieldError id="task-minutes-error" error={taskMinutesError} />
          </div>

          <Button
            variant="primary"
            onClick={handleStartFreeTask}
            className="focus-start-btn"
          >
            Start Focus Session ({freeTaskMinutes} min)
          </Button>
        </div>

        {/* Offer to mark topic as Mastered upon passing mission test */}
        <Dialog
          isOpen={masteredOfferTopicId !== null}
          onClose={() => setMasteredOfferTopicId(null)}
          title="Mission Test Passed!"
        >
          <p className="focus-dialog-copy">
            Would you like to mark this topic as Mastered for GATE EC? This manual override can be changed in Tracker.
          </p>
          <div className="focus-dialog-actions">
            <Button
              variant="secondary"
              onClick={() => setMasteredOfferTopicId(null)}
            >
              Keep In Progress
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (masteredOfferTopicId) {
                  markManually(masteredOfferTopicId);
                }
                setMasteredOfferTopicId(null);
              }}
            >
              Mark as Mastered
            </Button>
          </div>
        </Dialog>
      </div>
    );
  }

  // A continuation has its own timer. Scoring still uses the original mission deadline.
  const timerDeadline = activeRun.continuation?.deadlineAt ?? activeRun.deadlineAt;
  const timerMinutes = activeRun.continuation?.minutes ?? activeRun.limitMinutes;
  const remainingSecs = getRemainingSeconds(timerDeadline, now);
  const isOverdue = remainingSecs <= 0;
  const isNear = !isOverdue && isNearDeadline(activeRun.continuation?.startedAt ?? activeRun.startedAt, timerDeadline, now, 0.1);

  const mission = activeRun.topicId ? contentLoader.getMission(activeRun.topicId) : null;
  const topic = activeRun.topicId
    ? contentLoader.getSyllabus('gate-ece')?.topics.find((t) => t.id === activeRun.topicId)
    : null;
  const hasMissionChecklist = activeRun.kind === 'mission' && Boolean(mission);

  const remainingSteps = mission?.studySteps.filter((_, idx) => !checklist[idx]) ?? [];
  const followUpMinutes = remainingSteps.reduce((sum, step) => sum + step.estimateMinutes, 0);
  const confirmContinuation = () => {
    if (!isOverdue || followUpMinutes <= 0) return;
    const start = new Date();
    storageAdapter.updateRun(activeRun.id, { continuation: {
      startedAt: start.toISOString(),
      deadlineAt: new Date(start.getTime() + followUpMinutes * 60000).toISOString(),
      minutes: followUpMinutes,
    } });
    setNow(start);
    setPlanningRemaining(false);
  };

  const displayedSeconds = hasMissionChecklist ? Math.max(0, remainingSecs) : remainingSecs;
  const timerCardClass = [
    'focus-timer-card',
    isOverdue ? 'focus-timer-card--overdue' : isNear ? 'focus-timer-card--near' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const digitsClass = [
    'focus-timer-digits font-mono tabular-nums',
    Math.abs(remainingSecs) >= 3600 ? 'focus-timer-digits--hours' : '',
    isOverdue ? 'focus-timer-digits--overdue' : isNear ? 'focus-timer-digits--near' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const plainLineClass = [
    'focus-plain-line',
    isOverdue ? 'focus-plain-line--overdue' : isNear ? 'focus-plain-line--near' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="focus-view">
      <div className="focus-header focus-header--active">
        <div>
          <span className="focus-eyebrow">
            Active Session · {activeRun.kind === 'mission' ? 'Topic Mission' : 'Free Task'}
          </span>
          <h1 className="focus-title focus-title--active">
            {activeRun.kind === 'mission' ? topic?.name || activeRun.topicId : activeRun.taskLabel}
          </h1>
        </div>

        <div>
          {!abandonConfirm ? (
            <Button variant="quiet" onClick={() => setAbandonConfirm(true)} className="focus-abandon-trigger">
              Abandon Run
            </Button>
          ) : (
            <div className="focus-abandon-confirm">
              <span className="focus-abandon-prompt">Abandon session?</span>
              <Button variant="danger" onClick={handleAbandonRun}>
                Yes, Abandon
              </Button>
              <Button variant="secondary" onClick={() => setAbandonConfirm(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Timer Resumed Notice on Reload */}
      {isResumedNotice && (
        <div className="focus-resumed-notice">
          <span className="focus-resumed-check">✓</span>
          <strong>Resumed active timer</strong>
          <span className="focus-resumed-meta">
            Your study progress is saved on this device.
          </span>
        </div>
      )}

      {/* Active Workspace: 5:8 Split when mission checklist is active */}
      <div
        className={`focus-active-grid ${hasMissionChecklist ? 'focus-active-grid--split' : ''}`}
        data-grid={hasMissionChecklist ? 'fibonacci' : undefined}
      >
        {/* Main Countdown Display */}
        <div className={timerCardClass}>
          <div className="focus-status-badge-wrap">
            {isOverdue ? (
              <Badge variant="none">{hasMissionChecklist ? 'Time limit reached' : 'Deadline Passed'}</Badge>
            ) : isNear ? (
              <Badge variant="needs-review">[!] Almost out of time</Badge>
            ) : (
              <Badge variant="status">{activeRun.continuation ? 'Remaining steps' : 'In focus'}</Badge>
            )}
          </div>

          <FocusChime key={activeRun.id} ended={isOverdue}/>
          {/* Zero-Dependency SVG Circular Countdown Ring framing digits */}
          <div className="focus-ring-frame">
            <svg
              data-testid="focus-countdown-ring"
              width="240"
              height="240"
              viewBox="0 0 240 240"
              role="img"
              aria-label={`Timer countdown ring: ${formatDigitalTime(displayedSeconds)} remaining`}
              className="focus-ring-svg"
            >
              {Array.from({length:60},(_,i)=><line key={i} x1="120" x2="120" y1="4" y2={i%5===0?13:8}
                stroke={i%5===0?'var(--green)':'var(--border-interactive)'} strokeWidth={i%5===0?2:1}
                transform={'rotate('+(i*6)+' 120 120)'}/>)}
              <circle
                cx="120"
                cy="120"
                r={96}
                fill="none"
                stroke="var(--line)"
                strokeWidth="10"
              />
              <circle
                data-testid="focus-countdown-circle"
                cx="120"
                cy="120"
                r={96}
                fill="none"
                stroke={isOverdue ? 'var(--wrong)' : isNear ? 'var(--review)' : 'var(--green)'}
                strokeWidth="10"
                strokeDasharray={2 * Math.PI * 96}
                strokeDashoffset={
                  2 *
                  Math.PI *
                  96 *
                  (1 - Math.max(0, Math.min(1, remainingSecs / Math.max(1, (timerMinutes || 25) * 60))))
                }
                strokeLinecap="round"
                transform="rotate(-90 120 120)"
                style={{ transition: 'stroke-dashoffset 0.5s ease' }}
              />
            </svg>
            <div className="focus-ring-overlay">
              <div className={digitsClass}>
                {formatDigitalTime(displayedSeconds)}
              </div>
            </div>
          </div>

          <div className={plainLineClass}>
            {isOverdue && hasMissionChecklist ? 'Time to check in' : formatPlainLanguage(remainingSecs)}
          </div>

          <p className="focus-limit-meta font-mono tabular-nums">
            Allotted limit: {timerMinutes} minutes · Deadline:{' '}
            {new Date(timerDeadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>

          {isOverdue && hasMissionChecklist && mission && <section className="mission-recovery" aria-label="Deadline options">
            <strong>{mission.studySteps.length - remainingSteps.length} of {mission.studySteps.length} steps saved</strong>
            <p>Log the time you studied{remainingSteps.length ? ' or continue with the steps left on your list.' : '.'}</p>
            <Button variant="secondary" onClick={() => document.getElementById('focus-logged-minutes')?.focus()}>Log time studied</Button>
            {!!remainingSteps.length && <Button variant="quiet" aria-expanded={planningRemaining} onClick={() => setPlanningRemaining(!planningRemaining)}>Plan remaining steps</Button>}
            {planningRemaining && !!remainingSteps.length && <div className="mission-continuation">
              <ul>{remainingSteps.map(step => <li key={step.title}><MathMarkdown inline content={step.title} /> · {step.estimateMinutes} min</li>)}</ul>
              <Button variant="primary" onClick={confirmContinuation}>Continue for {followUpMinutes} minutes</Button>
            </div>}
          </section>}
          {isOverdue && activeRun.kind === 'free' && motivationLine && (
            <div className="focus-motivation-box">
              <p className="focus-motivation-text">"{motivationLine.text}"</p>
              {motivationLine.author && (
                <span className="focus-motivation-author">{motivationLine.author}</span>
              )}
            </div>
          )}
        </div>

        {/* Mission Checklist & Short Test Section */}
        {activeRun.kind === 'mission' && mission && (
          <div className="focus-checklist-card">
            <MissionChecklist key={activeRun.id} steps={mission.studySteps} checked={checklist} toggle={handleToggleStep} />

            <div className="focus-reflection-section">
              <button
                type="button"
                className="focus-reflection-toggle"
                aria-expanded={isReflectionOpen}
                onClick={() => setIsReflectionOpen((prev) => !prev)}
              >
                {isReflectionOpen
                  ? 'Hide Feynman / Active Recall Reflection'
                  : 'Optional Feynman / Active Recall Reflection'}
              </button>

              {isReflectionOpen && (
                <div className="focus-reflection-panel">
                  <div className="focus-reflection-prompt">
                    <MathMarkdown
                      content={getMissionSmartNoteMeta(mission, topic?.name).feynmanIntuition}
                    />
                  </div>
                  <label htmlFor="focus-feynman-reflection" className="focus-field-label">
                    Feynman / Active Recall Reflection (optional)
                  </label>
                  <textarea
                    id="focus-feynman-reflection"
                    rows={3}
                    value={reflectionNote}
                    onChange={(e) => setReflectionNote(e.target.value)}
                    placeholder="Capture key equations, boundary conditions, or blind spots without pausing your timer..."
                    className="focus-reflection-textarea"
                  />
                </div>
              )}
            </div>

            <div className="focus-score-bar">
              <div>
                <label htmlFor="test-score-input" className="focus-field-label">
                  Short Test Score Percent (Pass required:{' '}
                  <span className="font-mono tabular-nums">{mission.test.passPercent}%</span>)
                </label>
                <div className="focus-score-input-row">
                  <input
                    id="test-score-input"
                    type="number"
                    min="0"
                    max="100"
                    value={testScoreInput}
                    onChange={(e) => handleTestScoreChange(e.target.value)}
                    onBlur={() => setTestScoreError(validateTestScore(testScoreInput))}
                    className="focus-score-input font-mono tabular-nums"
                    {...getFieldValidationProps(testScoreError, 'test-score-error')}
                  />
                  <span className="focus-score-unit">%</span>
                </div>
                <FieldError id="test-score-error" error={testScoreError} />
              </div>

              <span className="focus-score-note">
                Note: Full skill credit requires all study steps checked and test score &ge;{' '}
                <span className="font-mono tabular-nums">{mission.test.passPercent}%</span>.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Finish Action Bar */}
      <div className="focus-finish-bar">
        <div className="focus-finish-inputs">
          <div className="focus-finish-field">
            <label htmlFor="focus-logged-minutes" className="focus-field-label">
              Logged Minutes
            </label>
            <input
              id="focus-logged-minutes"
              type="number"
              min="1"
              max="1440"
              className="focus-minutes-input font-mono tabular-nums"
              value={loggedMinutesInput}
              onChange={(e) => { setLoggedMinutesInput(e.target.value); setLoggedMinutesError(null); }}
              {...getFieldValidationProps(loggedMinutesError, 'logged-minutes-error')}
            />
            <FieldError id="logged-minutes-error" error={loggedMinutesError} />
          </div>

          {activeRun.sharedTopicId && (
            <div className="focus-finish-field">
              <label htmlFor="focus-shared-progress" className="focus-field-label">
                Shared Topic Progress
              </label>
              <select
                id="focus-shared-progress"
                className="focus-text-input"
                value={sharedTopicProgress}
                onChange={(e) =>
                  setSharedTopicProgress(e.target.value as SharedStudyState | '')
                }
              >
                <option value="Studying">Mark Studying (shared)</option>
                <option value="Studied">Mark Studied (shared)</option>
                <option value="">Keep current status</option>
              </select>
            </div>
          )}
        </div>

        <Button
          variant="primary"
          onClick={handleFinishRun}
          className="focus-finish-btn"
        >
          Finish and Score Session
        </Button>
      </div>

      {/* Offer to mark topic as Mastered upon passing mission test */}
      <Dialog
        isOpen={masteredOfferTopicId !== null}
        onClose={() => setMasteredOfferTopicId(null)}
        title="Mission Test Passed!"
      >
        <p className="focus-dialog-copy">
          Would you like to mark this topic as Mastered for GATE EC? This manual override can be changed in Tracker.
        </p>
        <div className="focus-dialog-actions">
          <Button
            variant="secondary"
            onClick={() => setMasteredOfferTopicId(null)}
          >
            Keep In Progress
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              if (masteredOfferTopicId) {
                markManually(masteredOfferTopicId);
              }
              setMasteredOfferTopicId(null);
            }}
          >
            Mark as Mastered
          </Button>
        </div>
      </Dialog>
    </div>
  );
};
