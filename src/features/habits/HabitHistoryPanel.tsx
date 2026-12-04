import React, { useEffect, useMemo, useState } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate, isValidCalendarDate } from '@/domain/days-remaining';
import { getExamTrackMeta } from '@/domain/exam-tracks';
import {
  EVERY_DAY_WEEKDAYS,
  RETRIEVAL_STUDY_URL,
  STARTER_HABIT_TEMPLATES,
  WEEKDAY_SHORT_LABELS,
  evaluateHabitDay,
  evaluateProgressiveOverload,
  formatScheduleSummary,
  listScheduledDueDates,
} from '@/domain/habits';
import { addDaysToIsoDate, weekdayOfIsoDate } from '@/domain/study-planner';
import type { ExamTrackId, HabitDefinition, HabitScheduleMode, WeekdayIndex } from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { FieldError } from '@/ui/FieldError';
import { StateBlock } from '@/ui/StateBlock';
import { HabitCreationModal } from './HabitCreationModal';
import './HabitHistoryPanel.css';

interface HabitHistoryPanelProps {
  id?: string;
  role?: string;
}

const WEEKDAY_ORDER: readonly WeekdayIndex[] = [1, 2, 3, 4, 5, 6, 0];

export const HabitHistoryPanel: React.FC<HabitHistoryPanelProps> = ({ id, role }) => {
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [workspace, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  const todayLocal = getLocalTodayDate();
  const [selectedDate, setSelectedDate] = useState<string>(() => todayLocal);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [practiceFormHabitId, setPracticeFormHabitId] = useState<string | null>(null);
  const [practiceExam, setPracticeExam] = useState<ExamTrackId>(
    () => workspace.selectedTracks[0] ?? 'gate-ec',
  );
  const [practiceCountRaw, setPracticeCountRaw] = useState('5');
  const [practiceCorrectRaw, setPracticeCorrectRaw] = useState('');
  const [practiceLabel, setPracticeLabel] = useState('Outside question practice');
  const [practiceError, setPracticeError] = useState<string | null>(null);

  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editScheduleMode, setEditScheduleMode] = useState<HabitScheduleMode>('study-plan');
  const [editCustomWeekdays, setEditCustomWeekdays] = useState<WeekdayIndex[]>([1, 2, 3, 4, 5]);
  const [editEffectiveFrom, setEditEffectiveFrom] = useState<string>(() => todayLocal);
  const [editTargetRaw, setEditTargetRaw] = useState<string>('5');
  const [editStepText, setEditStepText] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);

  const [easierDrafts, setEasierDrafts] = useState<
    Record<string, { valueRaw: string; stepText: string }>
  >({});

  useEffect(() => {
    const sync = () => setWorkspace(storageAdapter.getTrackWorkspaceState());
    sync();
    return storageAdapter.subscribe(sync);
  }, []);

  const allHabits = useMemo(() => [...workspace.habits.values()], [workspace.habits]);

  const recentDates = useMemo(() => {
    const dates: string[] = [];
    for (let offset = 9; offset >= 0; offset -= 1) {
      dates.push(addDaysToIsoDate(todayLocal, -offset));
    }
    return dates;
  }, [todayLocal]);

  const safeSelectedDate =
    isValidCalendarDate(selectedDate) && selectedDate <= todayLocal ? selectedDate : todayLocal;

  const selectedDayCards = useMemo(
    () =>
      allHabits.map((habit) => {
        const evalDay = evaluateHabitDay(habit, workspace, safeSelectedDate);
        const overload = evaluateProgressiveOverload(habit, workspace, todayLocal);
        const recentDueDates = listScheduledDueDates(habit, workspace.availabilityHistory, todayLocal)
          .slice(-5)
          .map((d) => evaluateHabitDay(habit, workspace, d));
        return { habit, evalDay, overload, recentDueDates };
      }),
    [allHabits, workspace, safeSelectedDate, todayLocal],
  );

  const openScheduleEditor = (habit: HabitDefinition) => {
    if (editingHabitId === habit.id) {
      setEditingHabitId(null);
      return;
    }
    const evalOnDate = evaluateHabitDay(habit, workspace, safeSelectedDate);
    setEditingHabitId(habit.id);
    setEditScheduleMode(evalOnDate.schedule.mode);
    setEditCustomWeekdays(
      evalOnDate.schedule.weekdays && evalOnDate.schedule.weekdays.length > 0
        ? [...evalOnDate.schedule.weekdays]
        : [...EVERY_DAY_WEEKDAYS],
    );
    setEditEffectiveFrom(safeSelectedDate);
    setEditTargetRaw(String(evalOnDate.targetValue));
    setEditStepText(evalOnDate.targetStepText);
    setEditError(null);
  };

  const openPracticeCorrection = (habit: HabitDefinition) => {
    if (practiceFormHabitId === habit.id) {
      setPracticeFormHabitId(null);
      return;
    }
    setPracticeFormHabitId(habit.id);
    setPracticeExam(
      habit.examScope === 'all' ? (workspace.selectedTracks[0] ?? 'gate-ec') : habit.examScope,
    );
    setPracticeCountRaw('4');
    setPracticeCorrectRaw('');
    setPracticeLabel(`${habit.title} (${safeSelectedDate})`);
    setPracticeError(null);
  };

  const handlePracticeCorrectionSubmit = (e: React.FormEvent, habit: HabitDefinition) => {
    e.preventDefault();
    const countNum = Number(practiceCountRaw);
    if (!Number.isInteger(countNum) || countNum < 1) {
      setPracticeError('Question count must be a whole number of at least 1.');
      return;
    }
    const trimmedCorrect = practiceCorrectRaw.trim();
    let correctNum: number | undefined;
    if (trimmedCorrect !== '') {
      const parsedCorrect = Number(trimmedCorrect);
      if (!Number.isInteger(parsedCorrect) || parsedCorrect < 0 || parsedCorrect > countNum) {
        setPracticeError('Correct count must be between 0 and the question count.');
        return;
      }
      correctNum = parsedCorrect;
    }
    try {
      storageAdapter.addOutsidePracticeLog({
        exam: habit.examScope === 'all' ? practiceExam : habit.examScope,
        stage: '',
        label: practiceLabel.trim() || `${habit.title} practice`,
        date: safeSelectedDate,
        type: 'Questions',
        count: countNum,
        ...(correctNum !== undefined ? { correct: correctNum } : {}),
      });
      setPracticeFormHabitId(null);
      setPracticeError(null);
    } catch (err) {
      setPracticeError(err instanceof Error ? err.message : 'Unable to log practice.');
    }
  };

  const getScopeLabel = (habit: HabitDefinition): string => {
    if (habit.kind === 'manual') return 'Manual check-off';
    if (habit.kind === 'study-minutes') return 'Actual study minutes';
    if (habit.kind === 'revisions') return 'Shared topic revisions';
    if (habit.examScope === 'all') return 'Questions · All exams';
    return `Questions · ${getExamTrackMeta(catalog, habit.examScope)?.name ?? habit.examScope}`;
  };

  return (
    <div id={id} role={role} className="habit-history-panel">
      <div className="habit-history-header">
        <div>
          <h2 className="habit-history-title">Habit History &amp; Daily Routines</h2>
          <p className="habit-history-subtitle">
            Inspect any past scheduled day, log late manual check-ins or dated practice without
            crediting today, and review progressive step suggestions.
          </p>
        </div>
        <Button type="button" variant="primary" onClick={() => setIsAddModalOpen(true)}>
          + Add habit
        </Button>
      </div>

      <section className="habit-date-toolbar" aria-label="Choose date for habit history">
        <div className="habit-date-picker-group">
          <label htmlFor="habit-history-date-input" className="habit-history-label">
            Scheduled Date
          </label>
          <div className="habit-date-stepper">
            <Button
              type="button"
              variant="secondary"
              aria-label="Previous day"
              onClick={() => setSelectedDate(addDaysToIsoDate(safeSelectedDate, -1))}
            >
              Prev day
            </Button>
            <input
              id="habit-history-date-input"
              type="date"
              max={todayLocal}
              className="habit-history-input habit-history-input--mono tabular-nums"
              value={safeSelectedDate}
              onChange={(e) => {
                const next = e.target.value;
                if (next) {
                  setSelectedDate(next > todayLocal ? todayLocal : next);
                }
              }}
            />
            <Button
              type="button"
              variant="secondary"
              aria-label="Next day"
              disabled={safeSelectedDate >= todayLocal}
              onClick={() => {
                const candidate = addDaysToIsoDate(safeSelectedDate, 1);
                setSelectedDate(candidate > todayLocal ? todayLocal : candidate);
              }}
            >
              Next day
            </Button>
          </div>
        </div>

        <div className="habit-recent-strip" role="group" aria-label="Recent calendar dates">
          {recentDates.map((dateStr) => {
            const wday = weekdayOfIsoDate(dateStr);
            const active = dateStr === safeSelectedDate;
            return (
              <button
                key={dateStr}
                type="button"
                className={
                  active ? 'habit-date-pill habit-date-pill--active' : 'habit-date-pill'
                }
                aria-pressed={active}
                onClick={() => setSelectedDate(dateStr)}
              >
                <span className="habit-date-pill-day">{WEEKDAY_SHORT_LABELS[wday]}</span>
                <span className="font-mono tabular-nums">{dateStr.slice(5)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {selectedDayCards.length === 0 ? (
        <StateBlock
          kind="empty"
          title="No habits added yet"
          body="Start with one of the curated study habits or add a custom routine. Schedules start from your study plan and support past-day corrections."
          action={
            <Button type="button" variant="primary" onClick={() => setIsAddModalOpen(true)}>
              Add your first habit
            </Button>
          }
        />
      ) : (
        <ul className="habit-history-list">
          {selectedDayCards.map(({ habit, evalDay, overload, recentDueDates }) => {
            const scheduleSummary = formatScheduleSummary(
              evalDay.schedule,
              workspace.availabilityHistory,
              safeSelectedDate,
            );
            const easierDraft = easierDrafts[habit.id];
            const isEditing = editingHabitId === habit.id;
            const isLoggingPractice = practiceFormHabitId === habit.id;

            return (
              <li key={habit.id} className="habit-history-card">
                <div className="habit-history-card-top">
                  <div className="habit-history-card-info">
                    <div className="habit-history-badges">
                      <Badge variant={habit.kind === 'manual' ? 'status' : 'verified'}>
                        {getScopeLabel(habit)}
                      </Badge>
                      <Badge variant={evalDay.due ? 'status' : 'default'}>
                        {evalDay.due
                          ? `Due ${safeSelectedDate}`
                          : !evalDay.active
                          ? safeSelectedDate < habit.startedDate
                            ? `Starts ${habit.startedDate}`
                            : 'Archived'
                          : `Rest day (${safeSelectedDate})`}
                      </Badge>
                      <span className="habit-history-sched-text">{scheduleSummary}</span>
                    </div>
                    <h3 className="habit-history-card-title">{habit.title}</h3>
                    <p className="habit-history-card-step">
                      Target on <span className="font-mono tabular-nums">{safeSelectedDate}</span>:{' '}
                      {habit.kind === 'manual' ? (
                        <span>{evalDay.targetStepText}</span>
                      ) : (
                        <>
                          <strong className="font-mono tabular-nums">{evalDay.targetValue}</strong>{' '}
                          <span>({evalDay.targetStepText})</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="habit-history-card-actions">
                    <span
                      className={`habit-history-status font-mono tabular-nums habit-history-status--${evalDay.statusKind}`}
                    >
                      {evalDay.statusLabel}
                    </span>

                    {habit.kind === 'manual' && evalDay.active && safeSelectedDate <= todayLocal && (
                      <Button
                        type="button"
                        variant={evalDay.completed ? 'secondary' : 'primary'}
                        aria-pressed={evalDay.completed}
                        onClick={() =>
                          storageAdapter.setHabitCheckin(
                            habit.id,
                            safeSelectedDate,
                            !evalDay.completed,
                          )
                        }
                      >
                        {evalDay.completed
                          ? `Undo ${safeSelectedDate} check-in`
                          : `Check off for ${safeSelectedDate}`}
                      </Button>
                    )}

                    {habit.kind === 'practice' && safeSelectedDate <= todayLocal && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => openPracticeCorrection(habit)}
                      >
                        {isLoggingPractice
                          ? 'Close log'
                          : `Log practice for ${safeSelectedDate}`}
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="quiet"
                      onClick={() => openScheduleEditor(habit)}
                    >
                      {isEditing ? 'Close edit' : 'Schedule & target'}
                    </Button>
                  </div>
                </div>

                {recentDueDates.length > 0 && (
                  <div className="habit-window-strip" aria-label={`Last ${recentDueDates.length} scheduled days for ${habit.title}`}>
                    <span className="habit-window-label">
                      Recent scheduled days ({recentDueDates.filter((d) => d.completed).length}/
                      {recentDueDates.length} met):
                    </span>
                    <div className="habit-window-chips">
                      {recentDueDates.map((d) => (
                        <button
                          key={d.date}
                          type="button"
                          className={
                            d.completed
                              ? 'habit-window-chip habit-window-chip--met'
                              : d.recorded > 0
                              ? 'habit-window-chip habit-window-chip--partial'
                              : 'habit-window-chip'
                          }
                          onClick={() => setSelectedDate(d.date)}
                        >
                          <span className="font-mono tabular-nums">{d.date.slice(5)}</span>{' '}
                          <span className="font-mono tabular-nums">
                            {habit.kind === 'manual'
                              ? d.completed
                                ? 'Done'
                                : 'Missed'
                              : `${d.recorded}/${d.targetValue}`}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {isLoggingPractice && (
                  <form
                    className="habit-inline-form"
                    noValidate
                    onSubmit={(e) => handlePracticeCorrectionSubmit(e, habit)}
                  >
                    <div className="habit-inline-form-grid">
                      <div>
                        <label
                          htmlFor={`hist-prac-exam-${habit.id}`}
                          className="habit-history-label"
                        >
                          Exam Track ({safeSelectedDate})
                        </label>
                        <select
                          id={`hist-prac-exam-${habit.id}`}
                          className="habit-history-input"
                          value={habit.examScope === 'all' ? practiceExam : habit.examScope}
                          disabled={habit.examScope !== 'all'}
                          onChange={(e) => setPracticeExam(e.target.value as ExamTrackId)}
                        >
                          {catalog.tracks.map((tr) => (
                            <option key={tr.id} value={tr.id}>
                              {tr.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`hist-prac-count-${habit.id}`}
                          className="habit-history-label"
                        >
                          Questions Attempted
                        </label>
                        <input
                          id={`hist-prac-count-${habit.id}`}
                          type="number"
                          min={1}
                          className="habit-history-input habit-history-input--mono tabular-nums"
                          value={practiceCountRaw}
                          onChange={(e) => {
                            setPracticeCountRaw(e.target.value);
                            setPracticeError(null);
                          }}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`hist-prac-correct-${habit.id}`}
                          className="habit-history-label"
                        >
                          Correct (Optional)
                        </label>
                        <input
                          id={`hist-prac-correct-${habit.id}`}
                          type="number"
                          min={0}
                          className="habit-history-input habit-history-input--mono tabular-nums"
                          value={practiceCorrectRaw}
                          onChange={(e) => {
                            setPracticeCorrectRaw(e.target.value);
                            setPracticeError(null);
                          }}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`hist-prac-label-${habit.id}`}
                          className="habit-history-label"
                        >
                          Source Label
                        </label>
                        <input
                          id={`hist-prac-label-${habit.id}`}
                          type="text"
                          className="habit-history-input"
                          value={practiceLabel}
                          onChange={(e) => setPracticeLabel(e.target.value)}
                        />
                      </div>
                    </div>
                    <FieldError id={`hist-prac-err-${habit.id}`} error={practiceError ?? undefined} />
                    <div className="habit-inline-form-actions">
                      <Button type="submit" variant="primary">
                        Save {safeSelectedDate} practice
                      </Button>
                    </div>
                  </form>
                )}

                {overload && (
                  <div
                    className="habits-overload-banner"
                    role="region"
                    aria-label={`Next step suggestion for ${habit.title}`}
                  >
                    <p className="habits-overload-copy">
                      <strong>{overload.metCount} of last 5 scheduled days met.</strong> Next
                      scheduled day <span className="font-mono tabular-nums">{overload.nextDueDate}</span>
                      : {overload.suggestedStepText}
                    </p>
                    <div className="habits-overload-actions">
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() =>
                          storageAdapter.applyHabitTargetDecision(habit.id, {
                            action: 'accept-step',
                            targetValue: overload.suggestedTargetValue,
                            targetStepText: overload.suggestedStepText,
                            effectiveFrom: overload.nextDueDate,
                            evaluatedWindowEnd: overload.evaluatedWindowEnd,
                          })
                        }
                      >
                        Accept {habit.kind === 'manual' ? 'next step' : overload.suggestedTargetValue}{' '}
                        for {overload.nextDueDate}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          storageAdapter.applyHabitTargetDecision(habit.id, {
                            action: 'keep',
                            targetValue: overload.currentTargetValue,
                            targetStepText: overload.currentStepText,
                            effectiveFrom: overload.nextDueDate,
                            evaluatedWindowEnd: overload.evaluatedWindowEnd,
                          })
                        }
                      >
                        Keep {habit.kind === 'manual' ? 'current step' : overload.currentTargetValue}
                      </Button>
                      <Button
                        type="button"
                        variant="quiet"
                        onClick={() =>
                          setEasierDrafts((prev) =>
                            prev[habit.id]
                              ? (() => {
                                  const next = { ...prev };
                                  delete next[habit.id];
                                  return next;
                                })()
                              : {
                                  ...prev,
                                  [habit.id]: {
                                    valueRaw: String(overload.easierTargetValue),
                                    stepText: overload.easierStepText,
                                  },
                                },
                          )
                        }
                      >
                        Choose easier
                      </Button>
                    </div>

                    {easierDraft && (
                      <div className="habits-easier-form">
                        {habit.kind !== 'manual' && (
                          <label className="habits-easier-field">
                            <span>Easier target</span>
                            <input
                              type="number"
                              min={1}
                              className="habits-easier-input font-mono tabular-nums"
                              value={easierDraft.valueRaw}
                              onChange={(e) =>
                                setEasierDrafts((prev) => ({
                                  ...prev,
                                  [habit.id]: { ...easierDraft, valueRaw: e.target.value },
                                }))
                              }
                            />
                          </label>
                        )}
                        <label className="habits-easier-field habits-easier-field--wide">
                          <span>Step note</span>
                          <input
                            type="text"
                            className="habits-easier-input"
                            value={easierDraft.stepText}
                            onChange={(e) =>
                              setEasierDrafts((prev) => ({
                                ...prev,
                                [habit.id]: { ...easierDraft, stepText: e.target.value },
                              }))
                            }
                          />
                        </label>
                        <Button
                          type="button"
                          variant="primary"
                          onClick={() => {
                            const num = Number(easierDraft.valueRaw);
                            storageAdapter.applyHabitTargetDecision(habit.id, {
                              action: 'easier',
                              targetValue:
                                habit.kind === 'manual'
                                  ? 1
                                  : Number.isInteger(num) && num >= 1
                                  ? num
                                  : overload.easierTargetValue,
                              targetStepText:
                                easierDraft.stepText.trim() || overload.easierStepText,
                              effectiveFrom: overload.nextDueDate,
                              evaluatedWindowEnd: overload.evaluatedWindowEnd,
                            });
                            setEasierDrafts((prev) => {
                              const next = { ...prev };
                              delete next[habit.id];
                              return next;
                            });
                          }}
                        >
                          Save easier step for {overload.nextDueDate}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {isEditing && (
                  <div className="habit-inline-form">
                    <div className="habit-inline-form-grid">
                      <div>
                        <label htmlFor={`edit-eff-${habit.id}`} className="habit-history-label">
                          Effective From
                        </label>
                        <input
                          id={`edit-eff-${habit.id}`}
                          type="date"
                          className="habit-history-input habit-history-input--mono tabular-nums"
                          value={editEffectiveFrom}
                          onChange={(e) => {
                            setEditEffectiveFrom(e.target.value);
                            setEditError(null);
                          }}
                        />
                      </div>

                      <div>
                        <label htmlFor={`edit-mode-${habit.id}`} className="habit-history-label">
                          Schedule Source
                        </label>
                        <select
                          id={`edit-mode-${habit.id}`}
                          className="habit-history-input"
                          value={editScheduleMode}
                          onChange={(e) => setEditScheduleMode(e.target.value as HabitScheduleMode)}
                        >
                          <option value="study-plan">Follow study plan days</option>
                          <option value="custom">Custom weekdays</option>
                        </select>
                      </div>

                      {habit.kind !== 'manual' && (
                        <div>
                          <label htmlFor={`edit-tgt-${habit.id}`} className="habit-history-label">
                            Target Value
                          </label>
                          <input
                            id={`edit-tgt-${habit.id}`}
                            type="number"
                            min={1}
                            className="habit-history-input habit-history-input--mono tabular-nums"
                            value={editTargetRaw}
                            onChange={(e) => {
                              setEditTargetRaw(e.target.value);
                              setEditError(null);
                            }}
                          />
                        </div>
                      )}

                      <div>
                        <label htmlFor={`edit-step-${habit.id}`} className="habit-history-label">
                          Step Description
                        </label>
                        <input
                          id={`edit-step-${habit.id}`}
                          type="text"
                          className="habit-history-input"
                          value={editStepText}
                          onChange={(e) => setEditStepText(e.target.value)}
                        />
                      </div>
                    </div>

                    {editScheduleMode === 'custom' && (
                      <div className="habit-weekday-grid" role="group" aria-label="Edit custom weekdays">
                        {WEEKDAY_ORDER.map((day) => {
                          const active = editCustomWeekdays.includes(day);
                          return (
                            <button
                              key={day}
                              type="button"
                              className={
                                active ? 'habit-day-chip habit-day-chip--active' : 'habit-day-chip'
                              }
                              aria-pressed={active}
                              onClick={() =>
                                setEditCustomWeekdays((prev) =>
                                  prev.includes(day)
                                    ? prev.filter((item) => item !== day)
                                    : [...prev, day],
                                )
                              }
                            >
                              {WEEKDAY_SHORT_LABELS[day]}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <FieldError id={`edit-err-${habit.id}`} error={editError ?? undefined} />

                    <div className="habit-inline-form-actions">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          storageAdapter.setHabitArchived(
                            habit.id,
                            !habit.archivedDate,
                            editEffectiveFrom || todayLocal,
                          )
                        }
                      >
                        {habit.archivedDate ? 'Restore habit' : 'Archive habit'}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => {
                          const cleanEff = editEffectiveFrom.trim() || todayLocal;
                          if (!isValidCalendarDate(cleanEff)) {
                            setEditError('Enter a valid effective date (YYYY-MM-DD).');
                            return;
                          }
                          if (editScheduleMode === 'custom' && editCustomWeekdays.length === 0) {
                            setEditError('Select at least one custom weekday.');
                            return;
                          }
                          const tgtNum = Number(editTargetRaw);
                          if (
                            habit.kind !== 'manual' &&
                            (!Number.isInteger(tgtNum) || tgtNum < 1)
                          ) {
                            setEditError('Target value must be at least 1.');
                            return;
                          }
                          try {
                            storageAdapter.updateHabitSchedule(habit.id, {
                              mode: editScheduleMode,
                              ...(editScheduleMode === 'custom'
                                ? { weekdays: editCustomWeekdays }
                                : {}),
                              effectiveFrom: cleanEff,
                            });
                            storageAdapter.applyHabitTargetDecision(habit.id, {
                              action: 'custom',
                              targetValue: habit.kind === 'manual' ? 1 : tgtNum,
                              targetStepText: editStepText.trim() || evalDay.targetStepText,
                              effectiveFrom: cleanEff,
                            });
                            setEditingHabitId(null);
                            setEditError(null);
                          } catch (err) {
                            setEditError(
                              err instanceof Error ? err.message : 'Unable to save habit edits.',
                            );
                          }
                        }}
                      >
                        Save changes from {editEffectiveFrom || todayLocal}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <details className="habit-starter-guide">
        <summary>Starter habits &amp; gradual progression reference</summary>
        <p className="habit-guide-note">
          Start with a small target you can complete on a busy study day. When you meet 4 of 5
          scheduled days, Polaris suggests one step forward (which you can accept, keep, or dial back).
          Retrieval practice suggestions draw on{' '}
          <a href={RETRIEVAL_STUDY_URL} target="_blank" rel="noopener noreferrer">
            Karpicke and Roediger&apos;s retrieval study
          </a>
          .
        </p>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Habit</th>
                <th>Start small</th>
                <th>One possible next step</th>
                <th>How to record it</th>
              </tr>
            </thead>
            <tbody>
              {STARTER_HABIT_TEMPLATES.map((tpl) => (
                <tr key={tpl.id}>
                  <td>
                    <strong>{tpl.title}</strong>
                  </td>
                  <td>{tpl.startSmall}</td>
                  <td>{tpl.nextStep}</td>
                  <td>{tpl.howToRecordLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      {isAddModalOpen && (
        <HabitCreationModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          initialStartedDate={todayLocal}
        />
      )}
    </div>
  );
};
