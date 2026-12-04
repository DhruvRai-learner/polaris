import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { daysRemaining, getLocalTodayDate, isValidCalendarDate } from '@/domain/days-remaining';
import { NOTE_TIER_LABELS, NOTE_TIERS, type WikilinkResolutionContext } from '@/domain/smart-notes';
import { Button } from '@/ui/Button';
import { Badge, NoteTierBadge } from '@/ui/Badge';
import { Dialog } from '@/ui/Dialog';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { Tabs } from '@/ui/Tabs';
import { StateBlock } from '@/ui/StateBlock';
import { getPracticePaperSubjectUrl } from '@/data/content/practicepaper-links';
import { StudyPlanPanel } from './StudyPlanPanel';
import { SprintPanel } from './SprintPanel';
import { TestSeriesPanel } from './TestSeriesPanel';
import { BlunderBookPanel } from './BlunderBookPanel';
import { TrajectoryWeightagePanel } from './TrajectoryWeightagePanel';
import { MultiTrackChecklistPanel } from './MultiTrackChecklistPanel';
import { HabitHistoryPanel } from '@/features/habits/HabitHistoryPanel';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getTrackProgressSummary, isValidExamTrackId } from '@/domain/exam-tracks';
import './TrackerView.css';
import type {
  BlunderEntry,
  ExamTrackId,
  FormulaStatus,
  MockLogEntry,
  NoteTier,
  SprintTopic,
  TestSeriesEntry,
  Topic,
  TopicProgress,
  TopicProgressStatus,
} from '@/domain/types';

type TrackerTabId =
  | 'syllabus'
  | 'shared-checklist'
  | 'sprint'
  | 'test-series'
  | 'blunders'
  | 'trajectory'
  | 'mocks'
  | 'plan'
  | 'habits';

const VALID_TRACKER_TABS = new Set<TrackerTabId>([
  'syllabus',
  'shared-checklist',
  'sprint',
  'test-series',
  'blunders',
  'trajectory',
  'mocks',
  'plan',
  'habits',
]);

interface TrackerRouterParams {
  tab: TrackerTabId | null;
  blunderId: string | null;
  exam: ExamTrackId | null;
}

const TrackerRouterSync: React.FC<{
  onParamsChange: (params: TrackerRouterParams) => void;
}> = ({ onParamsChange }) => {
  const location = useLocation();
  const onParamsChangeRef = useRef(onParamsChange);
  onParamsChangeRef.current = onParamsChange;

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const rawTab = searchParams.get('tab');
    const tab = rawTab && VALID_TRACKER_TABS.has(rawTab as TrackerTabId)
      ? (rawTab as TrackerTabId)
      : null;
    const rawBlunderId = searchParams.get('blunderId');
    const blunderId = rawBlunderId && rawBlunderId.trim() ? rawBlunderId.trim() : null;
    const rawExam = searchParams.get('exam');
    const exam = rawExam && isValidExamTrackId(rawExam) ? rawExam : null;
    onParamsChangeRef.current({ tab, blunderId, exam });
  }, [location.key, location.search]);

  return null;
};

interface MockFieldErrors {
  label?: string;
  date?: string;
  mins?: string;
  score?: string;
  max?: string;
  silly?: string;
  concept?: string;
}

export const TrackerView: React.FC = () => {
  const inRouter = useInRouterContext();
  const [activeTab, setActiveTab] = useState<TrackerTabId>('syllabus');
  const [highlightedBlunderId, setHighlightedBlunderId] = useState<string | null>(null);
  const [progressMap, setProgressMap] = useState<Record<string, TopicProgress>>({});
  const [mocks, setMocks] = useState<MockLogEntry[]>([]);
  const [sprintTopics, setSprintTopics] = useState<SprintTopic[]>([]);
  const [testSeries, setTestSeries] = useState<TestSeriesEntry[]>([]);
  const [blunders, setBlunders] = useState<BlunderEntry[]>([]);
  const [trackWorkspace, setTrackWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  const [selectedTrackFromUrl, setSelectedTrackFromUrl] = useState<ExamTrackId | null>(null);
  const [tierFilter, setTierFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');

  // Smart-notes editor modal state
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [draftNoteTier, setDraftNoteTier] = useState<NoteTier>('permanent');
  const [draftCoreClaim, setDraftCoreClaim] = useState('');
  const [draftBoundaryConditions, setDraftBoundaryConditions] = useState('');
  const [draftConnectedConcepts, setDraftConnectedConcepts] = useState('');
  const [draftFeynmanNote, setDraftFeynmanNote] = useState('');

  // Modal for logging mock test
  const [isMockModalOpen, setIsMockModalOpen] = useState(false);
  const [mockLabel, setMockLabel] = useState('');
  const [mockDate, setMockDate] = useState(getLocalTodayDate());
  const [mockScore, setMockScore] = useState('70');
  const [mockMax, setMockMax] = useState('100');
  const [mockMinutes, setMockMinutes] = useState('180');
  const [mockSilly, setMockSilly] = useState('2');
  const [mockConcept, setMockConcept] = useState('3');
  const [mockAction, setMockAction] = useState('');
  const [mockError, setMockError] = useState<string | null>(null);
  const [mockFieldErrors, setMockFieldErrors] = useState<MockFieldErrors>({});

  // Modal for flagging an individual question from a Mock Log row
  const [flagTargetMock, setFlagTargetMock] = useState<MockLogEntry | null>(null);
  const [mockFlagRef, setMockFlagRef] = useState('');
  const [mockFlagExam, setMockFlagExam] = useState<string>('rrb-je');
  const [mockFlagTopic, setMockFlagTopic] = useState<string>('');
  const [mockFlagNote, setMockFlagNote] = useState<string>('');
  const [mockFlagError, setMockFlagError] = useState<string | null>(null);

  const handleRouterParamsChange = useCallback(({ tab, blunderId, exam }: TrackerRouterParams) => {
    if (tab) {
      setActiveTab(tab);
    } else if (blunderId) {
      setActiveTab('blunders');
    }
    if (exam) {
      setSelectedTrackFromUrl(exam);
    }
    setHighlightedBlunderId(blunderId);
  }, []);

  // Reload data
  const reloadData = () => {
    setProgressMap(storageAdapter.getAllProgress());
    setMocks(storageAdapter.getMocks());
    setSprintTopics(storageAdapter.getSprintTopics());
    setTestSeries(storageAdapter.getTestSeries());
    setBlunders(storageAdapter.getBlunders());
    setTrackWorkspace(storageAdapter.getTrackWorkspaceState());
  };

  useEffect(() => {
    reloadData();
    return storageAdapter.subscribe(reloadData);
  }, []);

  const syllabus = contentLoader.getSyllabus('gate-ece');
  const subjects = syllabus?.subjects ?? [];
  const topics = syllabus?.topics ?? [];
  const missions = useMemo(() => contentLoader.getAllMissions(), []);
  const wikilinkContext = useMemo<WikilinkResolutionContext>(
    () => ({
      topics,
      subjects,
      missions,
      blunders,
    }),
    [topics, subjects, missions, blunders],
  );

  // Subject lookup
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  // Row sums calculation
  let rowLecturesDone = 0;
  let rowLecturesTotal = 0;
  let rowTopicsMastered = 0;

  for (const t of topics) {
    const p = progressMap[t.id];
    rowLecturesTotal += t.lectureTotal;
    if (p) {
      rowLecturesDone += p.lecturesDone;
      if (p.status === 'mastered') {
        rowTopicsMastered++;
      }
    }
  }

  // Days remaining and pace calculation
  const target = storageAdapter.getTarget('gate-ece');
  const todayLocal = getLocalTodayDate();
  const effectiveTargetDate = target?.paperDay || target?.date || '2027-02-06';
  const daysLeft = Math.max(1, daysRemaining(todayLocal, effectiveTargetDate));
  const remainingLectures = Math.max(0, rowLecturesTotal - rowLecturesDone);
  const requiredPace = (remainingLectures / daysLeft).toFixed(2);

  // Filter topics
  const filteredTopics = topics.filter((t) => {
    const sub = subjectById.get(t.subjectId);
    const p = progressMap[t.id];

    if (tierFilter !== 'All' && sub?.tier !== tierFilter) return false;
    if (subjectFilter !== 'All' && sub?.name !== subjectFilter) return false;
    if (statusFilter !== 'All') {
      const currentStatus = p?.status ?? 'not-started';
      if (currentStatus !== statusFilter) return false;
    }
    return true;
  });

  const handleUpdateStatus = (topicId: string, newStatus: TopicProgressStatus) => {
    storageAdapter.updateProgress(topicId, { status: newStatus });
  };

  const handleUpdateLectures = (topicId: string, done: number) => {
    storageAdapter.updateProgress(topicId, { lecturesDone: Math.max(0, done) });
  };

  const handleToggleRevision = (topicId: string, round: 'r1' | 'r2' | 'r3') => {
    const existing = progressMap[topicId]?.revisions ?? { r1: false, r2: false, r3: false };
    storageAdapter.updateProgress(topicId, {
      revisions: { ...existing, [round]: !existing[round] },
    });
  };

  const handleUpdateFormula = (topicId: string, status: FormulaStatus) => {
    storageAdapter.updateProgress(topicId, { formulaStatus: status });
  };

  const openNoteModal = (topic: Topic) => {
    const p = progressMap[topic.id];
    setEditingTopic(topic);
    setDraftNoteTier(p?.noteTier ?? 'permanent');
    setDraftCoreClaim(p?.coreClaim || p?.notes || '');
    setDraftBoundaryConditions(p?.boundaryConditions || '');
    setDraftConnectedConcepts(p?.connectedConcepts || '');
    setDraftFeynmanNote(p?.feynmanNote || '');
  };

  const closeNoteModal = () => {
    setEditingTopic(null);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTopic) return;

    const coreClaim = draftCoreClaim.trim();
    const boundaryConditions = draftBoundaryConditions.trim();
    const connectedConcepts = draftConnectedConcepts.trim();
    const feynmanNote = draftFeynmanNote.trim();

    const updated = storageAdapter.updateProgress(editingTopic.id, {
      noteTier: draftNoteTier,
      coreClaim,
      notes: coreClaim,
      boundaryConditions,
      connectedConcepts,
      feynmanNote,
    });
    setProgressMap((prev) => ({
      ...prev,
      [editingTopic.id]: updated,
    }));
    closeNoteModal();
  };

  const openMockModal = () => {
    setMockLabel('');
    setMockDate(getLocalTodayDate());
    setMockScore('70');
    setMockMax('100');
    setMockMinutes('180');
    setMockSilly('2');
    setMockConcept('3');
    setMockAction('');
    setMockError(null);
    setMockFieldErrors({});
    setIsMockModalOpen(true);
  };

  const closeMockModal = () => {
    setIsMockModalOpen(false);
    setMockError(null);
    setMockFieldErrors({});
  };

  const handleSaveMock = (e: React.FormEvent) => {
    e.preventDefault();

    const nextErrors: MockFieldErrors = {};

    const trimmedLabel = mockLabel.trim();
    if (!trimmedLabel) {
      nextErrors.label = 'Please enter a test label.';
    }

    const trimmedDate = mockDate.trim();
    if (!trimmedDate || !isValidCalendarDate(trimmedDate)) {
      nextErrors.date = 'Please enter a valid date (YYYY-MM-DD).';
    }

    const parsedMinutes = mockMinutes.trim() === '' ? Number.NaN : Number(mockMinutes);
    if (!Number.isInteger(parsedMinutes) || parsedMinutes <= 0) {
      nextErrors.mins = 'Minutes must be a positive whole number.';
    }

    const parsedScore = mockScore.trim() === '' ? Number.NaN : Number(mockScore);
    if (!Number.isFinite(parsedScore)) {
      nextErrors.score = 'Score obtained must be a finite number.';
    }

    const parsedMax = mockMax.trim() === '' ? Number.NaN : Number(mockMax);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      nextErrors.max = 'Max score must be greater than 0.';
    }

    const parsedSilly = mockSilly.trim() === '' ? 0 : Number(mockSilly);
    if (!Number.isInteger(parsedSilly) || parsedSilly < 0) {
      nextErrors.silly = 'Silly mistakes must be a non-negative integer.';
    }

    const parsedConcept = mockConcept.trim() === '' ? 0 : Number(mockConcept);
    if (!Number.isInteger(parsedConcept) || parsedConcept < 0) {
      nextErrors.concept = 'Concept mistakes must be a non-negative integer.';
    }

    const firstError =
      nextErrors.label ??
      nextErrors.date ??
      nextErrors.mins ??
      nextErrors.score ??
      nextErrors.max ??
      nextErrors.silly ??
      nextErrors.concept ??
      null;

    if (firstError) {
      setMockFieldErrors(nextErrors);
      setMockError(firstError);
      return;
    }

    setMockFieldErrors({});
    setMockError(null);
    storageAdapter.addMock({
      label: trimmedLabel,
      date: trimmedDate,
      score: parsedScore,
      maxScore: parsedMax,
      minutes: parsedMinutes,
      sillyMistakes: parsedSilly,
      conceptMistakes: parsedConcept,
      action: mockAction.trim(),
    });
    closeMockModal();
    setMockLabel('');
    setMockAction('');
  };

  const sprintMastered = sprintTopics.filter((t) => t.status === 'Mastered').length;
  const testSeriesCompleted = testSeries.filter((t) => t.status === 'Completed').length;
  const activeBlundersCount = blunders.filter((b) => !b.resolved).length;
  const examTracksCatalog = useMemo(() => getExamTracksCatalog(), []);
  const activeChecklistTrack =
    selectedTrackFromUrl ?? trackWorkspace.selectedTracks[0] ?? 'gate-ec';
  const checklistSummary = useMemo(
    () => getTrackProgressSummary(examTracksCatalog, trackWorkspace, activeChecklistTrack),
    [examTracksCatalog, trackWorkspace, activeChecklistTrack],
  );
  const trackerSections = [
    {
      id: 'syllabus',
      group: 'GATE Core',
      label: 'Syllabus Grid',
      badge: `${rowTopicsMastered}/39`,
    },
    {
      id: 'sprint',
      group: 'GATE Core',
      label: '40-Day Sprint',
      badge: `${sprintMastered}/${sprintTopics.length || 40}`,
    },
    {
      id: 'test-series',
      group: 'Tests & Diagnostics',
      label: 'Test Series',
      badge: `${testSeriesCompleted}/${testSeries.length || 74}`,
    },
    {
      id: 'blunders',
      group: 'Tests & Diagnostics',
      label: 'Blunder Book',
      badge: activeBlundersCount,
    },
    {
      id: 'trajectory',
      group: 'Tests & Diagnostics',
      label: 'Trajectory & Weightages',
    },
    {
      id: 'mocks',
      group: 'Plans & Tracks',
      label: 'Mock Test Log',
      badge: mocks.length,
    },
    {
      id: 'plan',
      group: 'Plans & Tracks',
      label: '30-Day Plan',
    },
    {
      id: 'habits',
      group: 'Plans & Tracks',
      label: 'Habits & History',
      badge: trackWorkspace.habits.size > 0 ? trackWorkspace.habits.size : undefined,
    },
    {
      id: 'shared-checklist',
      group: 'Plans & Tracks',
      label: 'Multi-Exam Checklist',
      badge: `${checklistSummary.studiedCount}/${checklistSummary.totalCount}`,
    },
  ];
  const activePanelId = `tracker-panel-${activeTab}`;

  return (
    <div className="tracker-view">
      {inRouter && <TrackerRouterSync onParamsChange={handleRouterParamsChange} />}
      {/* Top Header */}
      <div className="tracker-header">
        <div>
          <h1 className="tracker-page-title">Syllabus Tracker</h1>
          <p className="tracker-page-subtitle">
            11 Subjects and 39 Topics seeded from GATE ECE Syllabus Tracker workbook, plus 7-Track Shared ECE Checklist, 40-Day Sprint, 74 Test Series, Blunder Book, and Trajectory KPIs.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="tracker-tabs-wrap">
        <label className="tracker-mobile-picker">
          <span>Section</span>
          <select
            aria-label="Tracker section"
            className="tracker-control"
            value={activeTab}
            onChange={(e) => setActiveTab(e.target.value as TrackerTabId)}
          >
            {trackerSections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.label}
                {sec.badge !== undefined ? ` (${sec.badge})` : ''}
              </option>
            ))}
          </select>
        </label>
        <Tabs
          ariaLabel="Tracker sections"
          panelId={activePanelId}
          tabs={trackerSections}
          activeTab={activeTab}
          onChange={(tab) => setActiveTab(tab as TrackerTabId)}
        />
      </div>

      {/* Pace and Totals Summary Card */}
      <div className="tracker-summary-strip">
        <div>
          <span className="tracker-kpi-label">Mastery Trajectory</span>
          <div className="tracker-kpi-value tabular-nums">
            {rowTopicsMastered} / 39 <span className="tracker-summary-unit">topics mastered</span>
          </div>
          <span className="tracker-kpi-label tabular-nums">
            {((rowTopicsMastered / 39) * 100).toFixed(1)}% complete
          </span>
        </div>

        <div>
          <span className="tracker-kpi-label">Computed Lecture Progress</span>
          <div className="tracker-kpi-value tracker-summary-accent tabular-nums">
            {rowLecturesDone} / {rowLecturesTotal}{' '}
            <span className="tracker-summary-unit">lectures</span>
          </div>
          <span className="tracker-kpi-label tabular-nums">
            {remainingLectures} lectures remaining
          </span>
        </div>

        <div>
          <span className="tracker-kpi-label">Required Study Pace</span>
          <div className="tracker-kpi-value tracker-summary-accent tabular-nums">
            {requiredPace} <span className="tracker-summary-unit">lectures / day</span>
          </div>
          <span className="tracker-kpi-label tabular-nums">
            Working: {remainingLectures} remaining / {daysLeft} days left
          </span>
        </div>
      </div>

      {/* Discrepancy Notice from Workbook */}
      {/* Calculation Breakdown Disclosure */}
      <div className="tracker-notice-banner">
        <details className="tracker-calc-details">
          <summary>How totals are calculated</summary>
          <p>
            The source workbook printed 302 / 632 lectures on its cover tracking sheets, whereas the
            39 topic row totals sum to 69 done / 338 total lectures. Polaris displays both
            transparently and computes pacing strictly from verified topic rows.
          </p>
        </details>
        <span className="tracker-notice-link-wrap">
          <a
            href={getPracticePaperSubjectUrl(null)}
            target="_blank"
            rel="noopener noreferrer"
            className="tracker-notice-link"
          >
            Practice verified GATE ECE PYQs on PracticePaper.in{'\u00a0'}↗
          </a>
        </span>
      </div>

      {activeTab === 'shared-checklist' && (
        <MultiTrackChecklistPanel
          id={activePanelId}
          role="tabpanel"
          initialExamId={selectedTrackFromUrl ?? undefined}
        />
      )}

      {activeTab === 'syllabus' && (
        <div id={activePanelId} role="tabpanel">
          {/* Filters Bar */}
          <div className="tracker-syllabus-filters">
            <div className="tracker-syllabus-filter-group">
              <label htmlFor="filter-tier" className="tracker-syllabus-filter-label">
                Tier:
              </label>
              <select
                id="filter-tier"
                className="tracker-control tracker-syllabus-filter-select"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
              >
                <option value="All">All Tiers</option>
                <option value="Tier 1">Tier 1</option>
                <option value="Tier 2">Tier 2</option>
                <option value="Tier 3">Tier 3</option>
                <option value="Tier 4">Tier 4</option>
              </select>
            </div>

            <div className="tracker-syllabus-filter-group">
              <label htmlFor="filter-subject" className="tracker-syllabus-filter-label">
                Subject:
              </label>
              <select
                id="filter-subject"
                className="tracker-control tracker-syllabus-filter-select"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
              >
                <option value="All">All subjects</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.name}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="tracker-syllabus-filter-group">
              <label htmlFor="filter-status" className="tracker-syllabus-filter-label">
                Status:
              </label>
              <select
                id="filter-status"
                className="tracker-control tracker-syllabus-filter-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Statuses</option>
                <option value="mastered">Mastered</option>
                <option value="in-progress">In Progress</option>
                <option value="not-started">Not Started</option>
              </select>
            </div>

            <Button
              variant="quiet"
              onClick={() => {
                setTierFilter('All');
                setStatusFilter('All');
                setSubjectFilter('All');
              }}
              className="tracker-clear-filters-btn"
            >
              Clear Filters
            </Button>
          </div>

          {/* Table Grid or Empty State */}
          {filteredTopics.length === 0 ? (
            <StateBlock
              kind="empty"
              title="No topics match your filters"
              body="Try adjusting tier, subject, or completion status filters."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setTierFilter('All');
                    setStatusFilter('All');
                    setSubjectFilter('All');
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>Tier</th>
                    <th>Subject</th>
                    <th>Topic</th>
                    <th>Lectures Done / Total</th>
                    <th>Revisions</th>
                    <th>Formula Sheet</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTopics.map((topic) => {
                    const sub = subjectById.get(topic.subjectId);
                    const p = progressMap[topic.id] ?? {
                      topicId: topic.id,
                      lecturesDone: 0,
                      revisions: { r1: false, r2: false, r3: false },
                      formulaStatus: 'Pending',
                      confidence: 1,
                      status: 'not-started',
                      notes: '',
                      externalPyqAttempted: 0,
                      externalPyqCorrect: 0,
                      updatedAt: '',
                    };

                    return (
                      <tr key={topic.id}>
                        <td>
                          <Badge variant="status">{sub?.tier || 'Tier 1'}</Badge>
                        </td>
                        <td className="tracker-cell-medium">{sub?.name}</td>
                        <td>
                          <div className="tracker-topic-cell">
                            <div className="tracker-topic-head">
                              <div className="tracker-cell-medium">{topic.name}</div>
                              <Button
                                variant="secondary"
                                className="tracker-edit-note-btn"
                                onClick={() => openNoteModal(topic)}
                                title={`Edit smart note for ${topic.name}`}
                              >
                                Edit Note
                              </Button>
                            </div>
                            {(p.noteTier ||
                              (p.coreClaim || p.notes).trim() ||
                              p.boundaryConditions?.trim() ||
                              p.connectedConcepts?.trim() ||
                              p.feynmanNote?.trim()) && (
                                <div className="tracker-topic-smart-note">
                                  {p.noteTier && (
                                    <div className="tracker-topic-tier-row">
                                      <NoteTierBadge tier={p.noteTier} />
                                    </div>
                                  )}
                                  {(p.coreClaim || p.notes).trim() && (
                                    <MathMarkdown
                                      className="tracker-topic-notes"
                                      content={p.coreClaim || p.notes}
                                      wikilinkContext={wikilinkContext}
                                    />
                                  )}
                                  {p.boundaryConditions?.trim() && (
                                    <div className="tracker-topic-meta-block">
                                      <span className="tracker-topic-meta-label">
                                        Boundary Conditions:{' '}
                                      </span>
                                      <MathMarkdown
                                        inline
                                        content={p.boundaryConditions}
                                        wikilinkContext={wikilinkContext}
                                      />
                                    </div>
                                  )}
                                  {p.connectedConcepts?.trim() && (
                                    <div className="tracker-topic-meta-block">
                                      <span className="tracker-topic-meta-label">
                                        Connected Concepts:{' '}
                                      </span>
                                      <MathMarkdown
                                        inline
                                        content={p.connectedConcepts}
                                        wikilinkContext={wikilinkContext}
                                      />
                                    </div>
                                  )}
                                  {p.feynmanNote?.trim() && (
                                    <div className="tracker-topic-meta-block">
                                      <span className="tracker-topic-meta-label">
                                        Feynman Gap-Check:{' '}
                                      </span>
                                      <MathMarkdown
                                        inline
                                        content={p.feynmanNote}
                                        wikilinkContext={wikilinkContext}
                                      />
                                    </div>
                                  )}
                                </div>
                              )}
                          </div>
                        </td>
                        <td className="tabular-nums">
                          <div className="tracker-lectures-cell">
                            <input
                              type="number"
                              min="0"
                              max={topic.lectureTotal}
                              className="tracker-lectures-input tabular-nums"
                              value={p.lecturesDone}
                              onChange={(e) =>
                                handleUpdateLectures(topic.id, parseInt(e.target.value, 10) || 0)
                              }
                              aria-label={`Lectures done for ${topic.name}`}
                            />
                            <span>/ {topic.lectureTotal}</span>
                          </div>
                        </td>
                        <td>
                          <div className="tracker-r-group">
                            <button
                              type="button"
                              className="tracker-r-btn"
                              aria-pressed={p.revisions.r1}
                              onClick={() => handleToggleRevision(topic.id, 'r1')}
                              title="Revision 1"
                            >
                              R1
                            </button>
                            <button
                              type="button"
                              className="tracker-r-btn"
                              aria-pressed={p.revisions.r2}
                              onClick={() => handleToggleRevision(topic.id, 'r2')}
                              title="Revision 2"
                            >
                              R2
                            </button>
                            <button
                              type="button"
                              className="tracker-r-btn"
                              aria-pressed={p.revisions.r3}
                              onClick={() => handleToggleRevision(topic.id, 'r3')}
                              title="Revision 3"
                            >
                              R3
                            </button>
                          </div>
                        </td>
                        <td>
                          <select
                            className="tracker-select-inline"
                            value={p.formulaStatus}
                            onChange={(e) =>
                              handleUpdateFormula(topic.id, e.target.value as FormulaStatus)
                            }
                            aria-label={`Formula sheet status for ${topic.name}`}
                          >
                            <option value="Pending">Pending</option>
                            <option value="In Progress">In Progress</option>
                            <option value="Updated">Updated</option>
                          </select>
                        </td>
                        <td>
                          <select
                            className="tracker-select-inline"
                            value={p.status}
                            onChange={(e) =>
                              handleUpdateStatus(topic.id, e.target.value as TopicProgressStatus)
                            }
                            aria-label={`Topic status for ${topic.name}`}
                          >
                            <option value="not-started">Not Started</option>
                            <option value="in-progress">In Progress</option>
                            <option value="mastered">Mastered</option>
                          </select>
                        </td>
                        <td>
                          <Badge
                            variant={
                              p.status === 'mastered'
                                ? 'verified'
                                : p.status === 'in-progress'
                                  ? 'needs-review'
                                  : 'source-key'
                            }
                          >
                            {p.status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'mocks' && (
        /* Mock Test Log Tab */
        <div>
          <div className="tracker-mocks-head">
            <h2 className="tracker-section-title">Mock Test History and Diagnostics</h2>
            <Button variant="primary" onClick={openMockModal}>
              + Log Mock Test
            </Button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Test Label</th>
                  <th>Date</th>
                  <th>Score / Max</th>
                  <th>Time Spent</th>
                  <th>Silly Mistakes</th>
                  <th>Concept Mistakes</th>
                  <th>Action Plan</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {mocks.map((m) => {
                  const flagCount = [...trackWorkspace.flags.values()].filter(
                    (f) => f.sourceKind === 'mock-log' && f.sourceId === m.id,
                  ).length;
                  return (
                    <tr key={m.id}>
                      <td className="tracker-cell-strong">{m.label}</td>
                      <td className="tabular-nums">{m.date}</td>
                      <td className="tabular-nums">
                        <strong>{m.score}</strong> / {m.maxScore}
                      </td>
                      <td className="tabular-nums">{m.minutes} mins</td>
                      <td className="tabular-nums tracker-silly-cell">{m.sillyMistakes}</td>
                      <td className="tabular-nums tracker-concept-cell">{m.conceptMistakes}</td>
                      <td>{m.action || '-'}</td>
                      <td>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setFlagTargetMock(m);
                            setMockFlagRef('');
                            setMockFlagExam(
                              m.exam ?? selectedTrackFromUrl ?? trackWorkspace.selectedTracks[0] ?? 'gate-ec',
                            );
                            setMockFlagTopic('');
                            setMockFlagNote('');
                            setMockFlagError(null);
                          }}
                        >
                          Flag Q{flagCount > 0 ? ` (${flagCount})` : ''}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sprint' && <SprintPanel sprintTopics={sprintTopics} />}

      {activeTab === 'test-series' && <TestSeriesPanel testSeries={testSeries} />}

      {activeTab === 'blunders' && (
        <BlunderBookPanel
          blunders={blunders}
          highlightedBlunderId={highlightedBlunderId}
          wikilinkContext={wikilinkContext}
        />
      )}

      {activeTab === 'trajectory' && <TrajectoryWeightagePanel sprintTopics={sprintTopics} />}

      {activeTab === 'plan' && (
        <StudyPlanPanel
          defaultExamDate={effectiveTargetDate}
          topicNames={topics.map((t) => t.name)}
        />
      )}

      {activeTab === 'habits' && <HabitHistoryPanel id={activePanelId} role="tabpanel" />}

      {/* Log Mock Test Modal */}
      <Dialog isOpen={isMockModalOpen} onClose={closeMockModal} title="Log New Mock Test">
        <form noValidate onSubmit={handleSaveMock} className="tracker-form">
          {mockError ? (
            <div role="alert" className="tracker-alert">
              {mockError}
            </div>
          ) : null}

          <div>
            <label htmlFor="mock-label" className="tracker-filter-label">
              Test Label
            </label>
            <input
              id="mock-label"
              type="text"
              className="tracker-control"
              value={mockLabel}
              onChange={(e) => {
                setMockLabel(e.target.value);
                setMockFieldErrors((prev) => ({ ...prev, label: undefined }));
              }}
              placeholder="e.g. MT-03 | Subject Test"
              required
              {...getFieldValidationProps(mockFieldErrors.label, 'mock-label-error')}
            />
            <FieldError id="mock-label-error" error={mockFieldErrors.label} />
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="mock-date" className="tracker-filter-label">
                Date
              </label>
              <input
                id="mock-date"
                type="date"
                className="tracker-control tracker-control--mono tabular-nums"
                value={mockDate}
                onChange={(e) => {
                  setMockDate(e.target.value);
                  setMockFieldErrors((prev) => ({ ...prev, date: undefined }));
                }}
                required
                {...getFieldValidationProps(mockFieldErrors.date, 'mock-date-error')}
              />
              <FieldError id="mock-date-error" error={mockFieldErrors.date} />
            </div>
            <div>
              <label htmlFor="mock-mins" className="tracker-filter-label">
                Minutes
              </label>
              <input
                id="mock-mins"
                type="number"
                className="tracker-control tracker-control--mono tabular-nums"
                value={mockMinutes}
                onChange={(e) => {
                  setMockMinutes(e.target.value);
                  setMockFieldErrors((prev) => ({ ...prev, mins: undefined }));
                }}
                {...getFieldValidationProps(mockFieldErrors.mins, 'mock-mins-error')}
              />
              <FieldError id="mock-mins-error" error={mockFieldErrors.mins} />
            </div>
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="mock-score" className="tracker-filter-label">
                Score Obtained
              </label>
              <input
                id="mock-score"
                type="text"
                inputMode="decimal"
                className="tracker-control tracker-control--mono tabular-nums"
                value={mockScore}
                onChange={(e) => {
                  setMockScore(e.target.value);
                  setMockFieldErrors((prev) => ({ ...prev, score: undefined }));
                }}
                required
                {...getFieldValidationProps(mockFieldErrors.score, 'mock-score-error')}
              />
              <FieldError id="mock-score-error" error={mockFieldErrors.score} />
            </div>
            <div>
              <label htmlFor="mock-max" className="tracker-filter-label">
                Max Score
              </label>
              <input
                id="mock-max"
                type="number"
                className="tracker-control tracker-control--mono tabular-nums"
                value={mockMax}
                onChange={(e) => {
                  setMockMax(e.target.value);
                  setMockFieldErrors((prev) => ({ ...prev, max: undefined }));
                }}
                required
                {...getFieldValidationProps(mockFieldErrors.max, 'mock-max-error')}
              />
              <FieldError id="mock-max-error" error={mockFieldErrors.max} />
            </div>
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="mock-silly" className="tracker-filter-label">
                Silly Mistakes (count)
              </label>
              <input
                id="mock-silly"
                type="number"
                className="tracker-control tracker-control--mono tabular-nums"
                value={mockSilly}
                onChange={(e) => {
                  setMockSilly(e.target.value);
                  setMockFieldErrors((prev) => ({ ...prev, silly: undefined }));
                }}
                {...getFieldValidationProps(mockFieldErrors.silly, 'mock-silly-error')}
              />
              <FieldError id="mock-silly-error" error={mockFieldErrors.silly} />
            </div>
            <div>
              <label htmlFor="mock-concept" className="tracker-filter-label">
                Concept Mistakes (count)
              </label>
              <input
                id="mock-concept"
                type="number"
                className="tracker-control tracker-control--mono tabular-nums"
                value={mockConcept}
                onChange={(e) => {
                  setMockConcept(e.target.value);
                  setMockFieldErrors((prev) => ({ ...prev, concept: undefined }));
                }}
                {...getFieldValidationProps(mockFieldErrors.concept, 'mock-concept-error')}
              />
              <FieldError id="mock-concept-error" error={mockFieldErrors.concept} />
            </div>
          </div>

          <div>
            <label htmlFor="mock-action" className="tracker-filter-label">
              Action Plan / Focus Area
            </label>
            <input
              id="mock-action"
              type="text"
              className="tracker-control"
              value={mockAction}
              onChange={(e) => setMockAction(e.target.value)}
              placeholder="e.g. Redo Nyquist stability criteria tests"
            />
          </div>

          <div className="tracker-form-actions">
            <Button type="button" variant="secondary" onClick={closeMockModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Entry
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Flag Question From Mock Modal */}
      <Dialog
        isOpen={Boolean(flagTargetMock)}
        onClose={() => {
          setFlagTargetMock(null);
          setMockFlagError(null);
        }}
        title={flagTargetMock ? `Flag Question · ${flagTargetMock.label}` : 'Flag Mock Question'}
      >
        <form
          noValidate
          className="tracker-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!flagTargetMock) return;
            try {
              storageAdapter.addQuestionFlag({
                sourceKind: 'mock-log',
                sourceId: flagTargetMock.id,
                sourceLabel: flagTargetMock.label,
                exam: mockFlagExam ? (mockFlagExam as ExamTrackId) : null,
                topic: mockFlagTopic || undefined,
                questionRef: mockFlagRef,
                note: mockFlagNote,
              });
              setFlagTargetMock(null);
              setMockFlagRef('');
              setMockFlagNote('');
              setMockFlagError(null);
            } catch (err) {
              setMockFlagError(err instanceof Error ? err.message : 'Unable to save mock flag.');
            }
          }}
        >
          <div>
            <label htmlFor="mock-flag-ref" className="tracker-filter-label">
              Question Reference
            </label>
            <input
              id="mock-flag-ref"
              type="text"
              className="tracker-control"
              placeholder="e.g. Q7 or Sec B Q12"
              value={mockFlagRef}
              onChange={(e) => {
                setMockFlagRef(e.target.value);
                setMockFlagError(null);
              }}
              {...getFieldValidationProps(mockFlagError ?? undefined, 'mock-flag-ref-err')}
            />
            <FieldError id="mock-flag-ref-err" error={mockFlagError ?? undefined} />
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="mock-flag-exam" className="tracker-filter-label">
                Exam Track
              </label>
              <select
                id="mock-flag-exam"
                className="tracker-control"
                value={mockFlagExam}
                onChange={(e) => setMockFlagExam(e.target.value)}
              >
                <option value="">Exam unassigned</option>
                {examTracksCatalog.tracks.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mock-flag-topic" className="tracker-filter-label">
                Topic (Optional)
              </label>
              <select
                id="mock-flag-topic"
                className="tracker-control"
                value={mockFlagTopic}
                onChange={(e) => setMockFlagTopic(e.target.value)}
              >
                <option value="">Any / Mixed topics</option>
                {[...trackWorkspace.topics.values()]
                  .filter((topic) => !topic.isHidden)
                  .map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mock-flag-note" className="tracker-filter-label">
              Flag Note (Optional)
            </label>
            <input
              id="mock-flag-note"
              type="text"
              className="tracker-control"
              placeholder="Trap, boundary condition, or retry note"
              value={mockFlagNote}
              onChange={(e) => setMockFlagNote(e.target.value)}
            />
          </div>

          <div className="tracker-form-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setFlagTargetMock(null);
                setMockFlagError(null);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Mock Flag
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Topic Smart Note Modal */}
      <Dialog
        isOpen={editingTopic !== null}
        onClose={closeNoteModal}
        title={editingTopic ? `Edit Smart Note: ${editingTopic.name}` : 'Edit Smart Note'}
      >
        <form noValidate onSubmit={handleSaveNote} className="tracker-form">
          <div>
            <label htmlFor="tracker-note-tier" className="tracker-filter-label">
              Note Tier
            </label>
            <select
              id="tracker-note-tier"
              className="tracker-control"
              value={draftNoteTier}
              onChange={(e) => setDraftNoteTier(e.target.value as NoteTier)}
            >
              {NOTE_TIERS.map((tier) => (
                <option key={tier} value={tier}>
                  {NOTE_TIER_LABELS[tier]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tracker-core-claim" className="tracker-filter-label">
              Core Claim in Own Words
            </label>
            <textarea
              id="tracker-core-claim"
              rows={3}
              className="tracker-control tracker-note-textarea"
              value={draftCoreClaim}
              onChange={(e) => setDraftCoreClaim(e.target.value)}
              placeholder="Summarize the core idea, equation, or theorem in your own words"
            />
          </div>

          <div>
            <label htmlFor="tracker-boundary-conditions" className="tracker-filter-label">
              Boundary Conditions
            </label>
            <textarea
              id="tracker-boundary-conditions"
              rows={2}
              className="tracker-control tracker-note-textarea"
              value={draftBoundaryConditions}
              onChange={(e) => setDraftBoundaryConditions(e.target.value)}
              placeholder="State validity limits, sign conventions, or where the rule breaks"
            />
          </div>

          <div>
            <label htmlFor="tracker-connected-concepts" className="tracker-filter-label">
              Connected Concepts
            </label>
            <input
              id="tracker-connected-concepts"
              type="text"
              className="tracker-control"
              value={draftConnectedConcepts}
              onChange={(e) => setDraftConnectedConcepts(e.target.value)}
              placeholder="e.g. [[networks-kcl-kvl-theorems]]"
            />
          </div>

          <div>
            <label htmlFor="tracker-feynman-note" className="tracker-filter-label">
              Feynman Gap-Check
            </label>
            <textarea
              id="tracker-feynman-note"
              rows={2}
              className="tracker-control tracker-note-textarea"
              value={draftFeynmanNote}
              onChange={(e) => setDraftFeynmanNote(e.target.value)}
              placeholder="Explain the intuition in plain words to expose hidden gaps"
            />
          </div>

          <div className="tracker-form-actions">
            <Button type="button" variant="secondary" onClick={closeNoteModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" className="tracker-save-note-btn">
              Save Note
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};
