import React, { useState, useEffect } from 'react';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { contentLoader } from '@/data/content/loader';
import {
  evaluateRunOutcome,
  evaluateRunCredit,
  getRemainingSeconds,
  isNearDeadline,
} from '@/domain/timer';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { Dialog } from '@/ui/Dialog';
import { StateBlock } from '@/ui/StateBlock';
import type { MotivationItem, Run } from '@/domain/types';

export const FocusView: React.FC = () => {
  const [activeRun, setActiveRun] = useState<Run | null>(null);
  const [now, setNow] = useState<Date>(new Date());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checklist, setChecklist] = useState<Record<number, boolean>>({});
  const [testScorePercent, setTestScorePercent] = useState<number>(75);
  const [motivationLine, setMotivationLine] = useState<MotivationItem | null>(null);
  const [freeTaskLabel, setFreeTaskLabel] = useState('');
  const [freeTaskMinutes, setFreeTaskMinutes] = useState(25);
  const [abandonConfirm, setAbandonConfirm] = useState(false);
  const [masteredOfferTopicId, setMasteredOfferTopicId] = useState<string | null>(null);
  const [isResumedNotice, setIsResumedNotice] = useState(false);

  const reloadRun = (currentDate = new Date()): Run | null => {
    try {
      setLoadError(null);
      const run = storageAdapter.getActiveRun(currentDate);
      setActiveRun(run);
      if (run?.studyChecklist) {
        setChecklist(run.studyChecklist);
      }
      return run;
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load active focus session.');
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
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load active focus session.');
    }
    return storageAdapter.subscribe(() => reloadRun());
  }, []);

  // Timer tick effect: updates every second, auto-abandons runs >24h stale
  useEffect(() => {
    const interval = setInterval(() => {
      const current = new Date();
      setNow(current);
      if (activeRun) {
        const deadlineMs = new Date(activeRun.deadlineAt).getTime();
        if (current.getTime() - deadlineMs > 24 * 60 * 60 * 1000) {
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
    if (activeRun) {
      const remainingSecs = getRemainingSeconds(activeRun.deadlineAt, now);
      if (remainingSecs <= 0 && !motivationLine) {
        setMotivationLine(contentLoader.getRandomMotivationLine());
      }
    }
  }, [activeRun, now, motivationLine]);

  // Start a free task
  const handleStartFreeTask = (minutes: number) => {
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

  // Finish session
  const handleFinishRun = () => {
    if (!activeRun) return;

    const finishTime = new Date().toISOString();
    const outcome = evaluateRunOutcome(
      activeRun.startedAt,
      activeRun.deadlineAt,
      finishTime,
      activeRun.limitMinutes
    );

    let isChecklistComplete = true;
    let isTestPassed = true;

    if (activeRun.kind === 'mission' && activeRun.topicId) {
      const mission = contentLoader.getMission(activeRun.topicId);
      if (mission) {
        const totalSteps = mission.studySteps.length;
        const checkedSteps = Object.values(checklist).filter(Boolean).length;
        isChecklistComplete = checkedSteps >= totalSteps;
        isTestPassed = testScorePercent >= mission.test.passPercent;
      }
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

    setMotivationLine(null);

    // If mission test was passed, prompt student to decide if topic should be marked as mastered
    if (activeRun.kind === 'mission' && activeRun.topicId && isTestPassed) {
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

  // Format digital numerals into HH:MM:SS or MM:SS (always positive)
  const formatDigitalTime = (totalSeconds: number): string => {
    const abs = Math.abs(totalSeconds);
    const hrs = Math.floor(abs / 3600);
    const mins = Math.floor((abs % 3600) / 60);
    const secs = abs % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');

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

  const pad = (n: number) => n.toString().padStart(2, '0');

  if (loadError) {
    return (
      <div className="focus-view" style={{ maxWidth: '800px', margin: '0 auto', padding: 'var(--space-6) 0' }}>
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
        <div style={{ borderBottom: '1px solid var(--line)', paddingBottom: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
          <h1 style={{ fontSize: 'var(--font-h1-size)', marginBottom: 'var(--space-1)' }}>Focus</h1>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
            True deadline timers that keep you on pace and accountable.
          </p>
        </div>

        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-6)',
            maxWidth: '600px',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-4)' }}>
            Start a Free Study Task
          </h2>

          <div style={{ marginBottom: 'var(--space-4)' }}>
            <label
              htmlFor="task-label"
              style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
            >
              Task Description
            </label>
            <input
              id="task-label"
              type="text"
              value={freeTaskLabel}
              onChange={(e) => setFreeTaskLabel(e.target.value)}
              placeholder="e.g. Solve 10 PYQs on Thevenin theorem"
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ marginBottom: 'var(--space-5)' }}>
            <label
              htmlFor="task-minutes"
              style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
            >
              Target Time Limit (Minutes)
            </label>
            <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                id="task-minutes"
                type="number"
                min="5"
                max="240"
                value={freeTaskMinutes}
                onChange={(e) => setFreeTaskMinutes(Math.max(5, parseInt(e.target.value, 10) || 5))}
                style={{ width: '90px' }}
              />
              <Button variant="secondary" onClick={() => setFreeTaskMinutes(25)}>
                25 min (Pomodoro)
              </Button>
              <Button variant="secondary" onClick={() => setFreeTaskMinutes(50)}>
                50 min
              </Button>
              <Button variant="secondary" onClick={() => setFreeTaskMinutes(90)}>
                90 min
              </Button>
            </div>
          </div>

          <Button
            variant="primary"
            onClick={() => handleStartFreeTask(freeTaskMinutes)}
            style={{ minHeight: '48px', width: '100%' }}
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
          <p style={{ color: 'var(--ink)', marginBottom: 'var(--space-4)', fontSize: 'var(--font-body-size)' }}>
            You completed all study steps and achieved a passing score on the topic test. Would you like to mark this topic as Mastered in your Syllabus Tracker?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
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
                  storageAdapter.updateProgress(masteredOfferTopicId, { status: 'mastered' });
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

  // Active run calculations
  const remainingSecs = getRemainingSeconds(activeRun.deadlineAt, now);
  const isOverdue = remainingSecs <= 0;
  const isNear = !isOverdue && isNearDeadline(activeRun.startedAt, activeRun.deadlineAt, now, 0.1);

  const mission = activeRun.topicId ? contentLoader.getMission(activeRun.topicId) : null;
  const topic = activeRun.topicId
    ? contentLoader.getSyllabus('gate-ece')?.topics.find((t) => t.id === activeRun.topicId)
    : null;

  return (
    <div className="focus-view">
      <div
        style={{
          borderBottom: '1px solid var(--line)',
          paddingBottom: 'var(--space-4)',
          marginBottom: 'var(--space-6)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: 'var(--space-4)',
        }}
      >
        <div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', textTransform: 'uppercase' }}>
            Active Session · {activeRun.kind === 'mission' ? 'Topic Mission' : 'Free Task'}
          </span>
          <h1 style={{ fontSize: 'var(--font-h1-size)', margin: 'var(--space-1) 0' }}>
            {activeRun.kind === 'mission' ? topic?.name || activeRun.topicId : activeRun.taskLabel}
          </h1>
        </div>

        <div>
          {!abandonConfirm ? (
            <Button variant="quiet" onClick={() => setAbandonConfirm(true)} style={{ color: 'var(--muted)' }}>
              Abandon Run
            </Button>
          ) : (
            <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
              <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--wrong-text)' }}>Abandon session?</span>
              <Button variant="danger" onClick={handleAbandonRun} style={{ minHeight: '36px', padding: '0 12px' }}>
                Yes, Abandon
              </Button>
              <Button variant="secondary" onClick={() => setAbandonConfirm(false)} style={{ minHeight: '36px', padding: '0 12px' }}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Timer Resumed Notice on Reload */}
      {isResumedNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            backgroundColor: 'var(--sage)',
            border: '1px solid var(--green)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-2) var(--space-4)',
            marginBottom: 'var(--space-4)',
            fontSize: 'var(--font-small-size)',
            color: 'var(--ink)',
          }}
        >
          <span style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>
          <strong>Resumed active timer</strong>
          <span style={{ color: 'var(--muted)' }}>
            (Restored from startedAt/deadlineAt timestamps · 100% reload-safe)
          </span>
        </div>
      )}

      {/* Main Countdown Display */}
      <div
        style={{
          backgroundColor: isOverdue ? 'var(--surface)' : isNear ? 'var(--sage)' : 'var(--surface)',
          border: `2px solid ${isOverdue ? 'var(--wrong)' : isNear ? 'var(--review)' : 'var(--line)'}`,
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-8) var(--space-6)',
          textAlign: 'center',
          marginBottom: 'var(--space-6)',
          boxShadow: 'var(--shadow-lift)',
        }}
      >
        <div style={{ marginBottom: 'var(--space-2)' }}>
          {isOverdue ? (
            <Badge variant="none">Deadline Passed</Badge>
          ) : isNear ? (
            <Badge variant="needs-review">[!] Almost out of time</Badge>
          ) : (
            <Badge variant="status">Paced on Schedule</Badge>
          )}
        </div>

        {/* SVG Circular Countdown Ring framing digits */}
        <div
          style={{
            position: 'relative',
            width: '240px',
            height: '240px',
            margin: 'var(--space-4) auto var(--space-2)',
          }}
        >
          <svg
            data-testid="focus-countdown-ring"
            width="240"
            height="240"
            viewBox="0 0 240 240"
            role="img"
            aria-label={`Timer countdown ring: ${formatDigitalTime(remainingSecs)} remaining`}
            style={{ display: 'block' }}
          >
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
              strokeDashoffset={2 * Math.PI * 96 * (1 - Math.max(0, Math.min(1, remainingSecs / Math.max(1, (activeRun.limitMinutes || 25) * 60))))}
              strokeLinecap="round"
              transform="rotate(-90 120 120)"
              style={{ transition: 'stroke-dashoffset 0.5s ease' }}
            />
          </svg>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              className="tabular-nums"
              style={{
                fontSize: '52px',
                lineHeight: '56px',
                fontFamily: 'var(--font-sans)',
                fontWeight: 700,
                color: isOverdue ? 'var(--wrong-text)' : isNear ? 'var(--review-text)' : 'var(--ink)',
              }}
            >
              {formatDigitalTime(remainingSecs)}
            </div>
          </div>
        </div>

        <div
          style={{
            fontSize: 'var(--font-h3-size)',
            fontFamily: 'var(--font-sans)',
            fontWeight: 600,
            color: isOverdue ? 'var(--wrong-text)' : isNear ? 'var(--review-text)' : 'var(--green)',
            marginBottom: 'var(--space-2)',
          }}
        >
          {formatPlainLanguage(remainingSecs)}
        </div>

        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', margin: 0 }}>
          Allotted limit: {activeRun.limitMinutes} minutes · Deadline: {new Date(activeRun.deadlineAt).toLocaleTimeString()}
        </p>

        {/* Motivational quote when deadline passes */}
        {isOverdue && motivationLine && (
          <div
            style={{
              marginTop: 'var(--space-6)',
              padding: 'var(--space-4)',
              backgroundColor: 'var(--paper)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--line)',
              maxWidth: '640px',
              margin: 'var(--space-6) auto 0',
            }}
          >
            <p style={{ fontStyle: 'italic', marginBottom: 'var(--space-1)', color: 'var(--ink)' }}>
              "{motivationLine.text}"
            </p>
            {motivationLine.author && (
              <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>
                {motivationLine.author}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Mission Checklist & Short Test Section */}
      {activeRun.kind === 'mission' && mission && (
        <div
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-6)',
            marginBottom: 'var(--space-6)',
          }}
        >
          <h2 style={{ fontSize: 'var(--font-h2-size)', marginBottom: 'var(--space-4)' }}>
            Mission Study Steps & Verification Checklist
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginBottom: 'var(--space-6)' }}>
            {mission.studySteps.map((step, idx) => (
              <label
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 'var(--space-3)',
                  padding: 'var(--space-3) var(--space-4)',
                  backgroundColor: checklist[idx] ? 'var(--sage)' : 'var(--paper)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--line)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={!!checklist[idx]}
                  onChange={() => handleToggleStep(idx)}
                  style={{ width: '20px', height: '20px', marginTop: '2px', minHeight: 'auto' }}
                />
                <div>
                  <strong>{step.title}</strong>
                  <p style={{ margin: 0, fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                    {step.body}
                  </p>
                </div>
              </label>
            ))}
          </div>

          <div
            style={{
              borderTop: '1px solid var(--line)',
              paddingTop: 'var(--space-4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-4)',
            }}
          >
            <div>
              <label
                htmlFor="test-score-input"
                style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
              >
                Short Test Score Percent (Pass required: {mission.test.passPercent}%)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <input
                  id="test-score-input"
                  type="number"
                  min="0"
                  max="100"
                  value={testScorePercent}
                  onChange={(e) => setTestScorePercent(parseInt(e.target.value, 10) || 0)}
                  style={{ width: '80px' }}
                />
                <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>%</span>
              </div>
            </div>

            <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
              Note: Full skill credit requires all study steps checked and test score &ge; {mission.test.passPercent}%.
            </span>
          </div>
        </div>
      )}

      {/* Finish Action Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 'var(--space-4)',
        }}
      >
        <Button
          variant="primary"
          onClick={handleFinishRun}
          style={{ minHeight: '52px', padding: '0 var(--space-8)', fontSize: '18px' }}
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
        <p style={{ color: 'var(--ink)', marginBottom: 'var(--space-4)', fontSize: 'var(--font-body-size)' }}>
          You completed all study steps and achieved a passing score on the topic test. Would you like to mark this topic as Mastered in your Syllabus Tracker?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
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
                storageAdapter.updateProgress(masteredOfferTopicId, { status: 'mastered' });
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
