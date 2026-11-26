import React, { useState } from 'react';
import { useInRouterContext, useNavigate, useLocation } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { pickTopic } from '@/domain/picker';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { StarMarker } from '@/ui/StarMarker';
import type { Mission, Topic } from '@/domain/types';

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

export const MissionsView: React.FC = () => {
  const inRouter = useInRouterContext();
  const navigateRef = React.useRef<((to: string) => void) | null>(null);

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
  const [starAnimate, setStarAnimate] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const isAcceptingRef = React.useRef(false);

  const syllabus = contentLoader.getSyllabus('gate-ece');
  const allTopics = syllabus?.topics ?? [];
  const progressMap = storageAdapter.getAllProgress();

  const isMastered = (topicId: string) => progressMap[topicId]?.status === 'mastered';
  const eligibleTopics = allTopics.filter((t) => includeMastered || !isMastered(t.id));

  const handleSelectTopicFromBridge = React.useCallback((topic: Topic) => {
    setSelectedTopic(topic);
    const mission = contentLoader.getMission(topic.id);
    setCurrentMission(mission);
    setCustomMinutes(mission?.parMinutes ?? 45);
  }, []);

  const handleDrawTopic = () => {
    if (eligibleTopics.length === 0) return;

    setIsDrawing(true);
    setIsSettling(false);

    // Check reduced motion
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
        setCustomMinutes(mission?.parMinutes ?? 45);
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

  const handleAcceptMission = () => {
    if (!currentMission || !selectedTopic || isAccepting || isAcceptingRef.current) return;
    if (storageAdapter.getActiveRun()) return;

    isAcceptingRef.current = true;
    setIsAccepting(true);

    setStarAnimate(true);

    const now = new Date();
    const limitMins = customMinutes ?? currentMission.parMinutes;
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
      parMinutes: currentMission.parMinutes,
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

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
          <h1 style={{ fontSize: 'var(--font-h1-size)', marginBottom: 'var(--space-1)' }}>
            Missions
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
            Draw a syllabus topic, commit to its par time, and finish the mission run.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              fontSize: 'var(--font-small-size)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={includeMastered}
              onChange={(e) => setIncludeMastered(e.target.checked)}
              style={{ width: '18px', height: '18px', minHeight: 'auto' }}
            />
            Include Mastered Topics for Revision
          </label>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              fontSize: 'var(--font-small-size)',
              cursor: 'pointer',
              color: isWeighted ? 'var(--gold-text)' : 'var(--ink)',
              fontWeight: isWeighted ? 600 : 400,
            }}
          >
            <input
              type="checkbox"
              checked={isWeighted}
              onChange={(e) => setIsWeighted(e.target.checked)}
              style={{ width: '18px', height: '18px', minHeight: 'auto' }}
            />
            Bias toward low-confidence or high-weightage topics
          </label>
        </div>
      </div>

      {activeRun && activeRun.kind === 'mission' && (
        <div
          className={`mission-card ${isDrawing ? 'mission-card--drawing' : ''}`}
          style={{
            backgroundColor: 'var(--sage)',
            border: '1px solid var(--green)',
            borderRadius: 'var(--radius-md)',
            padding: 'var(--space-4)',
            marginBottom: 'var(--space-6)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <strong>Active mission session in progress!</strong>
            <p style={{ margin: 0, fontSize: 'var(--font-small-size)', color: 'var(--ink)' }}>
              A mission run is currently counting down.
            </p>
          </div>
          <Button variant="primary" onClick={() => goToRoute('/focus')}>
            Resume Active Session
          </Button>
        </div>
      )}

      {/* Draw Section */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          textAlign: 'center',
        }}
      >
        <p style={{ color: 'var(--muted)', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-4)' }}>
          Eligible Topics in Pool: <strong>{eligibleTopics.length}</strong> of {allTopics.length}
          {isWeighted && (
            <span style={{ marginLeft: 'var(--space-2)', color: 'var(--gold-text)', fontWeight: 600 }}>
              · Weighted Mode Active (Prioritizing low confidence & core tiers)
            </span>
          )}
        </p>

        <Button
          variant="primary"
          onClick={handleDrawTopic}
          disabled={isDrawing || eligibleTopics.length === 0}
          style={{ minHeight: '52px', padding: '0 var(--space-8)', fontSize: '18px' }}
        >
          {isDrawing ? 'Drawing Topic Reel...' : selectedTopic ? 'Redraw Another Topic' : 'Draw a Topic'}
        </Button>

        {eligibleTopics.length === 0 && (
          <p style={{ color: 'var(--muted)', marginTop: 'var(--space-4)' }}>
            No topics left in the pool. Include mastered topics to revise?
          </p>
        )}
      </div>

      {/* Mission Card Display */}
      {currentMission && selectedTopic && (
        <div
          className={`mission-card ${isDrawing ? 'mission-card--drawing' : ''} ${isSettling ? 'mission-card--settling' : ''}`.trim()}
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lift)',
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: 'var(--space-6)',
              borderBottom: '1px solid var(--line)',
              backgroundColor: 'var(--surface)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 'var(--space-4)',
                marginBottom: 'var(--space-3)',
              }}
            >
              <div>
                <span
                  style={{
                    fontSize: 'var(--font-label-size)',
                    color: 'var(--muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                  }}
                >
                  Topic Mission
                </span>
                <h2 style={{ fontSize: 'var(--font-h2-size)', margin: 'var(--space-1) 0' }}>
                  {selectedTopic.name}
                </h2>
              </div>

              {currentMission.reviewStatus === 'draft' && (
                <Badge variant="draft">Draft, not reviewed</Badge>
              )}
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                <StarMarker size={18} animate={starAnimate} />
                <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--gold-text)', fontWeight: 600 }}>
                  Par Time: {currentMission.parMinutes} mins
                </span>
              </div>

              <span style={{ color: 'var(--line)' }}>|</span>

              <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                Practice: {currentMission.practice.questionCount} PYQs · Test: {currentMission.test.questionCount} Questions (Pass: {currentMission.test.passPercent}%)
              </span>
            </div>
          </div>

          {/* Body Sections */}
          <div style={{ padding: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
            {/* 1. Why */}
            <div>
              <h3 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-2)', color: 'var(--green)' }}>
                1. Why This Topic Is Worth Learning
              </h3>
              <p style={{ color: 'var(--ink)' }}>{currentMission.why}</p>
            </div>

            {/* 2. Scope */}
            <div>
              <h3 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-2)', color: 'var(--green)' }}>
                2. Scope: In and Out for GATE ECE
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-4)' }}>
                <div style={{ padding: 'var(--space-4)', backgroundColor: 'var(--sage)', borderRadius: 'var(--radius-md)' }}>
                  <strong style={{ display: 'block', marginBottom: 'var(--space-2)', color: 'var(--ink)' }}>In Scope</strong>
                  <ul style={{ paddingLeft: 'var(--space-5)', margin: 0, color: 'var(--ink)' }}>
                    {currentMission.scope.in.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div style={{ padding: 'var(--space-4)', backgroundColor: 'var(--paper)', borderRadius: 'var(--radius-md)', border: '1px solid var(--line)' }}>
                  <strong style={{ display: 'block', marginBottom: 'var(--space-2)', color: 'var(--muted)' }}>Out of Scope</strong>
                  <ul style={{ paddingLeft: 'var(--space-5)', margin: 0, color: 'var(--muted)' }}>
                    {currentMission.scope.out.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* 3. Start Here */}
            <div>
              <h3 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-2)', color: 'var(--green)' }}>
                3. How to Start
              </h3>
              <p style={{ color: 'var(--ink)' }}>{currentMission.startHere}</p>
            </div>

            {/* 4. Study Steps */}
            <div>
              <h3 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-2)', color: 'var(--green)' }}>
                4. Study Steps (Checkable during session)
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {currentMission.studySteps.map((step, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: 'var(--space-4)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--surface)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-1)' }}>
                      <strong>Step {idx + 1}: {step.title}</strong>
                      <span className="tabular-nums" style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                        ~{step.estimateMinutes} min
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                      {step.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Practice & Test Plan */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-4)' }}>
              <div style={{ padding: 'var(--space-4)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' }}>
                <h4 style={{ fontSize: 'var(--font-body-size)', color: 'var(--green)', marginBottom: 'var(--space-2)' }}>
                  5. Practice Phase
                </h4>
                <p style={{ margin: 0, fontSize: 'var(--font-small-size)' }}>
                  Solve {currentMission.practice.questionCount} topic PYQs at {currentMission.practice.secondsPerQuestion} seconds per question.
                </p>
              </div>

              <div style={{ padding: 'var(--space-4)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' }}>
                <h4 style={{ fontSize: 'var(--font-body-size)', color: 'var(--green)', marginBottom: 'var(--space-2)' }}>
                  6. Timed Test Check
                </h4>
                <p style={{ margin: 0, fontSize: 'var(--font-small-size)' }}>
                  Complete {currentMission.test.questionCount} test questions. Minimum passing benchmark: {currentMission.test.passPercent}%.
                </p>
              </div>
            </div>

            {/* 7. Outcome */}
            <div>
              <h3 style={{ fontSize: 'var(--font-h3-size)', marginBottom: 'var(--space-2)', color: 'var(--green)' }}>
                7. Expected Outcome
              </h3>
              <p style={{ color: 'var(--ink)' }}>{currentMission.outcome}</p>
            </div>

            {/* Par time tightening and Acceptance */}
            <div
              style={{
                borderTop: '1px solid var(--line)',
                paddingTop: 'var(--space-6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 'var(--space-4)',
              }}
            >
              <div>
                <label
                  htmlFor="custom-limit"
                  style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}
                >
                  Target Limit in Minutes (Par: {currentMission.parMinutes} mins, may tighten, never loosen past par)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <input
                    id="custom-limit"
                    type="number"
                    min="5"
                    max={currentMission.parMinutes}
                    value={customMinutes ?? currentMission.parMinutes}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!isNaN(val)) {
                        // Prevent loosening past par
                        setCustomMinutes(Math.min(currentMission.parMinutes, Math.max(5, val)));
                      }
                    }}
                    style={{ width: '100px' }}
                  />
                  <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)' }}>
                    minutes
                  </span>
                </div>
              </div>

              <Button
                variant="primary"
                disabled={isAccepting}
                onClick={handleAcceptMission}
                style={{ minHeight: '48px', padding: '0 var(--space-6)' }}
              >
                Accept Mission and Start Timer
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
