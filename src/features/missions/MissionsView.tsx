import React, { useState } from 'react';
import { Link, useInRouterContext, useNavigate, useLocation } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getSharedTopicForGateTopic } from '@/domain/exam-tracks';
import { pickTopic } from '@/domain/picker';
import { Button } from '@/ui/Button';
import { NoteTierBadge, TopicStatusBadges } from '@/ui/Badge';
import { StarMarker } from '@/ui/StarMarker';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { KaTeXView } from '@/ui/KaTeXView';
import { ActiveRecall, ActiveRecallGroup } from '@/ui/ActiveRecall';
import { SmartNoteCallout } from '@/ui/SmartNoteCallout';
import { StudyDisclosure } from '@/ui/StudyDisclosure';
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
  const [drawOptionsOpen, setDrawOptionsOpen] = useState(false);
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

  const handleAcceptMission = (stepIndex?: number) => {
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
      sharedTopicId: getSharedTopicForGateTopic(getExamTracksCatalog(), selectedTopic.id) ?? undefined,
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
      goToRoute(stepIndex === undefined ? '/focus' : `/focus#mission-step-${stepIndex + 1}`);
    }, navDelay);
  };

  const activeRun = storageAdapter.getActiveRun();

  return (
    <div className="missions-view" data-selected={Boolean(selectedTopic && currentMission)} data-draw-open={drawOptionsOpen}>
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
            Choose a GATE EC topic or draw one for a timed study session.
          </p>
        </div>

        {selectedTopic && currentMission && (
          <button type="button" className="mission-draw-toggle" aria-expanded={drawOptionsOpen}
            aria-controls="mission-filters mission-draw" onClick={() => setDrawOptionsOpen(!drawOptionsOpen)}>
            Draw options <span aria-hidden="true">{drawOptionsOpen ? '−' : '+'}</span>
          </button>
        )}
        <div className="missions-filters" id="mission-filters">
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
      <div className="mission-draw-section" id="mission-draw">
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
          onClick={() => { setDrawOptionsOpen(false); handleDrawTopic(); }}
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

      {!selectedTopic && !isDrawing && eligibleTopics.length>0 && <section className="mission-choices">
        <h2>Choose a mission</h2>
        <p>Each mission includes a checklist, a timer and a short test.</p>
        {eligibleTopics.slice(0,3).map(topic=>{
          const task=contentLoader.getMission(topic.id);
          return task && <button key={topic.id} onClick={()=>handleSelectTopicFromBridge(topic)}>
            <span>{topic.name}</span><strong>{task.parMinutes} min →</strong>
          </button>;
        })}
        {inRouter && <Link to="/tracker">See all topics →</Link>}
      </section>}

      {/* Mission Card Display */}
      {currentMission && selectedTopic && (() => {
        const smartMeta = getMissionSmartNoteMeta(currentMission, selectedTopic.name);
        const topicSheets = getRevisionSheetsForTopic(selectedTopic.id);
        const sharedId = getSharedTopicForGateTopic(getExamTracksCatalog(),selectedTopic.id);
        const practiceLink = contentLoader.getQuestionsForTopic(selectedTopic.id).length
          ? '/practice?topicId='+encodeURIComponent(selectedTopic.id)
          : '/practice?tab=log'+(sharedId?'&sharedTopic='+encodeURIComponent(sharedId):'');
        const stepWarnings = currentMission.commonTraps?.length
          ? currentMission.commonTraps
          : currentMission.scope.out;
        const resumeSelected = activeRun?.kind === 'mission' && activeRun.topicId === selectedTopic.id;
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
                <TopicStatusBadges tier={syllabus?.subjects.find(s => s.id === selectedTopic.subjectId)?.tier}
                  progress={progressMap[selectedTopic.id]} />
                <NoteTierBadge tier={smartMeta.noteTier} />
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

          </div>

            {/* Par time tightening and Acceptance */}
            <div className="mission-accept-bar">
              <div>
                <label htmlFor="custom-limit" className="mission-limit-label">
                  Target limit in minutes (5–{currentMission.parMinutes})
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
                disabled={isAccepting || Boolean(activeRun && !resumeSelected)}
                onClick={() => resumeSelected ? goToRoute('/focus') : handleAcceptMission()}
                className="mission-accept-btn"
              >
                {resumeSelected ? 'Resume mission' : 'Accept Mission and Start Timer'}
              </Button>
            </div>

          {(inRouter || topicSheets.length > 0) && (
            <div className="mission-sheet-links">
              {inRouter && <Link className="mission-practice-link" to={practiceLink}>Practice this topic</Link>}
              {topicSheets.map((sheet) => (
                <Button key={sheet.id} variant="secondary" className="mission-sheet-btn"
                  onClick={() => goToRoute(`/sheets/${sheet.id}`)}>
                  Open {sheet.title} Sheet
                </Button>
              ))}
            </div>
          )}

          {/* Body Sections (Fibonacci 5:8 Split on >= 768px) */}
          <div className="mission-sheet-body">
            <div className="mission-sheet-grid" data-grid="fibonacci">
              <div className="mission-sheet-aside">
                {smartMeta.rationale && <div>
                  <h3 className="mission-section-heading">
                    1. Why This Topic Is Worth Learning
                  </h3>
                  <div className="mission-body-copy">
                    <MathMarkdown content={smartMeta.rationale} />
                  </div>
                </div>}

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
                      <div key={currentMission.id + '-' + idx} className="mission-step-card">
                        <StudyDisclosure heading="h4" title={
                          <span>Step {idx + 1}: <KaTeXView content={step.title} inline /></span>
                        }>
                          <span className="mission-step-time font-mono tabular-nums">{step.estimateMinutes} min</span>
                          <MathMarkdown content={step.body} />
                          {stepWarnings.length > 0 && (
                            <SmartNoteCallout kind="trap" title={currentMission.commonTraps?.length ? 'Watch for' : 'Outside the mission scope'}>
                              {stepWarnings.map((warning) => (
                                <MathMarkdown key={warning} content={warning} />
                              ))}
                            </SmartNoteCallout>
                          )}
                          <div>
                            <Button
                              variant="secondary"
                              disabled={isAccepting || Boolean(activeRun && !resumeSelected)}
                              onClick={() => {
                                if (resumeSelected) goToRoute(`/focus#mission-step-${idx + 1}`);
                                else handleAcceptMission(idx);
                              }}
                            >
                              {resumeSelected ? 'Resume Focus' : 'Start Focus'}
                            </Button>
                          </div>
                        </StudyDisclosure>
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
                {smartMeta.soiSummary.coreClaim && <div className="mission-soi-field">
                  <strong className="mission-soi-label">Core Claim in Own Words</strong>
                  <MathMarkdown content={smartMeta.soiSummary.coreClaim} />
                </div>}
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


          </div>
        </div>
        );
      })()}
    </div>
  );
};
