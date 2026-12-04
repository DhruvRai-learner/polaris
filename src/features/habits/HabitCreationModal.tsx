import React, { useMemo, useState } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate, isValidCalendarDate } from '@/domain/days-remaining';
import {
  AUTOMATIC_HABIT_DEFAULTS,
  EVERY_DAY_WEEKDAYS,
  RETRIEVAL_STUDY_URL,
  STARTER_HABIT_TEMPLATES,
  WEEKDAY_SHORT_LABELS,
  type StarterHabitTemplate,
} from '@/domain/habits';
import type {
  ExamTrackId,
  HabitExamScope,
  HabitKind,
  HabitScheduleMode,
  StarterHabitId,
  WeekdayIndex,
} from '@/domain/types';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import './HabitCreationModal.css';

interface HabitCreationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStartedDate?: string;
}

const WEEKDAY_ORDER: readonly WeekdayIndex[] = [1, 2, 3, 4, 5, 6, 0];

export const HabitCreationModal: React.FC<HabitCreationModalProps> = ({
  isOpen,
  onClose,
  initialStartedDate,
}) => {
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const workspace = storageAdapter.getTrackWorkspaceState();
  const studyPlanDays = useMemo(
    () => WEEKDAY_ORDER.filter((day) => (workspace.availability[day] ?? 0) > 0),
    [workspace.availability],
  );

  const [selectedTemplateId, setSelectedTemplateId] = useState<StarterHabitId | 'custom'>(
    'recall-concept',
  );
  const [title, setTitle] = useState('Recall a concept');
  const [habitKind, setHabitKind] = useState<HabitKind>('manual');
  const [examScope, setExamScope] = useState<HabitExamScope>('all');
  const [targetRaw, setTargetRaw] = useState('1');
  const [stepText, setStepText] = useState(
    'After a lecture, close the notes, recall one formula, then check it.',
  );
  const [nextStepText, setNextStepText] = useState('Also explain when the formula applies.');
  const [scheduleMode, setScheduleMode] = useState<HabitScheduleMode>('study-plan');
  const [customWeekdays, setCustomWeekdays] = useState<WeekdayIndex[]>(() =>
    studyPlanDays.length > 0 ? studyPlanDays : [1, 2, 3, 4, 5],
  );
  const [startedDate, setStartedDate] = useState(() => initialStartedDate || getLocalTodayDate());
  const [error, setError] = useState<string | null>(null);

  const applyStarterTemplate = (tpl: StarterHabitTemplate) => {
    setSelectedTemplateId(tpl.id);
    setTitle(tpl.title);
    setHabitKind(tpl.habitKind);
    setExamScope(tpl.defaultExamScope ?? 'all');
    setTargetRaw(String(tpl.defaultTargetValue));
    setStepText(tpl.startSmall);
    setNextStepText(tpl.nextStep);
    setError(null);
  };

  const applyCustomPreset = (kind: HabitKind) => {
    setSelectedTemplateId('custom');
    const defaults = AUTOMATIC_HABIT_DEFAULTS[kind];
    setTitle(defaults.title);
    setHabitKind(kind);
    setExamScope('all');
    setTargetRaw(String(defaults.targetValue));
    setStepText(
      kind === 'study-minutes'
        ? `Finish ${defaults.targetValue} actual study minutes on scheduled study days.`
        : kind === 'revisions'
        ? `Log ${defaults.targetValue} topic revision on scheduled study days.`
        : kind === 'practice'
        ? `Solve ${defaults.targetValue} practice questions for your selected exams.`
        : 'After a study block, check off your custom routine.',
    );
    setNextStepText(
      kind === 'manual' ? 'Add one step of recall or reflection without notes.' : '',
    );
    setError(null);
  };

  const toggleWeekday = (day: WeekdayIndex) => {
    setCustomWeekdays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day],
    );
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Enter a habit name.');
      return;
    }
    const cleanStart = startedDate.trim() || getLocalTodayDate();
    if (!isValidCalendarDate(cleanStart)) {
      setError('Choose a valid start date (YYYY-MM-DD).');
      return;
    }

    let numericTarget = 1;
    if (habitKind !== 'manual') {
      const parsed = Number(targetRaw);
      if (!Number.isInteger(parsed) || parsed < 1) {
        setError('Daily target must be a whole number of at least 1.');
        return;
      }
      numericTarget = parsed;
    }

    if (scheduleMode === 'custom' && customWeekdays.length === 0) {
      setError('Select at least one weekday for your custom habit schedule.');
      return;
    }

    try {
      storageAdapter.createHabit({
        title: cleanTitle,
        habitKind,
        cue: stepText.trim() || cleanTitle,
        ...(habitKind === 'practice' ? { examScope } : {}),
        targetValue: numericTarget,
        targetStepText: stepText.trim() || cleanTitle,
        nextStepSuggestion: nextStepText.trim() || undefined,
        scheduleMode,
        ...(scheduleMode === 'custom' ? { customWeekdays } : {}),
        startedDate: cleanStart,
        ...(selectedTemplateId !== 'custom' ? { templateId: selectedTemplateId } : {}),
      });
      setError(null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save habit.');
    }
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Add a Study Habit or Routine">
      <form className="habit-create-form" noValidate onSubmit={handleSubmit}>
        <div className="habit-create-section">
          <div className="habit-create-label-row">
            <span className="habit-create-label">Starter Habits &amp; Automatic Targets</span>
            <a
              href={RETRIEVAL_STUDY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="habit-create-citation-link"
            >
              Karpicke &amp; Roediger retrieval study
            </a>
          </div>
          <div className="habit-starter-grid" role="group" aria-label="Starter habit presets">
            {STARTER_HABIT_TEMPLATES.map((tpl) => {
              const active = selectedTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  className={
                    active ? 'habit-starter-chip habit-starter-chip--active' : 'habit-starter-chip'
                  }
                  aria-pressed={active}
                  onClick={() => applyStarterTemplate(tpl)}
                >
                  <span className="habit-starter-chip-head">
                    <strong>{tpl.title}</strong>
                    <Badge variant={tpl.habitKind === 'manual' ? 'status' : 'verified'}>
                      {tpl.howToRecordLabel}
                    </Badge>
                  </span>
                  <span className="habit-starter-chip-copy">{tpl.startSmall}</span>
                </button>
              );
            })}
            <button
              type="button"
              className={
                selectedTemplateId === 'custom' && habitKind === 'study-minutes'
                  ? 'habit-starter-chip habit-starter-chip--active'
                  : 'habit-starter-chip'
              }
              aria-pressed={selectedTemplateId === 'custom' && habitKind === 'study-minutes'}
              onClick={() => applyCustomPreset('study-minutes')}
            >
              <span className="habit-starter-chip-head">
                <strong>Study minutes</strong>
                <Badge variant="verified">Actual minutes</Badge>
              </span>
              <span className="habit-starter-chip-copy">
                Count actual minutes logged when finishing study sessions.
              </span>
            </button>
            <button
              type="button"
              className={
                selectedTemplateId === 'custom' && habitKind === 'revisions'
                  ? 'habit-starter-chip habit-starter-chip--active'
                  : 'habit-starter-chip'
              }
              aria-pressed={selectedTemplateId === 'custom' && habitKind === 'revisions'}
              onClick={() => applyCustomPreset('revisions')}
            >
              <span className="habit-starter-chip-head">
                <strong>Topic revisions</strong>
                <Badge variant="verified">Checklist revisions</Badge>
              </span>
              <span className="habit-starter-chip-copy">
                Count each logged topic revision once across all selected tracks.
              </span>
            </button>
            <button
              type="button"
              className={
                selectedTemplateId === 'custom' && habitKind === 'manual'
                  ? 'habit-starter-chip habit-starter-chip--active'
                  : 'habit-starter-chip'
              }
              aria-pressed={selectedTemplateId === 'custom' && habitKind === 'manual'}
              onClick={() => applyCustomPreset('manual')}
            >
              <span className="habit-starter-chip-head">
                <strong>Custom routine</strong>
                <Badge variant="status">Manual check-off</Badge>
              </span>
              <span className="habit-starter-chip-copy">
                Create any repeatable study habit or offline paper review check-off.
              </span>
            </button>
          </div>
        </div>

        <div className="habit-create-row">
          <div>
            <label htmlFor="habit-create-title" className="habit-create-label">
              Habit Name
            </label>
            <input
              id="habit-create-title"
              type="text"
              className="habit-create-input"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError(null);
              }}
              placeholder="e.g. Read beyond the syllabus"
              required
              {...getFieldValidationProps(error ?? undefined, 'habit-create-error')}
            />
          </div>

          <div>
            <label htmlFor="habit-create-kind" className="habit-create-label">
              How Progress Is Recorded
            </label>
            <select
              id="habit-create-kind"
              className="habit-create-input"
              value={habitKind}
              onChange={(e) => {
                const nextKind = e.target.value as HabitKind;
                setHabitKind(nextKind);
                setTargetRaw(String(AUTOMATIC_HABIT_DEFAULTS[nextKind].targetValue));
                setError(null);
              }}
            >
              <option value="manual">Manual check-off</option>
              <option value="practice">Automatic: Logged question attempts</option>
              <option value="study-minutes">Automatic: Actual study minutes</option>
              <option value="revisions">Automatic: Topic revisions</option>
            </select>
          </div>
        </div>

        {habitKind !== 'manual' && (
          <div className="habit-create-row">
            <div>
              <label htmlFor="habit-create-target" className="habit-create-label">
                Daily Target ({AUTOMATIC_HABIT_DEFAULTS[habitKind].unitLabel})
              </label>
              <input
                id="habit-create-target"
                type="number"
                min={1}
                max={10000}
                className="habit-create-input habit-create-input--mono tabular-nums"
                value={targetRaw}
                onChange={(e) => {
                  setTargetRaw(e.target.value);
                  setError(null);
                }}
              />
            </div>

            {habitKind === 'practice' && (
              <div>
                <label htmlFor="habit-create-exam" className="habit-create-label">
                  Exam Scope
                </label>
                <select
                  id="habit-create-exam"
                  className="habit-create-input"
                  value={examScope}
                  onChange={(e) => setExamScope(e.target.value as HabitExamScope)}
                >
                  <option value="all">All exams (combined across 7 tracks)</option>
                  {catalog.tracks.map((tr) => (
                    <option key={tr.id} value={tr.id as ExamTrackId}>
                      {tr.name} only
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div>
          <label htmlFor="habit-create-step" className="habit-create-label">
            Start Small Step / Cue
          </label>
          <input
            id="habit-create-step"
            type="text"
            className="habit-create-input"
            value={stepText}
            onChange={(e) => setStepText(e.target.value)}
            placeholder="Describe a clear cue and small minimum version"
          />
        </div>

        <div>
          <label htmlFor="habit-create-next-step" className="habit-create-label">
            Possible Next Step After 4 of 5 Scheduled Days (Optional)
          </label>
          <input
            id="habit-create-next-step"
            type="text"
            className="habit-create-input"
            value={nextStepText}
            onChange={(e) => setNextStepText(e.target.value)}
            placeholder="e.g. Keep the 2 pages and summarize one idea in your own words."
          />
        </div>

        <div className="habit-create-section">
          <div className="habit-create-label-row">
            <span className="habit-create-label">Habit Schedule</span>
            <label htmlFor="habit-create-start" className="habit-create-inline-date">
              <span>Start date:</span>
              <input
                id="habit-create-start"
                type="date"
                className="habit-create-date-input habit-create-input--mono tabular-nums"
                value={startedDate}
                onChange={(e) => {
                  setStartedDate(e.target.value);
                  setError(null);
                }}
              />
            </label>
          </div>

          <div className="habit-schedule-mode-row" role="group" aria-label="Schedule source">
            <button
              type="button"
              className={
                scheduleMode === 'study-plan'
                  ? 'habit-mode-btn habit-mode-btn--active'
                  : 'habit-mode-btn'
              }
              aria-pressed={scheduleMode === 'study-plan'}
              onClick={() => {
                setScheduleMode('study-plan');
                setError(null);
              }}
            >
              Follow study plan days ({studyPlanDays.map((d) => WEEKDAY_SHORT_LABELS[d]).join(', ') || 'Mon–Fri'})
            </button>
            <button
              type="button"
              className={
                scheduleMode === 'custom'
                  ? 'habit-mode-btn habit-mode-btn--active'
                  : 'habit-mode-btn'
              }
              aria-pressed={scheduleMode === 'custom'}
              onClick={() => {
                setScheduleMode('custom');
                setError(null);
              }}
            >
              Custom days
            </button>
          </div>

          {scheduleMode === 'custom' && (
            <div className="habit-custom-days-wrap">
              <div className="habit-custom-presets">
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => setCustomWeekdays([...EVERY_DAY_WEEKDAYS])}
                >
                  Every evening (All 7 days)
                </Button>
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => setCustomWeekdays([1, 2, 3, 4, 5])}
                >
                  Weekdays (Mon–Fri)
                </Button>
              </div>
              <div className="habit-weekday-grid" role="group" aria-label="Custom weekdays">
                {WEEKDAY_ORDER.map((day) => {
                  const active = customWeekdays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      className={
                        active ? 'habit-day-chip habit-day-chip--active' : 'habit-day-chip'
                      }
                      aria-pressed={active}
                      onClick={() => toggleWeekday(day)}
                    >
                      {WEEKDAY_SHORT_LABELS[day]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <FieldError id="habit-create-error" error={error ?? undefined} />

        <div className="habit-create-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save Habit
          </Button>
        </div>
      </form>
    </Dialog>
  );
};
