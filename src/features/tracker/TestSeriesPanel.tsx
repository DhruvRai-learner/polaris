import React, { useMemo, useState } from 'react';
import { getLocalTodayDate } from '@/domain/days-remaining';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type {
  TestSeriesCategory,
  TestSeriesEntry,
  TestSeriesProvider,
  TestSeriesStatus,
} from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import './TrackerView.css';

interface TestSeriesPanelProps {
  testSeries: readonly TestSeriesEntry[];
}

interface TestLogFieldErrors {
  marks?: string;
  timeTaken?: string;
  silly?: string;
  conceptual?: string;
}

type SeriesFilter = TestSeriesProvider | 'ALL';

const MADE_EASY_CATEGORIES: readonly { category: TestSeriesCategory; durationLabel: string }[] = [
  { category: 'Demo Test', durationLabel: '180m' },
  { category: 'Topic-wise', durationLabel: '45m' },
  { category: 'Subject-wise', durationLabel: '90m' },
  { category: 'Full Subject', durationLabel: '180m' },
  { category: 'Mock Test', durationLabel: '180m' },
];

const NPTEL_CATEGORIES: readonly { category: TestSeriesCategory; durationLabel: string }[] = [
  { category: 'NPTEL Test', durationLabel: '180m' },
  { category: 'Assigned Test', durationLabel: '90m' },
];

const STATUS_OPTIONS: readonly TestSeriesStatus[] = ['Not Started', 'In Progress', 'Completed'];

export const TestSeriesPanel: React.FC<TestSeriesPanelProps> = ({ testSeries }) => {
  const [activeSeries, setActiveSeries] = useState<SeriesFilter>('Made Easy');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | TestSeriesCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TestSeriesStatus>('ALL');
  const [search, setSearch] = useState('');

  // Score logging modal state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<TestSeriesStatus>('Completed');
  const [draftDate, setDraftDate] = useState('');
  const [draftMarks, setDraftMarks] = useState('');
  const [draftTimeTaken, setDraftTimeTaken] = useState('');
  const [draftSilly, setDraftSilly] = useState('0');
  const [draftConceptual, setDraftConceptual] = useState('0');
  const [draftAction, setDraftAction] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<TestLogFieldErrors>({});

  const madeEasyCount = useMemo(
    () => testSeries.filter((t) => t.series === 'Made Easy').length,
    [testSeries],
  );
  const nptelCount = useMemo(
    () => testSeries.filter((t) => t.series === 'NPTEL').length,
    [testSeries],
  );

  const activeSeriesEntries = useMemo(() => {
    if (activeSeries === 'ALL') return testSeries;
    return testSeries.filter((t) => t.series === activeSeries);
  }, [testSeries, activeSeries]);

  const activeCategories = useMemo(() => {
    if (activeSeries === 'Made Easy') return MADE_EASY_CATEGORIES;
    if (activeSeries === 'NPTEL') return NPTEL_CATEGORIES;
    return [...MADE_EASY_CATEGORIES, ...NPTEL_CATEGORIES];
  }, [activeSeries]);

  const readinessBars = useMemo(() => {
    return activeCategories.map(({ category, durationLabel }) => {
      const items = activeSeriesEntries.filter((t) => t.category === category);
      const total = items.length;
      const done = items.filter((t) => t.status === 'Completed').length;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return {
        category,
        durationLabel,
        done,
        total,
        pct,
      };
    });
  }, [activeCategories, activeSeriesEntries]);

  const kpis = useMemo(() => {
    const completed = activeSeriesEntries.filter((t) => t.status === 'Completed').length;
    const scored = activeSeriesEntries.filter((t) => t.marks !== null && t.maxMarks > 0);
    const sillySum = activeSeriesEntries.reduce((sum, t) => sum + t.silly, 0);
    const conceptualSum = activeSeriesEntries.reduce((sum, t) => sum + t.conceptual, 0);

    let accuracyText = 'No tests logged';
    if (scored.length > 0) {
      const avgPct =
        scored.reduce((sum, t) => sum + ((t.marks ?? 0) / t.maxMarks) * 100, 0) / scored.length;
      accuracyText = `${avgPct.toFixed(1)}% (${scored.length} logged)`;
    }

    return {
      completed,
      total: activeSeriesEntries.length,
      accuracyText,
      sillySum,
      conceptualSum,
    };
  }, [activeSeriesEntries]);

  const filteredEntries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeSeriesEntries.filter((t) => {
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (query) {
        const hit =
          t.id.toLowerCase().includes(query) ||
          t.title.toLowerCase().includes(query) ||
          t.category.toLowerCase().includes(query) ||
          t.action.toLowerCase().includes(query) ||
          t.date.toLowerCase().includes(query);
        if (!hit) return false;
      }
      return true;
    });
  }, [activeSeriesEntries, categoryFilter, statusFilter, search]);

  const handleSelectSeries = (series: SeriesFilter) => {
    setActiveSeries(series);
    setCategoryFilter('ALL');
  };

  const clearFilters = () => {
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
    setSearch('');
  };

  const openLogModal = (entry: TestSeriesEntry) => {
    setEditingId(entry.id);
    setDraftStatus(entry.status === 'Not Started' ? 'Completed' : entry.status);
    setDraftDate(entry.date || getLocalTodayDate());
    setDraftMarks(entry.marks !== null ? String(entry.marks) : '');
    setDraftTimeTaken(entry.timeTaken !== null ? String(entry.timeTaken) : String(entry.mins));
    setDraftSilly(String(entry.silly));
    setDraftConceptual(String(entry.conceptual));
    setDraftAction(entry.action);
    setFormError(null);
    setFormFieldErrors({});
  };

  const closeLogModal = () => {
    setEditingId(null);
    setFormError(null);
    setFormFieldErrors({});
  };

  const selectedEntry = useMemo(
    () => (editingId ? testSeries.find((t) => t.id === editingId) ?? null : null),
    [editingId, testSeries],
  );

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEntry) return;

    const nextFieldErrors: TestLogFieldErrors = {};

    let parsedMarks: number | null = null;
    if (draftMarks.trim() !== '') {
      const n = Number(draftMarks);
      if (!Number.isFinite(n)) {
        nextFieldErrors.marks = 'Marks obtained must be a finite number.';
      } else if (n < -33) {
        nextFieldErrors.marks = 'Marks obtained cannot be below -33.';
      } else if (n > selectedEntry.maxMarks) {
        nextFieldErrors.marks = `Marks obtained cannot exceed maximum marks (${selectedEntry.maxMarks}).`;
      } else {
        parsedMarks = n;
      }
    }

    let parsedTime: number | null = null;
    if (draftTimeTaken.trim() !== '') {
      const n = Number(draftTimeTaken);
      if (!Number.isFinite(n) || n < 0) {
        nextFieldErrors.timeTaken = 'Time taken must be a finite non-negative number.';
      } else {
        parsedTime = n;
      }
    }

    const parsedSilly = draftSilly.trim() === '' ? 0 : Number(draftSilly);
    if (!Number.isInteger(parsedSilly) || parsedSilly < 0) {
      nextFieldErrors.silly = 'Silly error count must be a non-negative integer.';
    }

    const parsedConceptual = draftConceptual.trim() === '' ? 0 : Number(draftConceptual);
    if (!Number.isInteger(parsedConceptual) || parsedConceptual < 0) {
      nextFieldErrors.conceptual = 'Conceptual error count must be a non-negative integer.';
    }

    const firstFieldError =
      nextFieldErrors.marks ??
      nextFieldErrors.timeTaken ??
      nextFieldErrors.silly ??
      nextFieldErrors.conceptual ??
      null;

    if (firstFieldError) {
      setFormFieldErrors(nextFieldErrors);
      setFormError(firstFieldError);
      return;
    }

    try {
      setFormFieldErrors({});
      setFormError(null);
      storageAdapter.updateTestSeriesEntry(selectedEntry.id, {
        status: draftStatus,
        date: draftDate.trim(),
        marks: parsedMarks,
        timeTaken: parsedTime,
        silly: parsedSilly,
        conceptual: parsedConceptual,
        action: draftAction.trim(),
      });
      closeLogModal();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save test log.');
    }
  };

  return (
    <div className="tracker-panel">
      {/* Header & Provider Switcher */}
      <div className="tracker-section-head">
        <div>
          <h2 className="tracker-section-title">74 Test Series Tracker</h2>
          <p className="tracker-section-subtitle tabular-nums">
            Made Easy ({madeEasyCount} Primary) and NPTEL ({nptelCount} Least Priority) test logs.
          </p>
        </div>

        <div className="tracker-preset-row" role="group" aria-label="Test series provider">
          <button
            type="button"
            className="tracker-pill-btn tabular-nums"
            aria-pressed={activeSeries === 'Made Easy'}
            onClick={() => handleSelectSeries('Made Easy')}
          >
            Made Easy ({madeEasyCount})
          </button>
          <button
            type="button"
            className="tracker-pill-btn tabular-nums"
            aria-pressed={activeSeries === 'NPTEL'}
            onClick={() => handleSelectSeries('NPTEL')}
          >
            NPTEL ({nptelCount})
          </button>
          <button
            type="button"
            className="tracker-pill-btn tabular-nums"
            aria-pressed={activeSeries === 'ALL'}
            onClick={() => handleSelectSeries('ALL')}
          >
            All Series ({testSeries.length})
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="tracker-telemetry-strip">
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">Completed</span>
          <span className="tracker-telemetry-value tabular-nums">
            {kpis.completed} / {kpis.total}
          </span>
        </div>
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">Average Accuracy</span>
          <span className="tracker-telemetry-value tabular-nums">{kpis.accuracyText}</span>
        </div>
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">Mistakes Logged</span>
          <span className="tracker-telemetry-value tabular-nums">
            {kpis.sillySum} Silly, {kpis.conceptualSum} Conceptual
          </span>
        </div>
      </div>

      {/* Category Readiness Bars */}
      <div className="tracker-readiness-grid">
        {readinessBars.map((bar) => (
          <button
            key={bar.category}
            type="button"
            className="tracker-readiness-card"
            aria-pressed={categoryFilter === bar.category}
            onClick={() =>
              setCategoryFilter((prev) => (prev === bar.category ? 'ALL' : bar.category))
            }
          >
            <div className="tracker-readiness-head">
              <span>
                {bar.category} ({bar.durationLabel})
              </span>
              <span className="tracker-readiness-meta tabular-nums">
                {bar.done} / {bar.total} ({bar.pct}%)
              </span>
            </div>
            <div className="tracker-progress-track">
              <div
                className="tracker-progress-fill"
                style={{ width: `${bar.pct}%` }}
                role="progressbar"
                aria-valuenow={bar.pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${bar.category} readiness`}
              />
            </div>
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="tracker-toolbar">
        <div className="tracker-filter-field tracker-filter-field--wide">
          <label htmlFor="test-series-search" className="tracker-filter-label">
            Search tests
          </label>
          <input
            id="test-series-search"
            type="text"
            className="tracker-control"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, title, category, or action"
          />
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="test-series-category" className="tracker-filter-label">
            Category
          </label>
          <select
            id="test-series-category"
            className="tracker-control"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'ALL' | TestSeriesCategory)
            }
          >
            <option value="ALL">All Categories</option>
            {activeCategories.map((c) => (
              <option key={c.category} value={c.category}>
                {c.category}
              </option>
            ))}
          </select>
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="test-series-status" className="tracker-filter-label">
            Status
          </label>
          <select
            id="test-series-status"
            className="tracker-control"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TestSeriesStatus)}
          >
            <option value="ALL">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <Button variant="quiet" onClick={clearFilters}>
          Clear Filters
        </Button>
      </div>

      {filteredEntries.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No tests match your filters"
          body="Try clearing search, category, or status filters."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Title & Availability</th>
                <th scope="col">Category</th>
                <th scope="col">Specs</th>
                <th scope="col">Status</th>
                <th scope="col">Score</th>
                <th scope="col">Mistakes</th>
                <th scope="col">Blunder Action</th>
                <th scope="col">Log</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.map((t) => (
                <tr key={t.id}>
                  <td className="tabular-nums tracker-cell-strong tracker-cell-nowrap">
                    {t.id}
                  </td>
                  <td className="tracker-col-topic">
                    <div className="tracker-test-title">{t.title}</div>
                    {t.availability ? (
                      <div className="tracker-test-availability">{t.availability}</div>
                    ) : null}
                  </td>
                  <td>
                    <Badge variant={t.state === 'Upcoming' ? 'draft' : 'status'}>
                      {t.category}
                    </Badge>
                  </td>
                  <td className="tabular-nums tracker-cell-nowrap">
                    {t.mins}m / {t.maxMarks}M{t.qs !== null ? ` (${t.qs}Q)` : ''}
                  </td>
                  <td>
                    <Badge
                      variant={
                        t.status === 'Completed'
                          ? 'verified'
                          : t.status === 'In Progress'
                          ? 'needs-review'
                          : 'source-key'
                      }
                    >
                      {t.status}
                    </Badge>
                  </td>
                  <td className="tabular-nums tracker-cell-nowrap">
                    {t.marks !== null ? `${t.marks} / ${t.maxMarks}` : 'Not logged'}
                  </td>
                  <td className="tabular-nums tracker-cell-nowrap">
                    {t.silly}S / {t.conceptual}C
                  </td>
                  <td className="tracker-col-action">{t.action || '-'}</td>
                  <td>
                    <Button
                      variant="secondary"
                      onClick={() => openLogModal(t)}
                      aria-label={`Log Score for ${t.id}`}
                    >
                      Log Score
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        isOpen={selectedEntry !== null}
        onClose={closeLogModal}
        title={selectedEntry ? `Log Score: ${selectedEntry.id}` : 'Log Test Score'}
      >
        {selectedEntry ? (
          <form noValidate className="tracker-form" onSubmit={handleLogSubmit}>
            <div className="tracker-modal-meta">
              {selectedEntry.title} ({selectedEntry.series}, {selectedEntry.mins} mins, max{' '}
              {selectedEntry.maxMarks} marks)
            </div>

            {formError ? (
              <div role="alert" className="tracker-alert">
                {formError}
              </div>
            ) : null}

            <div className="tracker-form-row">
              <div>
                <label htmlFor="test-log-status" className="tracker-filter-label">
                  Status
                </label>
                <select
                  id="test-log-status"
                  className="tracker-control"
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as TestSeriesStatus)}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="test-log-date" className="tracker-filter-label">
                  Date
                </label>
                <input
                  id="test-log-date"
                  type="date"
                  className="tracker-control tracker-control--mono tabular-nums"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                />
              </div>
            </div>

            <div className="tracker-form-row">
              <div>
                <label htmlFor="test-log-marks" className="tracker-filter-label">
                  Marks Obtained (-33 to {selectedEntry.maxMarks})
                </label>
                <input
                  id="test-log-marks"
                  type="number"
                  step="0.25"
                  className="tracker-control tracker-control--mono tabular-nums"
                  value={draftMarks}
                  onChange={(e) => {
                    setDraftMarks(e.target.value);
                    setFormFieldErrors((prev) => ({ ...prev, marks: undefined }));
                  }}
                  placeholder="Leave blank if unattempted"
                  {...getFieldValidationProps(formFieldErrors.marks, 'test-log-marks-error')}
                />
                <FieldError id="test-log-marks-error" error={formFieldErrors.marks} />
              </div>
              <div>
                <label htmlFor="test-log-time" className="tracker-filter-label">
                  Time Taken (mins)
                </label>
                <input
                  id="test-log-time"
                  type="number"
                  min={0}
                  className="tracker-control tracker-control--mono tabular-nums"
                  value={draftTimeTaken}
                  onChange={(e) => {
                    setDraftTimeTaken(e.target.value);
                    setFormFieldErrors((prev) => ({ ...prev, timeTaken: undefined }));
                  }}
                  {...getFieldValidationProps(formFieldErrors.timeTaken, 'test-log-time-error')}
                />
                <FieldError id="test-log-time-error" error={formFieldErrors.timeTaken} />
              </div>
            </div>

            <div className="tracker-form-row">
              <div>
                <label htmlFor="test-log-silly" className="tracker-filter-label">
                  Silly Errors
                </label>
                <input
                  id="test-log-silly"
                  type="number"
                  min={0}
                  step={1}
                  className="tracker-control tracker-control--mono tabular-nums"
                  value={draftSilly}
                  onChange={(e) => {
                    setDraftSilly(e.target.value);
                    setFormFieldErrors((prev) => ({ ...prev, silly: undefined }));
                  }}
                  {...getFieldValidationProps(formFieldErrors.silly, 'test-log-silly-error')}
                />
                <FieldError id="test-log-silly-error" error={formFieldErrors.silly} />
              </div>
              <div>
                <label htmlFor="test-log-conceptual" className="tracker-filter-label">
                  Conceptual Errors
                </label>
                <input
                  id="test-log-conceptual"
                  type="number"
                  min={0}
                  step={1}
                  className="tracker-control tracker-control--mono tabular-nums"
                  value={draftConceptual}
                  onChange={(e) => {
                    setDraftConceptual(e.target.value);
                    setFormFieldErrors((prev) => ({ ...prev, conceptual: undefined }));
                  }}
                  {...getFieldValidationProps(formFieldErrors.conceptual, 'test-log-conceptual-error')}
                />
                <FieldError id="test-log-conceptual-error" error={formFieldErrors.conceptual} />
              </div>
            </div>

            <div>
              <label htmlFor="test-log-action" className="tracker-filter-label">
                Blunder Action Note
              </label>
              <textarea
                id="test-log-action"
                rows={3}
                className="tracker-control"
                value={draftAction}
                onChange={(e) => setDraftAction(e.target.value)}
                placeholder="Write concrete remediation action for Blunder Book"
              />
            </div>

            <div className="tracker-form-actions">
              <Button type="button" variant="secondary" onClick={closeLogModal}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Test Log
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </div>
  );
};
