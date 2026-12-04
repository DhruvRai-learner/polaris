import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SUBJECT_WEIGHTAGES } from '@/domain/gate-tracker-data';
import { storageAdapter } from '@/data/storage/storage-adapter';
import type { FormulaStatus, SprintStatus, SprintTier, SprintTopic } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import './TrackerView.css';

interface SprintPanelProps {
  sprintTopics: readonly SprintTopic[];
}

interface SprintFieldErrors {
  done?: string;
  total?: string;
  cor?: string;
  att?: string;
}

interface InlineNumberInputProps {
  value: number;
  ariaLabel: string;
  onCommit: (nextValue: number) => boolean;
}

const InlineNumberInput: React.FC<InlineNumberInputProps> = ({ value, ariaLabel, onCommit }) => {
  const [draft, setDraft] = useState(() => String(value));
  const [isEditing, setIsEditing] = useState(false);
  const hasPendingEditRef = useRef(false);

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
      hasPendingEditRef.current = false;
    }
  }, [value, isEditing]);

  const commitDraft = () => {
    hasPendingEditRef.current = false;
    setIsEditing(false);

    const trimmed = draft.trim();
    const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
    const ok = onCommit(parsed);
    if (!ok) {
      setDraft(String(value));
    }
  };

  return (
    <input
      type="number"
      min={0}
      className="tracker-num-input tabular-nums"
      value={draft}
      onFocus={() => setIsEditing(true)}
      onChange={(e) => {
        setIsEditing(true);
        hasPendingEditRef.current = true;
        setDraft(e.target.value);
      }}
      onBlur={() => {
        setIsEditing(false);
        if (hasPendingEditRef.current) {
          commitDraft();
        } else {
          setDraft(String(value));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitDraft();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          hasPendingEditRef.current = false;
          setIsEditing(false);
          setDraft(String(value));
        }
      }}
      aria-label={ariaLabel}
    />
  );
};

type SprintPreset = 'all' | 'pending' | 'has-notes' | 'mastered';

const TIER_OPTIONS: readonly SprintTier[] = ['Tier 1', 'Tier 2', 'Tier 3', 'Tier 4'];
const STATUS_OPTIONS: readonly SprintStatus[] = ['Not Started', 'In Progress', 'Mastered'];
const FORMULA_OPTIONS: readonly FormulaStatus[] = ['Pending', 'In Progress', 'Updated'];

function matchesSearch(topic: SprintTopic, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  const dayMatch = /^day\s*(\d+)$/i.exec(query);
  if (dayMatch) {
    return topic.day === Number(dayMatch[1]);
  }

  const dayLabel = `day ${topic.day}`;
  return (
    topic.topic.toLowerCase().includes(query) ||
    topic.subject.toLowerCase().includes(query) ||
    topic.note.toLowerCase().includes(query) ||
    topic.tier.toLowerCase().includes(query) ||
    dayLabel.includes(query)
  );
}

export const SprintPanel: React.FC<SprintPanelProps> = ({ sprintTopics }) => {
  const [tierFilter, setTierFilter] = useState<'ALL' | SprintTier>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SprintStatus>('ALL');
  const [preset, setPreset] = useState<SprintPreset>('all');
  const [search, setSearch] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Edit dialog state
  const [editingDay, setEditingDay] = useState<number | null>(null);
  const [draftTopic, setDraftTopic] = useState('');
  const [draftDone, setDraftDone] = useState('0');
  const [draftTotal, setDraftTotal] = useState('0');
  const [draftAtt, setDraftAtt] = useState('0');
  const [draftCor, setDraftCor] = useState('0');
  const [draftR1, setDraftR1] = useState(false);
  const [draftR2, setDraftR2] = useState(false);
  const [draftR3, setDraftR3] = useState(false);
  const [draftFormula, setDraftFormula] = useState<FormulaStatus>('Pending');
  const [draftStatus, setDraftStatus] = useState<SprintStatus>('Not Started');
  const [draftNote, setDraftNote] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalFieldErrors, setModalFieldErrors] = useState<SprintFieldErrors>({});

  const subjectOptions = useMemo(() => {
    const seen = new Set<string>(SUBJECT_WEIGHTAGES.map((s) => s.subject));
    for (const t of sprintTopics) {
      seen.add(t.subject);
    }
    return Array.from(seen);
  }, [sprintTopics]);

  const filteredTopics = useMemo(() => {
    return sprintTopics.filter((t) => {
      if (tierFilter !== 'ALL' && t.tier !== tierFilter) return false;
      if (subjectFilter !== 'ALL' && t.subject !== subjectFilter) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (preset === 'pending' && t.status === 'Mastered') return false;
      if (preset === 'has-notes' && t.note.trim().length === 0) return false;
      if (preset === 'mastered' && t.status !== 'Mastered') return false;
      if (!matchesSearch(t, search)) return false;
      return true;
    });
  }, [sprintTopics, tierFilter, subjectFilter, statusFilter, preset, search]);

  const telemetry = useMemo(() => {
    let mastered = 0;
    let inProgress = 0;
    let doneSum = 0;
    let totalSum = 0;
    let formulaUpdated = 0;
    let pyqAtt = 0;
    let pyqCor = 0;

    for (const t of sprintTopics) {
      if (t.status === 'Mastered') mastered += 1;
      if (t.status === 'In Progress') inProgress += 1;
      doneSum += t.done;
      totalSum += t.total;
      if (t.formula === 'Updated') formulaUpdated += 1;
      pyqAtt += t.att;
      pyqCor += t.cor;
    }

    const lecturePct = totalSum > 0 ? Math.round((doneSum / totalSum) * 100) : 0;
    const pyqPct = pyqAtt > 0 ? ((pyqCor / pyqAtt) * 100).toFixed(1) : '0.0';

    return {
      mastered,
      inProgress,
      doneSum,
      totalSum,
      lecturePct,
      formulaUpdated,
      pyqAtt,
      pyqCor,
      pyqPct,
    };
  }, [sprintTopics]);

  const clearFilters = () => {
    setTierFilter('ALL');
    setSubjectFilter('ALL');
    setStatusFilter('ALL');
    setPreset('all');
    setSearch('');
  };

  const applyInlineUpdate = (day: number, patch: Partial<Omit<SprintTopic, 'day'>>): boolean => {
    try {
      setInlineError(null);
      storageAdapter.updateSprintTopic(day, patch);
      return true;
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : 'Unable to update sprint topic.');
      return false;
    }
  };

  const openEditDialog = (t: SprintTopic) => {
    setEditingDay(t.day);
    setDraftTopic(t.topic);
    setDraftDone(String(t.done));
    setDraftTotal(String(t.total));
    setDraftAtt(String(t.att));
    setDraftCor(String(t.cor));
    setDraftR1(t.r1);
    setDraftR2(t.r2);
    setDraftR3(t.r3);
    setDraftFormula(t.formula);
    setDraftStatus(t.status);
    setDraftNote(t.note);
    setModalError(null);
    setModalFieldErrors({});
  };

  const closeEditDialog = () => {
    setEditingDay(null);
    setModalError(null);
    setModalFieldErrors({});
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingDay === null) return;

    const doneVal = draftDone.trim() === '' ? 0 : Number(draftDone);
    const totalVal = draftTotal.trim() === '' ? 0 : Number(draftTotal);
    const attVal = draftAtt.trim() === '' ? 0 : Number(draftAtt);
    const corVal = draftCor.trim() === '' ? 0 : Number(draftCor);

    const nextFieldErrors: SprintFieldErrors = {};
    if (!Number.isInteger(doneVal) || doneVal < 0) {
      nextFieldErrors.done = 'Lectures done must be a non-negative integer.';
    }
    if (!Number.isInteger(totalVal) || totalVal < 0) {
      nextFieldErrors.total = 'Total lectures must be a non-negative integer.';
    }
    if (!Number.isInteger(attVal) || attVal < 0) {
      nextFieldErrors.att = 'PYQs attempted must be a non-negative integer.';
    }
    if (!Number.isInteger(corVal) || corVal < 0) {
      nextFieldErrors.cor = 'PYQs correct must be a non-negative integer.';
    } else if (Number.isInteger(attVal) && attVal >= 0 && corVal > attVal) {
      nextFieldErrors.cor = 'PYQs correct cannot exceed PYQs attempted.';
      nextFieldErrors.att = 'PYQs attempted must be at least PYQs correct.';
    }

    const firstFieldError =
      nextFieldErrors.done ??
      nextFieldErrors.total ??
      nextFieldErrors.cor ??
      nextFieldErrors.att ??
      null;

    if (firstFieldError) {
      setModalFieldErrors(nextFieldErrors);
      setModalError(firstFieldError);
      return;
    }

    try {
      setModalFieldErrors({});
      setModalError(null);
      storageAdapter.updateSprintTopic(editingDay, {
        topic: draftTopic.trim() || `Day ${editingDay}`,
        done: doneVal,
        total: totalVal,
        att: attVal,
        cor: corVal,
        r1: draftR1,
        r2: draftR2,
        r3: draftR3,
        formula: draftFormula,
        status: draftStatus,
        note: draftNote.trim(),
      });
      setInlineError(null);
      closeEditDialog();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save topic changes.');
    }
  };

  const editingEntry = useMemo(
    () => (editingDay !== null ? sprintTopics.find((t) => t.day === editingDay) ?? null : null),
    [editingDay, sprintTopics],
  );

  return (
    <div className="tracker-panel">
      <div className="tracker-section-head">
        <div>
          <h2 className="tracker-section-title">40-Day Sprint Plan</h2>
          <p className="tracker-section-subtitle tabular-nums">
            Showing {filteredTopics.length} of {sprintTopics.length} topics across Tiers 1 to 4.
          </p>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <div className="tracker-telemetry-strip">
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">Mastered</span>
          <span className="tracker-telemetry-value tabular-nums">
            {telemetry.mastered} / {sprintTopics.length}
          </span>
        </div>
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">In Progress</span>
          <span className="tracker-telemetry-value tabular-nums">{telemetry.inProgress}</span>
        </div>
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">Lectures Done</span>
          <span className="tracker-telemetry-value tabular-nums">
            {telemetry.doneSum} / {telemetry.totalSum} ({telemetry.lecturePct}%)
          </span>
        </div>
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">Formula Sheets Updated</span>
          <span className="tracker-telemetry-value tabular-nums">{telemetry.formulaUpdated}</span>
        </div>
        <div className="tracker-telemetry-item">
          <span className="tracker-kpi-label">PYQ Accuracy</span>
          <span className="tracker-telemetry-value tabular-nums">
            {telemetry.pyqPct}% ({telemetry.pyqCor}/{telemetry.pyqAtt})
          </span>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="tracker-toolbar">
        <div className="tracker-filter-field tracker-filter-field--wide">
          <label htmlFor="sprint-search" className="tracker-filter-label">
            Search
          </label>
          <input
            id="sprint-search"
            type="text"
            className="tracker-control"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Topic, subject, note, or Day 16"
          />
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="sprint-filter-tier" className="tracker-filter-label">
            Tier
          </label>
          <select
            id="sprint-filter-tier"
            className="tracker-control"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as 'ALL' | SprintTier)}
          >
            <option value="ALL">All Tiers</option>
            {TIER_OPTIONS.map((tier) => (
              <option key={tier} value={tier}>
                {tier}
              </option>
            ))}
          </select>
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="sprint-filter-subject" className="tracker-filter-label">
            Subject
          </label>
          <select
            id="sprint-filter-subject"
            className="tracker-control"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
          >
            <option value="ALL">All Subjects</option>
            {subjectOptions.map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </div>

        <div className="tracker-filter-field">
          <label htmlFor="sprint-filter-status" className="tracker-filter-label">
            Status
          </label>
          <select
            id="sprint-filter-status"
            className="tracker-control"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | SprintStatus)}
          >
            <option value="ALL">All Statuses</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="tracker-preset-row">
        <button
          type="button"
          className="tracker-pill-btn"
          aria-pressed={preset === 'all'}
          onClick={() => setPreset('all')}
        >
          All ({sprintTopics.length})
        </button>
        <button
          type="button"
          className="tracker-pill-btn"
          aria-pressed={preset === 'pending'}
          onClick={() => setPreset('pending')}
        >
          Pending Only
        </button>
        <button
          type="button"
          className="tracker-pill-btn"
          aria-pressed={preset === 'has-notes'}
          onClick={() => setPreset('has-notes')}
        >
          Has Notes
        </button>
        <button
          type="button"
          className="tracker-pill-btn"
          aria-pressed={preset === 'mastered'}
          onClick={() => setPreset('mastered')}
        >
          Mastered
        </button>
        <Button variant="quiet" onClick={clearFilters}>
          Clear Filters
        </Button>
      </div>

      {inlineError ? (
        <div role="alert" className="tracker-alert">
          {inlineError}
        </div>
      ) : null}

      {filteredTopics.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No sprint topics match your filters"
          body="Adjust Tier, Subject, Status, or Search filters to view matching sprint days."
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
                <th scope="col">Day</th>
                <th scope="col">Tier</th>
                <th scope="col">Subject</th>
                <th scope="col">Topic</th>
                <th scope="col">PP</th>
                <th scope="col">Lectures</th>
                <th scope="col">PYQs (Cor / Att)</th>
                <th scope="col">Revisions</th>
                <th scope="col">Formula</th>
                <th scope="col">Status</th>
                <th scope="col">Blunder Note</th>
                <th scope="col">Edit</th>
              </tr>
            </thead>
            <tbody>
              {filteredTopics.map((t) => {
                const pyqAcc = t.att > 0 ? ((t.cor / t.att) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={t.day}>
                    <td className="tabular-nums tracker-cell-strong tracker-cell-nowrap">
                      Day {t.day}
                    </td>
                    <td>
                      <Badge variant="status">{t.tier}</Badge>
                    </td>
                    <td className="tracker-col-subject">{t.subject}</td>
                    <td className="tracker-col-topic">{t.topic}</td>
                    <td>
                      <label className="tracker-check-hit">
                        <input
                          type="checkbox"
                          checked={t.pp}
                          onChange={(e) => applyInlineUpdate(t.day, { pp: e.target.checked })}
                          aria-label={`PracticePaper PYQ completed for Day ${t.day}`}
                        />
                      </label>
                    </td>
                    <td className="tabular-nums">
                      <div className="tracker-inline-pair">
                        <InlineNumberInput
                          value={t.done}
                          ariaLabel={`Lectures done for Day ${t.day}`}
                          onCommit={(next) => applyInlineUpdate(t.day, { done: next })}
                        />
                        <span>/</span>
                        <InlineNumberInput
                          value={t.total}
                          ariaLabel={`Total lectures for Day ${t.day}`}
                          onCommit={(next) => applyInlineUpdate(t.day, { total: next })}
                        />
                      </div>
                    </td>
                    <td className="tabular-nums">
                      <div className="tracker-inline-pair">
                        <InlineNumberInput
                          value={t.cor}
                          ariaLabel={`PYQs correct for Day ${t.day}`}
                          onCommit={(next) => applyInlineUpdate(t.day, { cor: next })}
                        />
                        <span>/</span>
                        <InlineNumberInput
                          value={t.att}
                          ariaLabel={`PYQs attempted for Day ${t.day}`}
                          onCommit={(next) => applyInlineUpdate(t.day, { att: next })}
                        />
                        <span className="tracker-pyq-pct">({pyqAcc}%)</span>
                      </div>
                    </td>
                    <td>
                      <div className="tracker-r-group">
                        <button
                          type="button"
                          className="tracker-r-btn"
                          aria-pressed={t.r1}
                          aria-label={`Revision 1 for Day ${t.day}`}
                          onClick={() => applyInlineUpdate(t.day, { r1: !t.r1 })}
                        >
                          R1
                        </button>
                        <button
                          type="button"
                          className="tracker-r-btn"
                          aria-pressed={t.r2}
                          aria-label={`Revision 2 for Day ${t.day}`}
                          onClick={() => applyInlineUpdate(t.day, { r2: !t.r2 })}
                        >
                          R2
                        </button>
                        <button
                          type="button"
                          className="tracker-r-btn"
                          aria-pressed={t.r3}
                          aria-label={`Revision 3 for Day ${t.day}`}
                          onClick={() => applyInlineUpdate(t.day, { r3: !t.r3 })}
                        >
                          R3
                        </button>
                      </div>
                    </td>
                    <td>
                      <select
                        className="tracker-select-inline"
                        value={t.formula}
                        onChange={(e) =>
                          applyInlineUpdate(t.day, { formula: e.target.value as FormulaStatus })
                        }
                        aria-label={`Formula sheet status for Day ${t.day}`}
                      >
                        {FORMULA_OPTIONS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        className="tracker-select-inline"
                        value={t.status}
                        onChange={(e) =>
                          applyInlineUpdate(t.day, { status: e.target.value as SprintStatus })
                        }
                        aria-label={`Status for Day ${t.day}`}
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="tracker-note-input"
                        value={t.note}
                        onChange={(e) => {
                          const val = e.target.value;
                          applyInlineUpdate(t.day, { note: val.trim() === '' ? '' : val });
                        }}
                        onBlur={(e) => {
                          const trimmed = e.target.value.trim();
                          if (trimmed !== e.target.value) {
                            applyInlineUpdate(t.day, { note: trimmed });
                          }
                        }}
                        placeholder="Add blunder note"
                        aria-label={`Blunder note for Day ${t.day}`}
                      />
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        onClick={() => openEditDialog(t)}
                        aria-label={`Edit Day ${t.day}`}
                      >
                        Edit
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog
        isOpen={editingEntry !== null}
        onClose={closeEditDialog}
        title={editingEntry ? `Edit Day ${editingEntry.day}: ${editingEntry.subject}` : 'Edit Sprint Topic'}
      >
        <form noValidate className="tracker-form" onSubmit={handleEditSubmit}>
          {modalError ? (
            <div role="alert" className="tracker-alert">
              {modalError}
            </div>
          ) : null}

          <div>
            <label htmlFor="sprint-edit-topic" className="tracker-filter-label">
              Topic Title
            </label>
            <input
              id="sprint-edit-topic"
              type="text"
              className="tracker-control"
              value={draftTopic}
              onChange={(e) => setDraftTopic(e.target.value)}
            />
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="sprint-edit-done" className="tracker-filter-label">
                Lectures Done
              </label>
              <input
                id="sprint-edit-done"
                type="number"
                min={0}
                className="tracker-control tracker-control--mono tabular-nums"
                value={draftDone}
                onChange={(e) => {
                  setDraftDone(e.target.value);
                  setModalFieldErrors((prev) => ({ ...prev, done: undefined }));
                }}
                {...getFieldValidationProps(modalFieldErrors.done, 'sprint-edit-done-error')}
              />
              <FieldError id="sprint-edit-done-error" error={modalFieldErrors.done} />
            </div>
            <div>
              <label htmlFor="sprint-edit-total" className="tracker-filter-label">
                Total Lectures
              </label>
              <input
                id="sprint-edit-total"
                type="number"
                min={0}
                className="tracker-control tracker-control--mono tabular-nums"
                value={draftTotal}
                onChange={(e) => {
                  setDraftTotal(e.target.value);
                  setModalFieldErrors((prev) => ({ ...prev, total: undefined }));
                }}
                {...getFieldValidationProps(modalFieldErrors.total, 'sprint-edit-total-error')}
              />
              <FieldError id="sprint-edit-total-error" error={modalFieldErrors.total} />
            </div>
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="sprint-edit-cor" className="tracker-filter-label">
                PYQs Correct
              </label>
              <input
                id="sprint-edit-cor"
                type="number"
                min={0}
                className="tracker-control tracker-control--mono tabular-nums"
                value={draftCor}
                onChange={(e) => {
                  setDraftCor(e.target.value);
                  setModalFieldErrors((prev) => ({ ...prev, cor: undefined, att: undefined }));
                }}
                {...getFieldValidationProps(modalFieldErrors.cor, 'sprint-edit-cor-error')}
              />
              <FieldError id="sprint-edit-cor-error" error={modalFieldErrors.cor} />
            </div>
            <div>
              <label htmlFor="sprint-edit-att" className="tracker-filter-label">
                PYQs Attempted
              </label>
              <input
                id="sprint-edit-att"
                type="number"
                min={0}
                className="tracker-control tracker-control--mono tabular-nums"
                value={draftAtt}
                onChange={(e) => {
                  setDraftAtt(e.target.value);
                  setModalFieldErrors((prev) => ({ ...prev, cor: undefined, att: undefined }));
                }}
                {...getFieldValidationProps(modalFieldErrors.att, 'sprint-edit-att-error')}
              />
              <FieldError id="sprint-edit-att-error" error={modalFieldErrors.att} />
            </div>
          </div>

          <div className="tracker-form-row">
            <div>
              <label htmlFor="sprint-edit-formula" className="tracker-filter-label">
                Formula Sheet
              </label>
              <select
                id="sprint-edit-formula"
                className="tracker-control"
                value={draftFormula}
                onChange={(e) => setDraftFormula(e.target.value as FormulaStatus)}
              >
                {FORMULA_OPTIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sprint-edit-status" className="tracker-filter-label">
                Status
              </label>
              <select
                id="sprint-edit-status"
                className="tracker-control"
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as SprintStatus)}
              >
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="tracker-filter-label">Revision Passes</span>
            <div className="tracker-r-group">
              <button
                type="button"
                className="tracker-r-btn"
                aria-pressed={draftR1}
                onClick={() => setDraftR1((v) => !v)}
              >
                R1
              </button>
              <button
                type="button"
                className="tracker-r-btn"
                aria-pressed={draftR2}
                onClick={() => setDraftR2((v) => !v)}
              >
                R2
              </button>
              <button
                type="button"
                className="tracker-r-btn"
                aria-pressed={draftR3}
                onClick={() => setDraftR3((v) => !v)}
              >
                R3
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="sprint-edit-note" className="tracker-filter-label">
              Blunder Book Note
            </label>
            <textarea
              id="sprint-edit-note"
              rows={3}
              className="tracker-control"
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder="Mistake pattern or formula reminder"
            />
          </div>

          <div className="tracker-form-actions">
            <Button type="button" variant="secondary" onClick={closeEditDialog}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Changes
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};
