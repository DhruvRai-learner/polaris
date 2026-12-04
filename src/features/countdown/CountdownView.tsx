import React, { useState, useEffect, useMemo } from 'react';
import { Link, useInRouterContext, useNavigate } from 'react-router-dom';
import { daysRemaining, getLocalTodayDate, isValidCalendarDate } from '@/domain/days-remaining';
import { storageAdapter } from '@/data/storage/storage-adapter';
import { contentLoader } from '@/data/content/loader';
import { getExamTracksCatalog } from '@/data/content/exam-tracks-catalog';
import { getExamTrackMeta, getTrackProgressSummary } from '@/domain/exam-tracks';
import {
  computeTodayRecommendation,
  evaluateAvailabilityChange,
  findMissedBookingsAndCatchUpSlots,
} from '@/domain/study-planner';
import { Button } from '@/ui/Button';
import { StarMarker } from '@/ui/StarMarker';
import { Badge } from '@/ui/Badge';
import { FieldError, getFieldValidationProps } from '@/ui/FieldError';
import { MathMarkdown } from '@/ui/MathMarkdown';
import { HabitsTodaySection } from '@/features/habits/HabitsTodaySection';
import type { ExamTarget, MockLogEntry } from '@/domain/types';
import './CountdownView.css';

function validateTargetDate(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Official window start date is required.';
  }
  if (!isValidCalendarDate(trimmed)) {
    return 'Enter a valid date in YYYY-MM-DD format.';
  }
  return null;
}

function validatePaperDay(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  if (!isValidCalendarDate(trimmed)) {
    return 'Enter a valid paper day in YYYY-MM-DD format.';
  }
  return null;
}

export const CountdownView: React.FC = () => {
  const inRouter = useInRouterContext();
  const navigate = inRouter ? useNavigate() : null;
  const catalog = useMemo(() => getExamTracksCatalog(), []);
  const [target, setTarget] = useState<ExamTarget | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editDate, setEditDate] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [editPaperDay, setEditPaperDay] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const [paperDayError, setPaperDayError] = useState<string | null>(null);
  const [trackWorkspace, setTrackWorkspace] = useState(() => storageAdapter.getTrackWorkspaceState());

  const reloadTarget = () => {
    setTrackWorkspace(storageAdapter.getTrackWorkspaceState());
    const t = storageAdapter.getTarget('gate-ece');
    setTarget(t);
    if (t) {
      setEditDate(t.date);
      setEditLabel(t.label);
      setEditPaperDay(t.paperDay || '');
    }
  };

  useEffect(() => {
    reloadTarget();
    return storageAdapter.subscribe(reloadTarget);
  }, []);

  const todayLocal = getLocalTodayDate();
  const effectiveTargetDate = target?.paperDay || target?.date || '2027-02-06';
  const remaining = target ? daysRemaining(todayLocal, effectiveTargetDate) : 0;

  const todayRecommendation = useMemo(
    () =>
      computeTodayRecommendation({
        todayLocal,
        catalog,
        workspace: trackWorkspace,
      }),
    [todayLocal, catalog, trackWorkspace],
  );

  const totalLoggedMinutes = useMemo(
    () => trackWorkspace.studySessions.reduce((acc, s) => acc + s.minutes, 0),
    [trackWorkspace.studySessions],
  );

  const todayLoggedMinutes = useMemo(
    () =>
      trackWorkspace.studySessions
        .filter((s) => s.date === todayLocal)
        .reduce((acc, s) => acc + s.minutes, 0),
    [trackWorkspace.studySessions, todayLocal],
  );

  const catchUpSuggestions = useMemo(
    () =>
      findMissedBookingsAndCatchUpSlots({
        todayLocal,
        availability: trackWorkspace.availability,
        bookings: trackWorkspace.bookings,
      }),
    [todayLocal, trackWorkspace.availability, trackWorkspace.bookings],
  );

  const conflictPreview = useMemo(
    () =>
      evaluateAvailabilityChange({
        todayLocal,
        nextAvailability: trackWorkspace.availability,
        bookings: trackWorkspace.bookings,
      }),
    [todayLocal, trackWorkspace.availability, trackWorkspace.bookings],
  );

  const handleStartTodaySession = () => {
    const startTime = new Date();
    const limitMinutes = Math.max(5, Math.min(240, todayRecommendation.plannedMinutes));
    const deadline = new Date(startTime.getTime() + limitMinutes * 60_000);
    const runId = `run-${Date.now()}`;

    storageAdapter.startRun({
      id: runId,
      kind: 'free',
      taskLabel: todayRecommendation.title,
      topicId: todayRecommendation.topicId,
      sharedTopicId: todayRecommendation.topicId,
      examTrackId: todayRecommendation.exam ?? null,
      flagId: todayRecommendation.flagId,
      bookingId: todayRecommendation.bookingId,
      startedAt: startTime.toISOString(),
      deadlineAt: deadline.toISOString(),
      limitMinutes,
      awayMs: 0,
    });

    storageAdapter.appendEvent({
      id: `ev-${Date.now()}`,
      kind: 'run_started',
      at: startTime.toISOString(),
      payload: {
        kind: 'free',
        taskLabel: todayRecommendation.title,
        limitMinutes,
      },
    });

    if (navigate) {
      navigate('/focus');
    }
  };

  const handleToggleEdit = () => {
    const next = !isEditing;
    setIsEditing(next);
    setDateError(null);
    setPaperDayError(null);
    if (next && target) {
      setEditDate(target.date);
      setEditLabel(target.label);
      setEditPaperDay(target.paperDay || '');
    }
  };

  const handleSaveTarget = (e: React.FormEvent) => {
    e.preventDefault();
    const nextDateError = validateTargetDate(editDate);
    const nextPaperDayError = validatePaperDay(editPaperDay);
    setDateError(nextDateError);
    setPaperDayError(nextPaperDayError);

    if (nextDateError || nextPaperDayError) {
      return;
    }

    storageAdapter.setTarget({
      examId: 'gate-ece',
      date: editDate.trim(),
      label: editLabel.trim() || 'Exam window opens',
      source: 'student',
      paperDay: editPaperDay.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });

    setDateError(null);
    setPaperDayError(null);
    setIsEditing(false);
  };

  const topicProgress = storageAdapter.getAllProgress();
  const allTopics = contentLoader.getSyllabus('gate-ece')?.topics ?? [];
  const masteredCount = allTopics.filter((t) => topicProgress[t.id]?.status === 'mastered').length;
  const inProgressCount = allTopics.filter((t) => topicProgress[t.id]?.status === 'in-progress').length;

  let rowLecturesDone = 0;
  let rowLecturesTotal = 0;
  for (const t of allTopics) {
    const p = topicProgress[t.id];
    rowLecturesTotal += t.lectureTotal;
    if (p) {
      rowLecturesDone += p.lecturesDone;
    }
  }
  const remainingLectures = Math.max(0, rowLecturesTotal - rowLecturesDone);
  const daysLeft = Math.max(1, remaining);
  const requiredPace = (remainingLectures / daysLeft).toFixed(2);
  const activeRun = storageAdapter.getActiveRun();
  const runLabel =
    activeRun?.taskLabel ||
    allTopics.find((topic) => topic.id === activeRun?.topicId)?.name;
  const mocks = storageAdapter.getMocks();
  const latestMock = mocks.reduce<MockLogEntry | undefined>((latest, mock) => {
    if (mock.date <= todayLocal && (!latest || mock.date >= latest.date)) {
      return mock;
    }
    return latest;
  }, undefined);
  const nextUnmasteredTopic = allTopics.find(
    (t) => topicProgress[t.id]?.status !== 'mastered'
  );

  return (
    <div className="countdown-view">
      <div className="countdown-header">
        <div>
          <h1 className="countdown-title">Today</h1>
          <p className="countdown-subtitle">
            GATE Electronics and Communication Engineering 2027
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={handleToggleEdit}
        >
          {isEditing ? 'Cancel' : 'Edit Target Date'}
        </Button>
      </div>

      {isEditing && (
        <form
          noValidate
          onSubmit={handleSaveTarget}
          className="countdown-edit-form"
        >
          <h2 className="countdown-form-title">Target Date Settings</h2>

          <div>
            <label htmlFor="target-date" className="countdown-field-label">
              Official Window Start Date (YYYY-MM-DD)
            </label>
            <input
              id="target-date"
              type="date"
              value={editDate}
              onChange={(e) => {
                const next = e.target.value;
                setEditDate(next);
                if (dateError) {
                  setDateError(validateTargetDate(next));
                }
              }}
              onBlur={() => setDateError(validateTargetDate(editDate))}
              className="countdown-input font-mono tabular-nums"
              {...getFieldValidationProps(dateError, 'target-date-error')}
            />
            <FieldError id="target-date-error" error={dateError} />
          </div>

          <div>
            <label htmlFor="target-label" className="countdown-field-label">
              Label
            </label>
            <input
              id="target-label"
              type="text"
              value={editLabel}
              onChange={(e) => setEditLabel(e.target.value)}
              placeholder="e.g. Exam window opens"
              className="countdown-input"
            />
          </div>

          <div>
            <label htmlFor="target-paper-day" className="countdown-field-label">
              Your Specific Paper Day (Overrides window once scheduled)
            </label>
            <input
              id="target-paper-day"
              type="date"
              value={editPaperDay}
              onChange={(e) => {
                const next = e.target.value;
                setEditPaperDay(next);
                if (paperDayError) {
                  setPaperDayError(validatePaperDay(next));
                }
              }}
              onBlur={() => setPaperDayError(validatePaperDay(editPaperDay))}
              className="countdown-input font-mono tabular-nums"
              {...getFieldValidationProps(paperDayError, 'target-paper-day-error')}
            />
            <FieldError id="target-paper-day-error" error={paperDayError} />
          </div>

          <div className="countdown-form-actions">
            <Button type="submit" variant="primary">
              Save Target
            </Button>
            <Button
              type="button"
              variant="quiet"
              onClick={() => {
                setIsEditing(false);
                setDateError(null);
                setPaperDayError(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* Main Countdown Hero Block */}
      <div className="countdown-hero-grid" data-grid="fibonacci">
        <div>
          <div className="countdown-eyebrow-row">
            <StarMarker size={20} />
            <span className="countdown-eyebrow">Exam target</span>
            <Badge variant={target?.paperDay ? 'verified' : 'default'}>
              {target?.paperDay ? 'Paper Day Set' : target?.label || 'Window Opens'}
            </Badge>
          </div>

          <div className="countdown-hero-days font-mono tabular-nums">
            {remaining === 0 ? 'Today' : remaining > 0 ? `${remaining} days remaining` : 'Passed'}
          </div>

          <p className="countdown-dates-line">
            Target Date: <strong className="font-mono tabular-nums">{effectiveTargetDate}</strong> · Current Date:{' '}
            <strong className="font-mono tabular-nums">{todayLocal}</strong>
          </p>

          <div className="countdown-pace-box">
            <span className="countdown-pace-label">
              Required Daily Pace:
            </span>
            <strong className="countdown-pace-value font-mono tabular-nums">
              {requiredPace} lectures / day
            </strong>
            <span className="countdown-pace-meta font-mono tabular-nums">
              ({remainingLectures} lectures left across {daysLeft} {daysLeft === 1 ? 'day' : 'days'})
            </span>
          </div>
        </div>

        <div className="countdown-hero-actions">
          <Link to="/missions" className="countdown-action-link">
            <Button variant="primary" fullWidth className="countdown-cta-primary">
              Draw Next Mission
            </Button>
          </Link>
          <Link to="/practice" className="countdown-action-link">
            <Button variant="secondary" fullWidth>
              Solve PYQs
            </Button>
          </Link>
        </div>
      </div>

      {/* Smart Today Study Session Recommendation */}
      <section className="countdown-next-card countdown-session-card" aria-label="Next Study Session">
        <div className="countdown-session-info">
          <div className="countdown-eyebrow-row">
            <span className="countdown-eyebrow">Today Open Slot</span>
            <Badge variant="status">
              {todayRecommendation.reasonKind === 'upcoming-milestone'
                ? 'Nearest Exam / Mock'
                : todayRecommendation.reasonKind === 'shared-topic'
                ? 'Shared Topic'
                : todayRecommendation.reasonKind === 'flagged-question'
                ? 'Flagged Question'
                : todayRecommendation.reasonKind === 'confirmed-booking'
                ? 'Confirmed Slot'
                : 'Single-Exam Topic'}
            </Badge>
            <span className="font-mono tabular-nums countdown-session-mins">
              {todayRecommendation.plannedMinutes} mins · {todayLoggedMinutes} mins today ·{' '}
              {totalLoggedMinutes} mins total logged
            </span>
          </div>
          <h2 className="countdown-next-title">{todayRecommendation.title}</h2>
          <p className="countdown-next-body">{todayRecommendation.subtitle}</p>
        </div>
        <div className="countdown-next-actions">
          <Button type="button" variant="primary" onClick={handleStartTodaySession}>
            {todayRecommendation.ctaLabel}
          </Button>
          <Link to="/tracker?tab=plan" className="countdown-action-link">
            <Button variant="secondary">Open Planner</Button>
          </Link>
        </div>
      </section>

      {catchUpSuggestions.length > 0 && (
        <section
          className="countdown-next-card countdown-session-card"
          aria-label="Missed Session Catch-Up"
        >
          <div className="countdown-session-info">
            <span className="countdown-eyebrow">Catch-Up Suggestion</span>
            <h2 className="countdown-next-title">{catchUpSuggestions[0]!.booking.label}</h2>
            <p className="countdown-next-body font-mono tabular-nums">
              Missed {catchUpSuggestions[0]!.booking.date} · Move to next free slot{' '}
              {catchUpSuggestions[0]!.suggestedDate} ({catchUpSuggestions[0]!.suggestedMinutes} min)?
            </p>
          </div>
          <div className="countdown-next-actions">
            <Button
              type="button"
              variant="primary"
              onClick={() =>
                storageAdapter.applyBookingResolution(
                  catchUpSuggestions[0]!.booking.id,
                  'accept_catchup',
                  catchUpSuggestions[0]!.suggestedDate,
                )
              }
            >
              Accept Move to {catchUpSuggestions[0]!.suggestedDate}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                storageAdapter.applyBookingResolution(
                  catchUpSuggestions[0]!.booking.id,
                  'decline_catchup',
                )
              }
            >
              Decline Catch-up
            </Button>
          </div>
        </section>
      )}

      {conflictPreview.conflicts.length > 0 && (
        <section
          className="countdown-next-card countdown-session-card"
          aria-label="Availability Conflict Preview"
        >
          <div className="countdown-session-info">
            <span className="countdown-eyebrow">Schedule Conflict</span>
            <h2 className="countdown-next-title">{conflictPreview.conflicts[0]!.booking.label}</h2>
            <p className="countdown-next-body font-mono tabular-nums">
              Confirmed {conflictPreview.conflicts[0]!.booking.date} exceeds updated availability (
              {conflictPreview.conflicts[0]!.availableMinutes} min free). Keep or move?
            </p>
          </div>
          <div className="countdown-next-actions">
            {conflictPreview.conflicts[0]!.suggestedDate && (
              <Button
                type="button"
                variant="primary"
                onClick={() =>
                  storageAdapter.applyBookingResolution(
                    conflictPreview.conflicts[0]!.booking.id,
                    'move_conflict',
                    conflictPreview.conflicts[0]!.suggestedDate,
                  )
                }
              >
                Move to {conflictPreview.conflicts[0]!.suggestedDate}
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                storageAdapter.applyBookingResolution(
                  conflictPreview.conflicts[0]!.booking.id,
                  'keep_conflict',
                )
              }
            >
              Keep Confirmed
            </Button>
          </div>
        </section>
      )}

      {/* Focal Action Card: What to study next */}
      <HabitsTodaySection workspace={trackWorkspace} todayLocal={todayLocal} />

      <article className="countdown-next-card" aria-label="Next study move">
        <div>
          <h2 className="countdown-next-title">
            {activeRun ? 'Timer running' : 'What to study next'}
          </h2>
          <p className="countdown-next-body">
            {activeRun
              ? `Active session: ${runLabel ?? activeRun.kind}.`
              : 'Draw an unmastered syllabus topic and set a deadline limit.'}
          </p>
          {!activeRun && nextUnmasteredTopic && (
            <div className="countdown-next-suggestion">
              <span>Next unmastered topic: </span>
              <MathMarkdown
                content={`[[${nextUnmasteredTopic.id}|${nextUnmasteredTopic.name}]]`}
                inline
              />
            </div>
          )}
        </div>
        <div className="countdown-next-actions">
          {activeRun ? (
            <Link to="/focus" className="countdown-action-link">
              <Button variant="primary">Return to Focus timer</Button>
            </Link>
          ) : (
            <Link to="/missions" className="countdown-action-link">
              <Button variant="primary">Draw a topic</Button>
            </Link>
          )}
          <Link to="/practice" className="countdown-action-link">
            <Button variant="secondary">Open PYQ practice</Button>
          </Link>
        </div>
      </article>

      {/* Quick Status Hairline Strip / Cards */}
      <div className="countdown-metrics-strip">
        <div className="countdown-metric-item">
          <h2 className="countdown-metric-heading">
            Syllabus Mastery
          </h2>
          <div className="countdown-metric-value font-mono tabular-nums">
            {masteredCount}{' '}
            <span className="countdown-metric-denom">/ {allTopics.length} topics</span>
          </div>
          <p className="countdown-metric-meta font-mono tabular-nums">
            {inProgressCount} in progress · {allTopics.length - masteredCount - inProgressCount} not started
          </p>
        </div>

        <div className="countdown-metric-item">
          <h2 className="countdown-metric-heading">
            Latest Mock Score
          </h2>
          {latestMock ? (
            <div>
              <div className="countdown-metric-value font-mono tabular-nums">
                {latestMock.score ?? 0}{' '}
                <span className="countdown-metric-denom">
                  / {latestMock.maxScore ?? 100}
                </span>
              </div>
              <p className="countdown-metric-meta">
                {latestMock.label} (<span className="font-mono tabular-nums">{latestMock.date}</span>)
              </p>
            </div>
          ) : (
            <p className="countdown-empty-note">
              {mocks.length
                ? 'Your logged mock tests are dated in the future.'
                : 'No mock tests recorded yet.'}
            </p>
          )}
        </div>

        <div className="countdown-metric-item">
          <h2 className="countdown-metric-heading">
            Active Run
          </h2>
          {activeRun ? (
            <div>
              <div className="countdown-run-active">
                Session in progress
              </div>
              <Link to="/focus" className="countdown-run-link">
                View deadline timer →
              </Link>
            </div>
          ) : (
            <div>
              <div className="countdown-run-idle">
                No active session
              </div>
              <Link to="/focus" className="countdown-run-link">
                Start a focus timer →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* 7-Track Electronics Preparation */}
      <section className="countdown-tracks-section" aria-labelledby="my-exam-tracks-heading">
        <div className="countdown-tracks-head">
          <div>
            <h2 id="my-exam-tracks-heading" className="countdown-tracks-title">
              My Exam Tracks
            </h2>
            <p className="countdown-tracks-subtitle">
              Track progress across 7 Indian electronics exams without re-checking shared core ECE topics.
            </p>
          </div>
          <Link to="/tracker?tab=shared-checklist" className="countdown-run-link">
            Open Multi-Exam Checklist →
          </Link>
        </div>

        <div className="countdown-track-toggles" role="group" aria-label="Select active exam tracks">
          {getExamTracksCatalog().tracks.map((track) => {
            const isSelected = trackWorkspace.selectedTracks.includes(track.id);
            const isSoleTrack = isSelected && trackWorkspace.selectedTracks.length === 1;
            return (
              <button
                key={track.id}
                type="button"
                aria-pressed={isSelected}
                disabled={isSoleTrack}
                title={isSoleTrack ? 'Keep at least one active track selected' : `Toggle ${track.name}`}
                onClick={() => storageAdapter.setTrackSelected(track.id, !isSelected)}
                className={`countdown-track-chip ${isSelected ? 'countdown-track-chip--active' : ''}`}
              >
                <span className="countdown-track-chip-name">{track.name}</span>
                <span className="countdown-track-chip-cycle font-mono tabular-nums">
                  {track.cycle}
                </span>
              </button>
            );
          })}
        </div>

        <div className="countdown-active-tracks-grid">
          {trackWorkspace.selectedTracks.map((trackId) => {
            const catalog = getExamTracksCatalog();
            const meta = getExamTrackMeta(catalog, trackId);
            if (!meta) return null;
            const summary = getTrackProgressSummary(catalog, trackWorkspace, trackId);
            const pct =
              summary.totalCount > 0
                ? Math.round((summary.studiedCount / summary.totalCount) * 100)
                : 0;
            return (
              <div key={trackId} className="countdown-track-card">
                <div className="countdown-track-card-top">
                  <span className="countdown-track-card-name">{meta.name}</span>
                  <span className="countdown-track-card-count font-mono tabular-nums">
                    {summary.studiedCount} / {summary.totalCount} studied ({pct}%)
                  </span>
                </div>
                <div className="countdown-track-bar" aria-hidden="true">
                  <div className="countdown-track-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                <div className="countdown-track-card-foot">
                  <span className="countdown-track-card-cycle">{meta.title}</span>
                  <Link
                    to={`/tracker?tab=shared-checklist&exam=${trackId}`}
                    className="countdown-track-card-link"
                  >
                    Checklist →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
