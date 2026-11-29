import React, { useState, useEffect } from 'react';
import { contentLoader } from '@/data/content/loader';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { daysRemaining, getLocalTodayDate } from '@/domain/days-remaining';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { Dialog } from '@/ui/Dialog';
import { Tabs } from '@/ui/Tabs';
import { StateBlock } from '@/ui/StateBlock';
import { getPracticePaperSubjectUrl } from '@/data/content/practicepaper-links';
import { StudyPlanPanel } from './StudyPlanPanel';
import { SprintPanel } from './SprintPanel';
import { TestSeriesPanel } from './TestSeriesPanel';
import { BlunderBookPanel } from './BlunderBookPanel';
import { TrajectoryWeightagePanel } from './TrajectoryWeightagePanel';
import './TrackerView.css';
import type {
  BlunderEntry,
  FormulaStatus,
  MockLogEntry,
  SprintTopic,
  TestSeriesEntry,
  TopicProgress,
  TopicProgressStatus,
} from '@/domain/types';

type TrackerTabId =
  | 'syllabus'
  | 'sprint'
  | 'test-series'
  | 'blunders'
  | 'trajectory'
  | 'mocks'
  | 'plan';

export const TrackerView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TrackerTabId>('syllabus');
  const [progressMap, setProgressMap] = useState<Record<string, TopicProgress>>({});
  const [mocks, setMocks] = useState<MockLogEntry[]>([]);
  const [sprintTopics, setSprintTopics] = useState<SprintTopic[]>([]);
  const [testSeries, setTestSeries] = useState<TestSeriesEntry[]>([]);
  const [blunders, setBlunders] = useState<BlunderEntry[]>([]);
  const [tierFilter, setTierFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');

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

  // Reload data
  const reloadData = () => {
    setProgressMap(storageAdapter.getAllProgress());
    setMocks(storageAdapter.getMocks());
    setSprintTopics(storageAdapter.getSprintTopics());
    setTestSeries(storageAdapter.getTestSeries());
    setBlunders(storageAdapter.getBlunders());
  };

  useEffect(() => {
    reloadData();
    return storageAdapter.subscribe(reloadData);
  }, []);

  const syllabus = contentLoader.getSyllabus('gate-ece');
  const subjects = syllabus?.subjects ?? [];
  const topics = syllabus?.topics ?? [];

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
    setIsMockModalOpen(true);
  };

  const closeMockModal = () => {
    setIsMockModalOpen(false);
    setMockError(null);
  };

  const handleSaveMock = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedLabel = mockLabel.trim();
    if (!trimmedLabel) {
      setMockError('Please enter a test label.');
      return;
    }

    const parsedMinutes = mockMinutes.trim() === '' ? Number.NaN : Number(mockMinutes);
    if (!Number.isInteger(parsedMinutes) || parsedMinutes <= 0) {
      setMockError('Minutes must be a positive whole number.');
      return;
    }

    const parsedScore = mockScore.trim() === '' ? Number.NaN : Number(mockScore);
    if (!Number.isFinite(parsedScore)) {
      setMockError('Score obtained must be a finite number.');
      return;
    }

    const parsedMax = mockMax.trim() === '' ? Number.NaN : Number(mockMax);
    if (!Number.isFinite(parsedMax) || parsedMax <= 0) {
      setMockError('Max score must be greater than 0.');
      return;
    }

    const parsedSilly = mockSilly.trim() === '' ? 0 : Number(mockSilly);
    if (!Number.isInteger(parsedSilly) || parsedSilly < 0) {
      setMockError('Silly mistakes must be a non-negative integer.');
      return;
    }

    const parsedConcept = mockConcept.trim() === '' ? 0 : Number(mockConcept);
    if (!Number.isInteger(parsedConcept) || parsedConcept < 0) {
      setMockError('Concept mistakes must be a non-negative integer.');
      return;
    }

    setMockError(null);
    storageAdapter.addMock({
      label: trimmedLabel,
      date: mockDate,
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

  return (
    <div className="tracker-view">
      {/* Top Header */}
      <div className="tracker-header">
        <div>
          <h1 style={{ fontSize: 'var(--font-h1-size)', marginBottom: 'var(--space-1)' }}>
            Syllabus Tracker
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 'var(--font-body-size)' }}>
            11 Subjects and 39 Topics seeded from GATE ECE Syllabus Tracker workbook, plus 40-Day Sprint, 74 Test Series, Blunder Book, and Trajectory KPIs.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="tracker-tabs-wrap">
        <Tabs
          ariaLabel="Tracker sections"
          tabs={[
            { id: 'syllabus', label: 'Syllabus Grid', badge: `${rowTopicsMastered}/39` },
            {
              id: 'sprint',
              label: '40-Day Sprint',
              badge: `${sprintMastered}/${sprintTopics.length || 40}`,
            },
            {
              id: 'test-series',
              label: 'Test Series',
              badge: `${testSeriesCompleted}/${testSeries.length || 74}`,
            },
            { id: 'blunders', label: 'Blunder Book', badge: activeBlundersCount },
            { id: 'trajectory', label: 'Trajectory & Weightages' },
            { id: 'mocks', label: 'Mock Test Log', badge: mocks.length },
            { id: 'plan', label: '30-Day Plan' },
          ]}
          activeTab={activeTab}
          onChange={(tab) => setActiveTab(tab as TrackerTabId)}
        />
      </div>

      {/* Pace and Totals Summary Card */}
      <div
        style={{
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-6)',
          marginBottom: 'var(--space-6)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 'var(--space-5)',
        }}
      >
        <div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Mastery Trajectory</span>
          <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--ink)' }}>
            {rowTopicsMastered} / 39 <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', fontWeight: 400 }}>topics mastered</span>
          </div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>
            {((rowTopicsMastered / 39) * 100).toFixed(1)}% complete
          </span>
        </div>

        <div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Computed Lecture Progress</span>
          <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--green)' }}>
            {rowLecturesDone} / {rowLecturesTotal} <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', fontWeight: 400 }}>lectures</span>
          </div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>
            {remainingLectures} lectures remaining
          </span>
        </div>

        <div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>Required Study Pace</span>
          <div className="tabular-nums" style={{ fontSize: 'var(--font-h2-size)', fontWeight: 600, color: 'var(--green)' }}>
            {requiredPace} <span style={{ fontSize: 'var(--font-small-size)', color: 'var(--muted)', fontWeight: 400 }}>lectures / day</span>
          </div>
          <span style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)' }}>
            Working: {remainingLectures} remaining / {daysLeft} days left
          </span>
        </div>
      </div>

      {/* Discrepancy Notice from Workbook */}
      <div
        style={{
          backgroundColor: 'var(--paper)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-md)',
          padding: 'var(--space-3) var(--space-4)',
          marginBottom: 'var(--space-6)',
          fontSize: 'var(--font-small-size)',
          color: 'var(--muted)',
        }}
      >
        <strong>Note on Source Totals Discrepancy:</strong> The source workbook printed 302 / 632 lectures on its cover tracking sheets, whereas the 39 topic row totals sum to 69 done / 338 total lectures. Polaris displays both transparently and computes pacing strictly from verified topic rows.
        <span style={{ display: 'block', marginTop: 'var(--space-2)' }}>
          <a
            href={getPracticePaperSubjectUrl(null)}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontWeight: 500 }}
          >
            Practice verified GATE ECE PYQs on PracticePaper.in ↗
          </a>
        </span>
      </div>

      {activeTab === 'syllabus' && (
        <div>
          {/* Filters Bar */}
          <div
            style={{
              display: 'flex',
              gap: 'var(--space-4)',
              alignItems: 'center',
              marginBottom: 'var(--space-4)',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <label htmlFor="filter-tier" style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginRight: 'var(--space-2)' }}>
                Tier:
              </label>
              <select
                id="filter-tier"
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                style={{ minHeight: '36px', padding: '4px 8px' }}
              >
                <option value="All">All Tiers</option>
                <option value="Tier 1">Tier 1</option>
                <option value="Tier 2">Tier 2</option>
                <option value="Tier 3">Tier 3</option>
                <option value="Tier 4">Tier 4</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-status" style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginRight: 'var(--space-2)' }}>
                Status:
              </label>
              <select
                id="filter-status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{ minHeight: '36px', padding: '4px 8px' }}
              >
                <option value="All">All Statuses</option>
                <option value="mastered">Mastered</option>
                <option value="in-progress">In Progress</option>
                <option value="not-started">Not Started</option>
              </select>
            </div>

            <Button
              variant="quiet"
              onClick={() => { setTierFilter('All'); setStatusFilter('All'); setSubjectFilter('All'); }}
              style={{ fontSize: 'var(--font-small-size)' }}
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
                      <td style={{ fontWeight: 500 }}>{sub?.name}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{topic.name}</div>
                        {p.notes && (
                          <div style={{ fontSize: 'var(--font-label-size)', color: 'var(--muted)', marginTop: '2px' }}>
                            {p.notes}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                          <input
                            type="number"
                            min="0"
                            max={topic.lectureTotal}
                            value={p.lecturesDone}
                            onChange={(e) => handleUpdateLectures(topic.id, parseInt(e.target.value, 10) || 0)}
                            style={{ width: '60px', minHeight: '36px', padding: '2px 6px' }}
                            aria-label={`Lectures done for ${topic.name}`}
                          />
                          <span>/ {topic.lectureTotal}</span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                          <button
                            onClick={() => handleToggleRevision(topic.id, 'r1')}
                            style={{
                              padding: '2px 6px',
                              borderRadius: '4px',
                              border: '1px solid var(--line)',
                              backgroundColor: p.revisions.r1 ? 'var(--green)' : 'var(--surface)',
                              color: p.revisions.r1 ? 'var(--on-green)' : 'var(--muted)',
                              cursor: 'pointer',
                            }}
                            title="Revision 1"
                          >
                            R1
                          </button>
                          <button
                            onClick={() => handleToggleRevision(topic.id, 'r2')}
                            style={{
                              padding: '2px 6px',
                              borderRadius: '4px',
                              border: '1px solid var(--line)',
                              backgroundColor: p.revisions.r2 ? 'var(--green)' : 'var(--surface)',
                              color: p.revisions.r2 ? 'var(--on-green)' : 'var(--muted)',
                              cursor: 'pointer',
                            }}
                            title="Revision 2"
                          >
                            R2
                          </button>
                          <button
                            onClick={() => handleToggleRevision(topic.id, 'r3')}
                            style={{
                              padding: '2px 6px',
                              borderRadius: '4px',
                              border: '1px solid var(--line)',
                              backgroundColor: p.revisions.r3 ? 'var(--green)' : 'var(--surface)',
                              color: p.revisions.r3 ? 'var(--on-green)' : 'var(--muted)',
                              cursor: 'pointer',
                            }}
                            title="Revision 3"
                          >
                            R3
                          </button>
                        </div>
                      </td>
                      <td>
                        <select
                          value={p.formulaStatus}
                          onChange={(e) => handleUpdateFormula(topic.id, e.target.value as FormulaStatus)}
                          style={{ minHeight: '36px', padding: '2px 6px' }}
                          aria-label={`Formula sheet status for ${topic.name}`}
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Updated">Updated</option>
                        </select>
                      </td>
                      <td>
                        <select
                          value={p.status}
                          onChange={(e) => handleUpdateStatus(topic.id, e.target.value as TopicProgressStatus)}
                          style={{ minHeight: '36px', padding: '2px 6px' }}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
            <h2 style={{ fontSize: 'var(--font-h2-size)', margin: 0 }}>
              Mock Test History and Diagnostics
            </h2>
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
                </tr>
              </thead>
              <tbody>
                {mocks.map((m) => (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 600 }}>{m.label}</td>
                    <td className="tabular-nums">{m.date}</td>
                    <td className="tabular-nums">
                      <strong>{m.score}</strong> / {m.maxScore}
                    </td>
                    <td className="tabular-nums">{m.minutes} mins</td>
                    <td className="tabular-nums" style={{ color: 'var(--wrong-text)' }}>
                      {m.sillyMistakes}
                    </td>
                    <td className="tabular-nums" style={{ color: 'var(--review-text)' }}>
                      {m.conceptMistakes}
                    </td>
                    <td>{m.action || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'sprint' && <SprintPanel sprintTopics={sprintTopics} />}

      {activeTab === 'test-series' && <TestSeriesPanel testSeries={testSeries} />}

      {activeTab === 'blunders' && <BlunderBookPanel blunders={blunders} />}

      {activeTab === 'trajectory' && <TrajectoryWeightagePanel sprintTopics={sprintTopics} />}

      {activeTab === 'plan' && (
        <StudyPlanPanel
          defaultExamDate={effectiveTargetDate}
          topicNames={topics.map((t) => t.name)}
        />
      )}

      {/* Log Mock Test Modal */}
      <Dialog isOpen={isMockModalOpen} onClose={closeMockModal} title="Log New Mock Test">
        <form noValidate onSubmit={handleSaveMock} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {mockError ? (
            <div role="alert" className="tracker-alert">
              {mockError}
            </div>
          ) : null}

          <div>
            <label htmlFor="mock-label" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
              Test Label
            </label>
            <input
              id="mock-label"
              type="text"
              value={mockLabel}
              onChange={(e) => setMockLabel(e.target.value)}
              placeholder="e.g. MT-03 | Subject Test"
              required
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div>
              <label htmlFor="mock-date" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
                Date
              </label>
              <input
                id="mock-date"
                type="date"
                value={mockDate}
                onChange={(e) => setMockDate(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="mock-mins" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
                Minutes
              </label>
              <input
                id="mock-mins"
                type="number"
                value={mockMinutes}
                onChange={(e) => setMockMinutes(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div>
              <label htmlFor="mock-score" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
                Score Obtained
              </label>
              <input
                id="mock-score"
                type="text"
                inputMode="decimal"
                value={mockScore}
                onChange={(e) => setMockScore(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="mock-max" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
                Max Score
              </label>
              <input
                id="mock-max"
                type="number"
                value={mockMax}
                onChange={(e) => setMockMax(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div>
              <label htmlFor="mock-silly" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
                Silly Mistakes (count)
              </label>
              <input
                id="mock-silly"
                type="number"
                value={mockSilly}
                onChange={(e) => setMockSilly(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="mock-concept" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
                Concept Mistakes (count)
              </label>
              <input
                id="mock-concept"
                type="number"
                value={mockConcept}
                onChange={(e) => setMockConcept(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="mock-action" style={{ display: 'block', fontSize: 'var(--font-small-size)', marginBottom: 'var(--space-1)' }}>
              Action Plan / Focus Area
            </label>
            <input
              id="mock-action"
              type="text"
              value={mockAction}
              onChange={(e) => setMockAction(e.target.value)}
              placeholder="e.g. Redo Nyquist stability criteria tests"
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
            <Button type="button" variant="secondary" onClick={closeMockModal}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Entry
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};
