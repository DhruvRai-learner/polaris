import { useEffect, useMemo, useState } from 'react';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { getLocalTodayDate, isValidCalendarDate } from '@/domain/days-remaining';
import { calendarDateLabel } from '@/domain/exam-dates';
import { useExamCalendar } from '@/features/countdown/useExamCalendar';
import { getEffectiveScheduleOnDate, isHabitActiveOnDate } from '@/domain/habits';
import { addDaysToIsoDate, weekdayOfIsoDate } from '@/domain/study-planner';
import { getExamTrackMeta } from '@/domain/exam-tracks';
import {
  buildScheduleDraft,
  evaluateAvailabilityChange,
  findMissedBookingsAndCatchUpSlots,
} from '@/domain/study-planner';
import type {
  ExamTrackId,
  MilestoneKind,
  StudyBookingReasonKind,
  StudySessionBooking,
} from '@/domain/types';
import { Badge } from '@/ui/Badge';
import {
  applySchedulePreset,
  clampPlannedMinutes,
  generateStudyPlanDraft,
  SCHEDULE_PRESETS,
  type SavedStudyPlan,
  type StudyPlanConfig,
  type StudyPlanDayTask,
  type WeekdayIndex,
} from '@/domain/study-plan';
import { Button } from '@/ui/Button';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import './StudyPlanPanel.css';

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function formatSlotDateLabel(dateStr: string): string {
  const wd = SHORT_WEEKDAYS[weekdayOfIsoDate(dateStr)] ?? '';
  return wd ? `${wd} · ${dateStr}` : dateStr;
}

function getReasonLabel(reasonKind: StudyBookingReasonKind): string {
  switch (reasonKind) {
    case 'upcoming-milestone':
      return 'Nearest Mock/Exam';
    case 'shared-topic':
      return 'Shared Topic';
    case 'flagged-question':
      return 'Flagged Q';
    case 'confirmed-booking':
      return 'Confirmed';
    case 'single-exam-topic':
      return 'Exam Topic';
  }
}

const PLAN_STORAGE_KEY = 'polaris.studyPlan.v1';
const DAY_LABELS: readonly { idx: WeekdayIndex; label: string }[] = [
  { idx: 1, label: 'Mon' },
  { idx: 2, label: 'Tue' },
  { idx: 3, label: 'Wed' },
  { idx: 4, label: 'Thu' },
  { idx: 5, label: 'Fri' },
  { idx: 6, label: 'Sat' },
  { idx: 0, label: 'Sun' },
];

function loadSavedPlan(): SavedStudyPlan | null {
  try {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedStudyPlan;
    if (!parsed || !Array.isArray(parsed.tasks)) return null;
    const repairedTasks = parsed.tasks.map((t) => ({
      ...t,
      plannedMinutes: clampPlannedMinutes(t.plannedMinutes, 30),
    }));
    return { ...parsed, tasks: repairedTasks };
  } catch {
    return null;
  }
}

export function StudyPlanPanel({
  defaultExamDate,
  topicNames,
}: {
  defaultExamDate: string | null;
  topicNames: readonly string[];
}) {
  const [savedPlan, setSavedPlan] = useState<SavedStudyPlan | null>(() => loadSavedPlan());
  const [config, setConfig] = useState<StudyPlanConfig>(
    () =>
      savedPlan?.config ?? {
        goal: '',
        examDate: defaultExamDate,
        dailyMinutes: 60,
        studyDays: [1, 2, 3, 4, 5],
        notes: '',
      },
  );
  const [dailyMinutesDraft, setDailyMinutesDraft] = useState<string>(() =>
    String(savedPlan?.config.dailyMinutes ?? 60),
  );
  const [minsError, setMinsError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const [editedDate, setEditedDate] = useState(false);
  useEffect(() => {
    if (!savedPlan && !editedDate) setConfig(c => ({ ...c, examDate: defaultExamDate }));
  }, [defaultExamDate, savedPlan, editedDate]);
  const [draftTasks, setDraftTasks] = useState<StudyPlanDayTask[] | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [workspace, setWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());
  const [availabilityDraft, setAvailabilityDraft] = useState<Record<WeekdayIndex, string>>(() => {
    const ws = storageAdapter.getTrackWorkspaceState();
    return {
      0: String(ws.availability[0]),
      1: String(ws.availability[1]),
      2: String(ws.availability[2]),
      3: String(ws.availability[3]),
      4: String(ws.availability[4]),
      5: String(ws.availability[5]),
      6: String(ws.availability[6]),
    };
  });
  const [milestoneExam, setMilestoneExam] = useState<ExamTrackId>(
    () => workspace.primaryExam ?? workspace.selectedTracks[0] ?? 'gate-ec',
  );
  const [milestoneKind, setMilestoneKind] = useState<MilestoneKind>('mock');
  const [milestoneLabel, setMilestoneLabel] = useState('');
  const [milestoneDate, setMilestoneDate] = useState(() => getLocalTodayDate());
  const [milestoneError, setMilestoneError] = useState<string | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState<StudySessionBooking[] | null>(null);
  const [availabilityEffectiveFrom, setAvailabilityEffectiveFrom] = useState<string>(() =>
    getLocalTodayDate(),
  );
  const [availabilityDateError, setAvailabilityDateError] = useState<string | null>(null);
  const [plannerFeedback, setPlannerFeedback] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const ws = storageAdapter.getTrackWorkspaceState();
      setWorkspace(ws);
      setAvailabilityDraft({
        0: String(ws.availability[0]),
        1: String(ws.availability[1]),
        2: String(ws.availability[2]),
        3: String(ws.availability[3]),
        4: String(ws.availability[4]),
        5: String(ws.availability[5]),
        6: String(ws.availability[6]),
      });
    };
    sync();
    return storageAdapter.subscribe(sync);
  }, []);

  const parseAvailabilityNumbers = (): Record<WeekdayIndex, number> => {
    const parsed: Record<WeekdayIndex, number> = { 0: 0, 1: 60, 2: 60, 3: 60, 4: 60, 5: 60, 6: 0 };
    for (const day of [0, 1, 2, 3, 4, 5, 6] as const) {
      const n = Number(availabilityDraft[day]);
      parsed[day] = Number.isFinite(n) && n >= 0 ? Math.min(1440, Math.round(n)) : 0;
    }
    return parsed;
  };

  const { today: todayLocal, upcoming, target } = useExamCalendar(workspace);
  const calendarDefaults = upcoming.filter(item => item.published || item.fromTarget);
  const parsedAvailabilityDraft = parseAvailabilityNumbers();
  const catchUpSuggestions = useMemo(
    () =>
      findMissedBookingsAndCatchUpSlots({
        todayLocal,
        availability: workspace.availability,
        bookings: workspace.bookings,
      }),
    [todayLocal, workspace.availability, workspace.bookings],
  );
  const conflictPreview = useMemo(
    () =>
      evaluateAvailabilityChange({
        todayLocal,
        nextAvailability: parsedAvailabilityDraft,
        bookings: workspace.bookings,
      }),
    [todayLocal, parsedAvailabilityDraft, workspace.bookings],
  );

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = storageAdapter.saveMilestone({
        exam: milestoneExam,
        kind: milestoneKind,
        label: milestoneLabel,
        date: milestoneDate,
      });
      setMilestoneLabel('');
      setMilestoneError(null);
      setPlannerFeedback(`Saved upcoming ${created.kind}: ${created.label} (${created.date}).`);
    } catch (err) {
      setMilestoneError(err instanceof Error ? err.message : 'Unable to save milestone.');
    }
  };

  const handleSaveAvailability = () => {
    const cleanDate = availabilityEffectiveFrom.trim() || todayLocal;
    if (!isValidCalendarDate(cleanDate)) {
      setAvailabilityDateError('Enter a valid effective date (YYYY-MM-DD).');
      return;
    }
    setAvailabilityDateError(null);
    const numeric = parseAvailabilityNumbers();
    storageAdapter.setWeeklyAvailability(numeric, cleanDate);
    setPlannerFeedback(
      `Weekly study availability saved effective ${cleanDate}. Study-plan habits follow this schedule from ${cleanDate} onward.`,
    );
  };

  const handlePreviewScheduleDraft = () => {
    const numeric = parseAvailabilityNumbers();
    const draft = buildScheduleDraft({
      todayLocal: getLocalTodayDate(),
      horizonDays: 14,
      availability: numeric,
      milestones: upcoming,
      existingBookings: workspace.bookings,
      catalog,
      workspace,
    });
    setScheduleDraft(draft);
    setPlannerFeedback(`Built 14-day schedule draft (${draft.length} slots). Review and confirm below.`);
  };

  const handleConfirmScheduleDraft = () => {
    if (!scheduleDraft) return;
    const cleanDate = availabilityEffectiveFrom.trim() || todayLocal;
    storageAdapter.setWeeklyAvailability(
      parseAvailabilityNumbers(),
      isValidCalendarDate(cleanDate) ? cleanDate : todayLocal,
    );
    storageAdapter.confirmStudyScheduleDraft(scheduleDraft);
    setScheduleDraft(null);
    setPlannerFeedback('Schedule confirmed. Confirmed sessions appear on Today.');
  };

  const handlePreset = (presetId: 'light' | 'weekday' | 'weekend') => {
    setConfig((prev) => {
      const next = applySchedulePreset(prev, presetId);
      setDailyMinutesDraft(String(next.dailyMinutes));
      return next;
    });
    setMinsError(null);
    setStatusMessage('Preset applied to minutes and study days only. Review draft before saving.');
  };

  const handleMinutesChange = (raw: string) => {
    setDailyMinutesDraft(raw);
    const trimmed = raw.trim();
    const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) {
      setMinsError('Enter daily minutes between 1 and 1440.');
      return;
    }
    setMinsError(null);
    setConfig((c) => ({ ...c, dailyMinutes: Math.round(parsed) }));
  };

  const handleMinutesBlur = () => {
    const trimmed = dailyMinutesDraft.trim();
    const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 1440) {
      setMinsError('Enter daily minutes between 1 and 1440.');
    }
  };

  const handleDateChange = (raw: string) => {
    setEditedDate(true);
    setConfig((c) => ({ ...c, examDate: raw || null }));
    if (raw && !isValidCalendarDate(raw)) {
      setDateError('Enter a valid calendar date (YYYY-MM-DD).');
    } else {
      setDateError(null);
    }
  };

  const handlePreviewDraft = () => {
    const trimmedMins = dailyMinutesDraft.trim();
    const parsedMins = trimmedMins === '' ? Number.NaN : Number(trimmedMins);
    let hasError = false;

    if (!Number.isFinite(parsedMins) || parsedMins < 1 || parsedMins > 1440) {
      setMinsError('Enter daily minutes between 1 and 1440.');
      hasError = true;
    }
    if (config.examDate && !isValidCalendarDate(config.examDate)) {
      setDateError('Enter a valid calendar date (YYYY-MM-DD).');
      hasError = true;
    }
    if (hasError) {
      return;
    }

    const tasks = generateStudyPlanDraft(config, topicNames, new Date());
    setDraftTasks(tasks);
    setStatusMessage(`Draft ready (${tasks.length} study days). Review and click Save plan to keep it.`);
  };

  const handleSavePlan = () => {
    if (!draftTasks) return;
    if (savedPlan) {
      const ok = window.confirm('Replace your saved 30-day study plan with this draft?');
      if (!ok) return;
    }
    const next: SavedStudyPlan = {
      config,
      tasks: draftTasks,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(next));
    setSavedPlan(next);
    setDraftTasks(null);
    setStatusMessage('Study plan saved.');
  };

  const toggleDay = (idx: WeekdayIndex) => {
    setConfig((prev) => {
      const exists = prev.studyDays.includes(idx);
      const nextDays = exists
        ? prev.studyDays.filter((d) => d !== idx)
        : [...prev.studyDays, idx];
      return { ...prev, studyDays: nextDays };
    });
  };

  return (
    <div className="study-plan-panel">
      <h2 className="study-plan-title">30-Day Study Rhythm & Presets</h2>
      <p className="study-plan-subtitle">
        Optional starting presets change only daily minutes and study days. Your goal, exam date,
        and notes stay untouched.
      </p>

      {/* Preset Buttons */}
      <div className="study-plan-presets">
        {SCHEDULE_PRESETS.map((preset) => (
          <Button
            key={preset.id}
            variant="secondary"
            onClick={() => handlePreset(preset.id)}
            title={preset.description}
          >
            {preset.name} ({preset.dailyMinutes}m)
          </Button>
        ))}
      </div>

      {/* Configuration Form */}
      <div className="study-plan-grid">
        <div>
          <label htmlFor="plan-goal" className="study-plan-label">
            Goal
          </label>
          <input
            id="plan-goal"
            type="text"
            className="study-plan-input"
            value={config.goal}
            onChange={(e) => setConfig((c) => ({ ...c, goal: e.target.value }))}
            placeholder="Finish Signals and Digital revision"
          />
        </div>

        <div>
          <label htmlFor="plan-date" className="study-plan-label">
            Exam Date
          </label>
          <input
            id="plan-date"
            type="date"
            className="study-plan-input study-plan-input--mono tabular-nums"
            value={config.examDate ?? ''}
            onChange={(e) => handleDateChange(e.target.value)}
            {...getFieldValidationProps(dateError, 'plan-date-error')}
          />
          <FieldError id="plan-date-error" error={dateError} />
          {target?.published && <small>{target.label} · {calendarDateLabel(target)}</small>}
        </div>

        <div>
          <label htmlFor="plan-mins" className="study-plan-label">
            Daily Minutes (1 to 1440)
          </label>
          <input
            id="plan-mins"
            type="number"
            min={1}
            max={1440}
            className="study-plan-input study-plan-input--mono tabular-nums"
            value={dailyMinutesDraft}
            onChange={(e) => handleMinutesChange(e.target.value)}
            onBlur={handleMinutesBlur}
            {...getFieldValidationProps(minsError, 'plan-mins-error')}
          />
          <FieldError id="plan-mins-error" error={minsError} />
        </div>
      </div>

      {/* Study Days Checkboxes */}
      <div className="study-plan-days-wrap">
        <span className="study-plan-days-label">Active Study Days</span>
        <div className="study-plan-days-list">
          {DAY_LABELS.map((d) => {
            const isSelected = config.studyDays.includes(d.idx);
            return (
              <label
                key={d.idx}
                className={
                  isSelected
                    ? 'study-plan-day-chip study-plan-day-chip--active'
                    : 'study-plan-day-chip'
                }
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleDay(d.idx)}
                />
                <span>{d.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="study-plan-actions">
        <Button variant="secondary" onClick={handlePreviewDraft}>
          Preview 30-day draft
        </Button>
        {draftTasks ? (
          <Button variant="primary" onClick={handleSavePlan}>
            Save plan
          </Button>
        ) : null}
      </div>

      {statusMessage ? (
        <p role="status" className="study-plan-status">
          {statusMessage}
        </p>
      ) : null}

      {/* Draft Table or Summary */}
      {draftTasks ? (
        <div className="table-container study-plan-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Date (Draft)</th>
                <th scope="col">Topic</th>
                <th scope="col">Planned Minutes</th>
              </tr>
            </thead>
            <tbody>
              {draftTasks.slice(0, 10).map((task) => (
                <tr key={task.date}>
                  <td className="tabular-nums">{task.date}</td>
                  <td>{task.topicName}</td>
                  <td className="tabular-nums">{task.plannedMinutes} min</td>
                </tr>
              ))}
            </tbody>
          </table>
          {draftTasks.length > 10 && (
            <p className="study-plan-table-note tabular-nums">
              Showing first 10 of {draftTasks.length} study days in draft.
            </p>
          )}
        </div>
      ) : savedPlan ? (
        <p className="study-plan-saved-summary tabular-nums">
          Active Saved Plan: {savedPlan.tasks.length} study days ({savedPlan.config.dailyMinutes} min/day).
        </p>
      ) : null}

      {/* Upcoming Exam & Mock Dates + Weekly Availability Draft->Confirm */}
      <hr className="study-plan-divider" />

      <div className="study-plan-note-box">
        Schedules build only from your upcoming dates, weekday minutes, and active tracks.
        Completed sessions and logged minutes stay intact across schedule changes.
      </div>

      {(upcoming.length > 0 ||
        workspace.bookings.length > 0 ||
        workspace.studySessions.length > 0) && (
        <div className="study-plan-kpi-strip" aria-label="Study schedule summary">
          <div className="study-plan-kpi-tile">
            <span className="study-plan-kpi-label">Upcoming Dates</span>
            <strong className="study-plan-kpi-val font-mono tabular-nums">
              {upcoming.length}
            </strong>
          </div>
          <div className="study-plan-kpi-tile">
            <span className="study-plan-kpi-label">Confirmed Slots</span>
            <strong className="study-plan-kpi-val font-mono tabular-nums">
              {workspace.bookings.filter((b) => b.status === 'confirmed').length}
            </strong>
          </div>
          <div className="study-plan-kpi-tile">
            <span className="study-plan-kpi-label">Completed</span>
            <strong className="study-plan-kpi-val font-mono tabular-nums">
              {workspace.bookings.filter((b) => b.status === 'completed').length}
            </strong>
          </div>
          <div className="study-plan-kpi-tile">
            <span className="study-plan-kpi-label">Logged Time</span>
            <strong className="study-plan-kpi-val font-mono tabular-nums">
              {workspace.studySessions.reduce((acc, s) => acc + s.minutes, 0)} min
            </strong>
          </div>
        </div>
      )}

      <section className="study-plan-subsection" aria-labelledby="milestones-heading">
        <h3 id="milestones-heading" className="study-plan-subheading">
          Upcoming Exam &amp; Mock Dates
        </h3>
        <p className="study-plan-subtitle">
          Today prioritizes the nearest upcoming mock or exam date when filling open study slots.
        </p>

        {calendarDefaults.length > 0 && (
          <ul className="study-plan-milestones-list" aria-label="Exam schedule">
            {calendarDefaults.map(item => (
              <li key={item.id} className="study-plan-milestone-item">
                <strong>{item.label}</strong>
                <span className="tabular-nums">{calendarDateLabel(item)}</span>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={handleAddMilestone} noValidate className="study-plan-grid">
          <div>
            <label htmlFor="ms-exam" className="study-plan-label">
              Milestone Exam
            </label>
            <select
              id="ms-exam"
              className="study-plan-input"
              value={milestoneExam}
              onChange={(e) => {
                setMilestoneExam(e.target.value as ExamTrackId);
                if (milestoneKind === 'exam') setMilestoneDate('');
                setMilestoneError(null);
              }}
            >
              {catalog.tracks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ms-kind" className="study-plan-label">
              Milestone Kind
            </label>
            <select
              id="ms-kind"
              className="study-plan-input"
              value={milestoneKind}
              onChange={(e) => {
                setMilestoneKind(e.target.value as MilestoneKind);
                setMilestoneDate(e.target.value === 'exam' ? '' : todayLocal);
                setMilestoneError(null);
              }}
            >
              <option value="mock">Mock Test</option>
              <option value="exam">Official Exam</option>
            </select>
          </div>

          <div>
            <label htmlFor="ms-label" className="study-plan-label">
              Milestone Label
            </label>
            <input
              id="ms-label"
              type="text"
              className="study-plan-input"
              placeholder="e.g. RRB JE Saturday CBT Mock"
              value={milestoneLabel}
              onChange={(e) => {
                setMilestoneLabel(e.target.value);
                setMilestoneError(null);
              }}
              {...getFieldValidationProps(milestoneError, 'ms-error')}
            />
          </div>

          <div>
            <label htmlFor="ms-date" className="study-plan-label">
              Milestone Date
            </label>
            <input
              id="ms-date"
              type="date"
              className="study-plan-input study-plan-input--mono tabular-nums"
              value={milestoneDate}
              onChange={(e) => {
                setMilestoneDate(e.target.value);
                setMilestoneError(null);
              }}
            />
          </div>

          <div className="study-plan-ms-submit">
            <Button type="submit" variant="primary">
              Add Milestone
            </Button>
          </div>
        </form>

        <FieldError id="ms-error" error={milestoneError} />

        {workspace.milestones.length > 0 && (
          <ul className="study-plan-milestones-list">
            {workspace.milestones.map((ms) => {
              const examName = getExamTrackMeta(catalog, ms.exam)?.name ?? ms.exam;
              return (
                <li key={ms.id} className="study-plan-milestone-item">
                  <div className="study-plan-milestone-meta">
                    <Badge variant={ms.kind === 'exam' ? 'verified' : 'status'}>
                      {ms.kind === 'exam' ? 'Exam' : 'Mock'}
                    </Badge>
                    <Badge variant="default">{examName}</Badge>
                    <strong>{ms.label}</strong>
                    <span className="font-mono tabular-nums">{ms.date}</span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => storageAdapter.removeMilestone(ms.id)}
                  >
                    Remove
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="study-plan-subsection" aria-labelledby="availability-heading">
        <h3 id="availability-heading" className="study-plan-subheading">
          Weekly Availability &amp; Session Schedule
        </h3>
        <div className="study-plan-avail-grid">
          {DAY_LABELS.map((d) => {
            const minsVal = Number(availabilityDraft[d.idx]);
            const isAvailable = Number.isFinite(minsVal) && minsVal > 0;
            return (
              <div
                key={d.idx}
                className={
                  isAvailable
                    ? 'study-plan-avail-cell study-plan-avail-cell--active'
                    : 'study-plan-avail-cell study-plan-avail-cell--off'
                }
              >
                <label htmlFor={`avail-day-${d.idx}`} className="study-plan-label">
                  {d.label} (min)
                </label>
                <input
                  id={`avail-day-${d.idx}`}
                  type="number"
                  min={0}
                  max={1440}
                  className="study-plan-input study-plan-input--mono tabular-nums"
                  value={availabilityDraft[d.idx]}
                  onChange={(e) =>
                    setAvailabilityDraft((prev) => ({
                      ...prev,
                      [d.idx]: e.target.value,
                    }))
                  }
                />
                <span className="study-plan-avail-hint">
                  {isAvailable ? 'Study day' : 'Free / off'}
                </span>
              </div>
            );
          })}
        </div>

        <div className="study-plan-avail-effective">
          <div className="study-plan-avail-effective-field">
            <label htmlFor="avail-effective-from" className="study-plan-label">
              Apply study-day changes from
            </label>
            <div className="study-plan-avail-effective-row">
              <input
                id="avail-effective-from"
                type="date"
                className="study-plan-input study-plan-input--mono tabular-nums"
                value={availabilityEffectiveFrom}
                onChange={(e) => {
                  setAvailabilityEffectiveFrom(e.target.value);
                  setAvailabilityDateError(null);
                }}
                {...getFieldValidationProps(availabilityDateError, 'avail-date-error')}
              />
              {(() => {
                const wday = weekdayOfIsoDate(todayLocal);
                const daysUntilNextMon = wday === 0 ? 1 : 8 - wday;
                const nextMon = addDaysToIsoDate(todayLocal, daysUntilNextMon);
                return (
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => {
                      setAvailabilityEffectiveFrom(nextMon);
                      setAvailabilityDateError(null);
                    }}
                  >
                    Next Monday ({nextMon})
                  </Button>
                );
              })()}
            </div>
            <FieldError id="avail-date-error" error={availabilityDateError} />
          </div>
          {(() => {
            const activeHabits = [...workspace.habits.values()].filter((h) =>
              isHabitActiveOnDate(h, todayLocal),
            );
            if (activeHabits.length === 0) return null;
            const checkDate = isValidCalendarDate(availabilityEffectiveFrom)
              ? availabilityEffectiveFrom
              : todayLocal;
            const linkedCount = activeHabits.filter(
              (h) => getEffectiveScheduleOnDate(h, checkDate).mode === 'study-plan',
            ).length;
            const customCount = activeHabits.length - linkedCount;
            return (
              <p className="study-plan-hint">
                From {checkDate}: {linkedCount} study-plan habit{linkedCount === 1 ? '' : 's'} will
                follow these study days. {customCount} custom-schedule habit
                {customCount === 1 ? '' : 's'} and all earlier dates keep their original schedule.
              </p>
            );
          })()}
        </div>

        <div className="study-plan-actions">
          <Button type="button" variant="secondary" onClick={handleSaveAvailability}>
            Save Availability
          </Button>
          <Button type="button" variant="secondary" onClick={handlePreviewScheduleDraft}>
            Preview Schedule Draft
          </Button>
          {scheduleDraft && (
            <>
              <Button type="button" variant="primary" onClick={handleConfirmScheduleDraft}>
                Confirm Draft Schedule
              </Button>
              <Button
                type="button"
                variant="quiet"
                onClick={() => {
                  setScheduleDraft(null);
                  setPlannerFeedback('Draft discarded. Existing bookings untouched.');
                }}
              >
                Discard Draft
              </Button>
            </>
          )}
        </div>

        {plannerFeedback && (
          <p role="status" className="study-plan-status">
            {plannerFeedback}
          </p>
        )}

        {catchUpSuggestions.length > 0 && (
          <section
            className="study-plan-alert-box"
            aria-label="Missed Session Catch-Up"
          >
            <h4 className="study-plan-alert-title">Missed Session Catch-Up</h4>
            <p className="study-plan-subtitle">
              Move missed sessions only when you confirm. Existing confirmed bookings stay intact.
            </p>
            <ul className="study-plan-alert-list">
              {catchUpSuggestions.map((item) => (
                <li key={item.booking.id} className="study-plan-alert-item">
                  <div>
                    <strong>{item.booking.label}</strong>
                    <div className="study-plan-table-note font-mono tabular-nums">
                      Missed on {item.booking.date} ({item.booking.plannedMinutes} min) · Next free
                      slot: {item.suggestedDate} ({item.suggestedMinutes} min free)
                    </div>
                  </div>
                  <div className="study-plan-alert-actions">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => {
                        storageAdapter.applyBookingResolution(
                          item.booking.id,
                          'accept_catchup',
                          item.suggestedDate,
                        );
                        setPlannerFeedback(
                          `Moved "${item.booking.label}" to ${item.suggestedDate}.`,
                        );
                      }}
                    >
                      Accept Move to {item.suggestedDate}
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        storageAdapter.applyBookingResolution(item.booking.id, 'decline_catchup');
                        setPlannerFeedback(
                          `Declined catch-up for "${item.booking.label}". Schedule unchanged.`,
                        );
                      }}
                    >
                      Decline Catch-up
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {conflictPreview.conflicts.length > 0 && (
          <section
            className="study-plan-alert-box study-plan-alert-box--conflict"
            aria-label="Availability Conflict Preview"
          >
            <h4 className="study-plan-alert-title">Availability Conflict Preview</h4>
            <p className="study-plan-subtitle">
              Completed sessions preserved ({conflictPreview.completedPreserved.length}) ·
              Confirmed bookings still fitting ({conflictPreview.stillFitting.length}). Review
              conflicting bookings before moving them:
            </p>
            <ul className="study-plan-alert-list">
              {conflictPreview.conflicts.map((c) => (
                <li key={c.booking.id} className="study-plan-alert-item">
                  <div>
                    <strong>{c.booking.label}</strong>
                    <div className="study-plan-table-note font-mono tabular-nums">
                      Confirmed on {c.booking.date} (needs {c.booking.plannedMinutes} min,{' '}
                      {c.availableMinutes} min available)
                      {c.suggestedDate ? ` · Next fitting slot: ${c.suggestedDate}` : ''}
                    </div>
                  </div>
                  <div className="study-plan-alert-actions">
                    {c.suggestedDate && (
                      <Button
                        type="button"
                        variant="primary"
                        onClick={() => {
                          storageAdapter.applyBookingResolution(
                            c.booking.id,
                            'move_conflict',
                            c.suggestedDate,
                          );
                          setPlannerFeedback(
                            `Moved confirmed booking "${c.booking.label}" to ${c.suggestedDate}.`,
                          );
                        }}
                      >
                        Move to {c.suggestedDate}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        storageAdapter.applyBookingResolution(c.booking.id, 'keep_conflict');
                        setPlannerFeedback(
                          `Kept "${c.booking.label}" on ${c.booking.date}.`,
                        );
                      }}
                    >
                      Keep on {c.booking.date}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {scheduleDraft && (
          <div className="study-plan-draft-box">
            <div className="study-plan-draft-head">
              <div>
                <h4 className="study-plan-alert-title">Schedule Draft Preview</h4>
                <p className="study-plan-table-note font-mono tabular-nums">
                  {scheduleDraft.length} scheduled study days ·{' '}
                  {scheduleDraft.reduce((acc, s) => acc + s.plannedMinutes, 0)} planned min (
                  {Math.round(
                    (scheduleDraft.reduce((acc, s) => acc + s.plannedMinutes, 0) / 60) * 10,
                  ) / 10}{' '}
                  h)
                </p>
              </div>
              <Badge variant="status">Unconfirmed draft</Badge>
            </div>
            <div className="table-container study-plan-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Planned</th>
                    <th scope="col">Session Focus</th>
                    <th scope="col">Priority</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {scheduleDraft.map((slot) => (
                    <tr key={`${slot.id}-${slot.date}`}>
                      <td className="tabular-nums">{formatSlotDateLabel(slot.date)}</td>
                      <td className="tabular-nums">{slot.plannedMinutes} min</td>
                      <td>{slot.label}</td>
                      <td>
                        <Badge variant="default">{getReasonLabel(slot.reasonKind)}</Badge>
                      </td>
                      <td>
                        <Badge variant={slot.status === 'confirmed' ? 'verified' : 'status'}>
                          {slot.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {workspace.bookings.length > 0 && (
          <div className="table-container study-plan-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Scheduled Date</th>
                  <th scope="col">Session</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Planned / Logged</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {workspace.bookings.map((bk) => (
                  <tr key={bk.id}>
                    <td className="tabular-nums">{formatSlotDateLabel(bk.date)}</td>
                    <td>{bk.label}</td>
                    <td>
                      <Badge variant="default">{getReasonLabel(bk.reasonKind)}</Badge>
                    </td>
                    <td className="tabular-nums">
                      {bk.plannedMinutes} min
                      {bk.loggedMinutes ? ` · ${bk.loggedMinutes} min logged` : ''}
                    </td>
                    <td>
                      <Badge
                        variant={
                          bk.status === 'completed' || bk.status === 'confirmed'
                            ? 'verified'
                            : 'needs-review'
                        }
                      >
                        {bk.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
