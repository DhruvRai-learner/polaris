import React, { useState } from 'react';
import { useInRouterContext, useNavigate, useLocation } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { pickTopic } from '@/domain/picker';
import { Button } from '@/ui/Button';
import { Badge, NoteTierBadge } from '@/ui/Badge';
import { StarMarker } from '@/ui/StarMarker';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { ActiveRecall, ActiveRecallGroup } from '@/ui/ActiveRecall';
import { SmartNoteCallout } from '@/ui/SmartNoteCallout';
import { getMissionSmartNoteMeta } from '@/domain/smart-notes';
import { getRevisionSheetsForTopic } from '@/domain/revision-sheets';
import { usePolarisReducedMotion } from '@/ui/motion';
import type { Mission, Topic } from '@/domain/types';
import './MissionsView.css';

// Safe internal component to handle router sync when rendered inside a Router context
const MissionRouterSync: React.FC<{
  allTopics: Topic[];
  onSelectTopic: (topic: Topic) => void;
  onNavigateRef: React.MutableRefObject<((to: string) => void) | null>;
}> = ({ allTopics, onSelectTopic, onNavigateRef }) => {
  const navigate = useNavigate();
  const location = useLocation();

  React.useEffect(() => {
    onNavigateRef.current = navigate;
  }, [navigate, onNavigateRef]);

  // Auto-select topic if passed via URL parameter (e.g. from Practice Topic-to-Mission bridge)
  React.useEffect(() => {
    const searchString = location?.search || (typeof window !== 'undefined' ? window.location.search : '');
    const searchParams = new URLSearchParams(searchString);
    const topicParam = searchParams.get('topicId') || searchParams.get('topic');
    if (topicParam) {
      const paramLower = topicParam.toLowerCase().trim();
      const topic = allTopics.find(
        (t) =>
          t.id === topicParam ||
          t.id.toLowerCase() === paramLower ||
          t.name.toLowerCase() === paramLower
      );
      if (topic) {
        onSelectTopic(topic);
      }
    }
  }, [allTopics, location, onSelectTopic]);

  return null;
};

function isReducedMotionPreferred(hookReducedMotion: boolean): boolean {
  if (hookReducedMotion) {
    return true;
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export const MissionsView: React.FC = () => {
  const inRouter = useInRouterContext();
  const navigateRef = React.useRef<((to: string) => void) | null>(null);
  const hookReducedMotion = usePolarisReducedMotion();

  const goToRoute = (to: string) => {
    if (navigateRef.current) {
      navigateRef.current(to);
    } else if (typeof window !== 'undefined') {
      window.location.href = to;
    }
  };

  const [includeMastered, setIncludeMastered] = useState(false);
  const [isWeighted, setIsWeighted] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<Topic | null>(null);
  const [currentMission, setCurrentMission] = useState<Mission | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const [customMinutes, setCustomMinutes] = useState<number | null>(null);
  const [limitInputText, setLimitInputText] = useState<string>('');
  const [limitError, setLimitError] = useState<string | null>(null);
  const [starAnimate, setStarAnimate] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const isAcceptingRef = React.useRef(false);

  const syllabus = contentLoader.getSyllabus('gate-ece');
  const allTopics = syllabus?.topics ?? [];
  const progressMap = storageAdapter.getAllProgress();

  const isMastered = (topicId: string) => progressMap[topicId]?.status === 'mastered';
  const eligibleTopics = allTopics.filter((t) => includeMastered || !isMastered(t.id));

  const syncMissionLimit = React.useCallback((mission: Mission | null) => {
    const par = mission?.parMinutes ?? 45;
    setCustomMinutes(par);
    setLimitInputText(String(par));
    setLimitError(null);
  }, []);

  const handleSelectTopicFromBridge = React.useCallback((topic: Topic) => {
    setSelectedTopic(topic);
    const mission = contentLoader.getMission(topic.id);
    setCurrentMission(mission);
    syncMissionLimit(mission);
  }, [syncMissionLimit]);

  const handleDrawTopic = () => {
    if (eligibleTopics.length === 0) return;

    setIsDrawing(true);
    setIsSettling(false);

    const prefersReducedMotion = isReducedMotionPreferred(hookReducedMotion);
    const delay = prefersReducedMotion ? 0 : 800;

    setTimeout(() => {
      const picked = pickTopic(
        allTopics,
        isMastered,
        includeMastered,
        Math.random,
        {
          weighted: isWeighted,
          getProgress: (id) => progressMap[id],
          getSubjectTier: (subId) => syllabus?.subjects.find((s) => s.id === subId)?.tier,
        }
      );
      setSelectedTopic(picked);
      if (picked) {
        const mission = contentLoader.getMission(picked.id);
        setCurrentMission(mission);
        syncMissionLimit(mission);
      }
      setIsDrawing(false);

      if (prefersReducedMotion) {
        setIsSettling(false);
      } else {
        setIsSettling(true);
        setTimeout(() => {
          setIsSettling(false);
        }, 320);
      }
    }, delay);
  };

  const handleCustomLimitChange = (raw: string) => {
    if (!currentMission) return;
    const par = currentMission.parMinutes;

    if (raw.trim() === '') {
      setLimitInputText('');
      setLimitError(`Target limit is required (5 to ${par} minutes).`);
      return;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
      setLimitInputText(raw);
      setLimitError(`Enter a whole number between 5 and ${par} minutes.`);
      return;
    }

    // Preserve immediate [5, parMinutes] clamping on change
    const clamped = Math.min(par, Math.max(5, parsed));
    setCustomMinutes(clamped);
    setLimitInputText(String(clamped));

    if (parsed < 5 || parsed > par) {
      setLimitError(`Target limit must be between 5 and ${par} minutes (clamped to ${clamped}).`);
    } else {
      setLimitError(null);
    }
  };

  const handleCustomLimitBlur = () => {
    if (!currentMission) return;
    const par = currentMission.parMinutes;
    if (limitInputText.trim() === '') {
      setLimitError(`Target limit is required (5 to ${par} minutes).`);
      return;
    }
    const parsed = Number(limitInputText);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 5 || parsed > par) {
      setLimitError(`Enter a whole number between 5 and ${par} minutes.`);
      return;
    }
    setLimitError(null);
  };

  const handleAcceptMission = () => {
    if (!currentMission || !selectedTopic || isAccepting || isAcceptingRef.current) return;
    if (storageAdapter.getActiveRun()) return;

    const par = currentMission.parMinutes;
    if (limitInputText.trim() === '') {
      setLimitError(`Target limit is required (5 to ${par} minutes).`);
      return;
    }
    const parsed = Number(limitInputText);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 5 || parsed > par) {
      setLimitError(`Enter a whole number between 5 and ${par} minutes.`);
      return;
    }

    isAcceptingRef.current = true;
    setIsAccepting(true);
    setStarAnimate(true);

    const now = new Date();
    const limitMins = customMinutes ?? par;
    const deadline = new Date(now.getTime() + limitMins * 60_000);

    const topicProgress = storageAdapter.getProgress(selectedTopic.id);
    const isNew = !topicProgress || topicProgress.status === 'not-started';

    const runId = `run-${Date.now()}`;
    storageAdapter.startRun({
      id: runId,
      kind: 'mission',
      topicId: selectedTopic.id,
      startedAt: now.toISOString(),
      deadlineAt: deadline.toISOString(),
      limitMinutes: limitMins,
      parMinutes: par,
      awayMs: 0,
      studyChecklist: {},
    });

    // Append skill event
    storageAdapter.appendEvent({
      id: `ev-${Date.now()}`,
      kind: 'run_started',
      at: now.toISOString(),
      payload: {
        kind: 'mission',
        topicId: selectedTopic.id,
        topicWasNew: isNew,
      },
    });

    const prefersReducedMotion = isReducedMotionPreferred(hookReducedMotion);
    const navDelay = prefersReducedMotion ? 0 : 500;

    setTimeout(() => {
      goToRoute('/focus');
    }, navDelay);
  };

  const activeRun = storageAdapter.getActiveRun();

  return (
    <div className="missions-view">
      {inRouter && (
        <MissionRouterSync
          allTopics={allTopics}
          onSelectTopic={handleSelectTopicFromBridge}
          onNavigateRef={navigateRef}
        />
      )}
      <div className="missions-header">
        <div>
          <h1 className="missions-title">Missions</h1>
          <p className="missions-subtitle">
            Draw a syllabus topic, commit to its par time, and finish the mission run.
          </p>
        </div>

        <div className="missions-filters">
          <label className="mission-checkbox-label">
            <input
              type="checkbox"
              checked={includeMastered}
              onChange={(e) => setIncludeMastered(e.target.checked)}
              className="mission-checkbox-input"
            />
            Include Mastered Topics for Revision
          </label>

          <label
            className={`mission-checkbox-label ${isWeighted ? 'mission-checkbox-label--weighted' : ''}`}
          >
            <input
              type="checkbox"
              checked={isWeighted}
              onChange={(e) => setIsWeighted(e.target.checked)}
              className="mission-checkbox-input"
            />
            Bias toward low-confidence or high-weightage topics
          </label>
        </div>
      </div>

      {activeRun && activeRun.kind === 'mission' && (
        <div
          className={`mission-card mission-active-banner ${isDrawing ? 'mission-card--drawing' : ''}`}
        >
          <div>
            <strong>Active mission session in progress!</strong>
            <p className="mission-active-copy">
              A mission run is currently counting down.
            </p>
          </div>
          <Button variant="primary" onClick={() => goToRoute('/focus')}>
            Resume Active Session
          </Button>
        </div>
      )}

      {/* Draw Section */}
      <div className="mission-draw-section">
        <p className="mission-pool-meta">
          Eligible Topics in Pool: <strong className="font-mono tabular-nums">{eligibleTopics.length}</strong> of{' '}
          <span className="font-mono tabular-nums">{allTopics.length}</span>
          {isWeighted && (
            <span className="mission-weighted-note">
              · Weighted Mode Active (Prioritizing low confidence & core tiers)
            </span>
          )}
        </p>

        <Button
          variant="primary"
          onClick={handleDrawTopic}
          disabled={isDrawing || eligibleTopics.length === 0}
          className="mission-draw-btn"
        >
          {isDrawing ? 'Drawing Topic Reel...' : selectedTopic ? 'Redraw Another Topic' : 'Draw a Topic'}
        </Button>

        {eligibleTopics.length === 0 && (
          <p className="mission-empty-pool-note">
            No topics left in the pool. Include mastered topics to revise?
          </p>
        )}
      </div>

      {/* Mission Card Display */}
      {currentMission && selectedTopic && (() => {
        const smartMeta = getMissionSmartNoteMeta(currentMission);
        const topicSheets = getRevisionSheetsForTopic(selectedTopic.id);
        const connectedLinksContent = smartMeta.soiSummary.connectedConcepts
          .map((item) => (item.includes('[[') ? item : `[[${item}]]`))
          .join(', ');

        return (
        <div
          className={`mission-card ${isDrawing ? 'mission-card--drawing' : ''} ${isSettling ? 'mission-card--settling' : ''}`.trim()}
        >
          {/* Header */}
          <div className="mission-card-header">
            <div className="mission-card-header-top">
              <div>
                <span className="mission-eyebrow">Topic Mission</span>
                <h2 className="mission-topic-title">{selectedTopic.name}</h2>
              </div>

              <div className="mission-header-badges">
                <NoteTierBadge tier={smartMeta.noteTier} />
                {currentMission.reviewStatus === 'draft' && (
                  <Badge variant="draft">Draft, not reviewed</Badge>
                )}
              </div>
            </div>

            <div className="mission-meta-row">
              <div className="mission-par-wrap">
                <StarMarker size={18} animate={starAnimate} />
                <span className="mission-par-label font-mono tabular-nums">
                  Par Time: {currentMission.parMinutes} mins
                </span>
              </div>

              <span className="mission-meta-sep">|</span>

              <span className="mission-meta-counts font-mono tabular-nums">
                Practice: {currentMission.practice.questionCount} PYQs · Test: {currentMission.test.questionCount} Questions (Pass: {currentMission.test.passPercent}%)
              </span>
            </div>

            {topicSheets.length > 0 && (
              <div className="mission-sheet-links">
                {topicSheets.map((sheet) => (
                  <Button
                    key={sheet.id}
                    variant="secondary"
                    className="mission-sheet-btn"
                    onClick={() => goToRoute(`/sheets/${sheet.id}`)}
                  >
                    Open {sheet.title} Sheet
                  </Button>
                ))}
              </div>
            )}
          </div>

          {/* Body Sections (Fibonacci 5:8 Split on >= 768px) */}
          <div className="mission-sheet-body">
            <div className="mission-sheet-grid" data-grid="fibonacci">
              <div className="mission-sheet-aside">
                {/* 1. Why */}
                <div>
                  <h3 className="mission-section-heading">
                    1. Why This Topic Is Worth Learning
                  </h3>
                  <div className="mission-body-copy">
                    <MathMarkdown content={currentMission.why} />
                  </div>
                </div>

                {/* 2. Scope */}
                <div>
                  <h3 className="mission-section-heading">
                    2. Scope: In and Out for GATE ECE
                  </h3>
                  <div className="mission-scope-grid">
                    <div className="mission-scope-in">
                      <strong className="mission-scope-label">In Scope</strong>
                      <ul className="mission-scope-list">
                        {currentMission.scope.in.map((item, i) => (
                          <li key={i}>
                            <MathMarkdown content={item} inline />
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="mission-scope-out">
                      <strong className="mission-scope-label mission-scope-label--muted">Out of Scope</strong>
                      <ul className="mission-scope-list mission-scope-list--muted">
                        {currentMission.scope.out.map((item, i) => (
                          <li key={i}>
                            <MathMarkdown content={item} inline />
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* 7. Outcome */}
                <div>
                  <h3 className="mission-section-heading">
                    7. Expected Outcome
                  </h3>
                  <div className="mission-body-copy">
                    <MathMarkdown content={currentMission.outcome} />
                  </div>
                </div>
              </div>

              <div className="mission-sheet-main">
                {/* 3. Start Here */}
                <div>
                  <h3 className="mission-section-heading">
                    3. How to Start
                  </h3>
                  <div className="mission-body-copy">
                    <MathMarkdown content={currentMission.startHere} />
                  </div>
                </div>

                {/* 4. Study Steps */}
                <div>
                  <h3 className="mission-section-heading">
                    4. Study Steps (Checkable during session)
                  </h3>
                  <div className="mission-steps-list">
                    {currentMission.studySteps.map((step, idx) => (
                      <div key={idx} className="mission-step-card">
                        <div className="mission-step-head">
                          <strong>
                            Step {idx + 1}: <MathMarkdown content={step.title} inline />
                          </strong>
                          <span className="mission-step-time font-mono tabular-nums">
                            ~{step.estimateMinutes} min
                          </span>
                        </div>
                        <div className="mission-step-body">
                          <MathMarkdown content={step.body} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. Practice & Test Plan */}
                <div className="mission-phases-grid">
                  <div className="mission-phase-card">
                    <h4 className="mission-phase-heading">5. Practice Phase</h4>
                    <p className="mission-phase-copy">
                      Solve <span className="font-mono tabular-nums">{currentMission.practice.questionCount}</span> topic PYQs at{' '}
                      <span className="font-mono tabular-nums">{currentMission.practice.secondsPerQuestion}</span> seconds per question.
                    </p>
                  </div>

                  <div className="mission-phase-card">
                    <h4 className="mission-phase-heading">6. Timed Test Check</h4>
                    <p className="mission-phase-copy">
                      Complete <span className="font-mono tabular-nums">{currentMission.test.questionCount}</span> test questions. Minimum passing benchmark:{' '}
                      <span className="font-mono tabular-nums">{currentMission.test.passPercent}%</span>.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Smart-Notes Cognitive Layer: SOI Scaffold, Feynman, Traps & Active Recall */}
            <div className="mission-smart-notes">
              <SmartNoteCallout kind="soi" title="SOI Rule Scaffold">
                <div className="mission-soi-field">
                  <strong className="mission-soi-label">Core Claim in Own Words</strong>
                  <MathMarkdown content={smartMeta.soiSummary.coreClaim} />
                </div>
                <div className="mission-soi-field">
                  <strong className="mission-soi-label">Boundary Conditions</strong>
                  <MathMarkdown content={smartMeta.soiSummary.boundaryConditions} />
                </div>
                {connectedLinksContent && (
                  <div className="mission-soi-field">
                    <strong className="mission-soi-label">Connected Concepts</strong>
                    <MathMarkdown content={connectedLinksContent} inline />
                  </div>
                )}
              </SmartNoteCallout>

              <div className="mission-smart-callouts-grid">
                <SmartNoteCallout kind="feynman" title="Feynman Gap-Check (Plain Intuition)">
                  <MathMarkdown content={smartMeta.feynmanIntuition} />
                </SmartNoteCallout>

                <SmartNoteCallout kind="trap" title="Mistake / Trap Warning">
                  <ul className="mission-trap-list">
                    {smartMeta.commonTraps.map((trap, idx) => (
                      <li key={idx}>
                        <MathMarkdown content={trap} inline />
                      </li>
                    ))}
                  </ul>
                </SmartNoteCallout>
              </div>

              <div className="mission-recall-section">
                <h3 className="mission-section-heading">Closed-Book Active Recall</h3>
                <ActiveRecallGroup key={currentMission.id} showToolbar>
                  {smartMeta.recallPrompts.map((rp, idx) => (
                    <ActiveRecall key={idx} label={rp.prompt}>
                      <MathMarkdown content={rp.answer} />
                    </ActiveRecall>
                  ))}
                </ActiveRecallGroup>
              </div>
            </div>

            {/* Par time tightening and Acceptance */}
            <div className="mission-accept-bar">
              <div>
                <label htmlFor="custom-limit" className="mission-limit-label">
                  Target Limit in Minutes (Par:{' '}
                  <span className="font-mono tabular-nums">{currentMission.parMinutes}</span> mins, may tighten, never loosen past par)
                </label>
                <div className="mission-limit-row">
                  <input
                    id="custom-limit"
                    type="number"
                    min="5"
                    max={currentMission.parMinutes}
                    value={limitInputText}
                    onChange={(e) => handleCustomLimitChange(e.target.value)}
                    onBlur={handleCustomLimitBlur}
                    className="mission-limit-input font-mono tabular-nums"
                    {...getFieldValidationProps(limitError, 'custom-limit-error')}
                  />
                  <span className="mission-limit-unit">minutes</span>
                </div>
                <FieldError id="custom-limit-error" error={limitError} />
              </div>

              <Button
                variant="primary"
                disabled={isAccepting}
                onClick={handleAcceptMission}
                className="mission-accept-btn"
              >
                Accept Mission and Start Timer
              </Button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
};
